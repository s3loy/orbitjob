// Package imagepin resolves approved OCI registry tags into immutable digests.
package imagepin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

const maxManifest = 4 * 1024 * 1024

var digestPattern = regexp.MustCompile(`^sha256:[0-9a-f]{64}$`)
var repositoryPattern = regexp.MustCompile(`^[a-z0-9]+(?:[._-]+[a-z0-9]+)*(?:/[a-z0-9]+(?:[._-]+[a-z0-9]+)*)*$`)
var tagPattern = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$`)

type Resolver struct {
	registries map[string]registryDestination
	client     *http.Client
}

// New permits public registries by default. Private registry network access is
// an installation decision, never a field accepted from an API caller.
func New(approved, private []string) *Resolver {
	registries := map[string]registryDestination{
		dockerRegistry: {origin: url.URL{Scheme: "https", Host: dockerRegistry}},
		"ghcr.io":      {origin: url.URL{Scheme: "https", Host: "ghcr.io"}},
	}
	privateRegistries := make(map[string]bool)
	for _, authority := range private {
		if registry, ok := configuredRegistry(authority); ok {
			registries[registry.origin.Host] = registry
			privateRegistries[registry.origin.Host] = true
		}
	}
	for _, authority := range approved {
		if registry, ok := configuredRegistry(authority); ok {
			registries[registry.origin.Host] = registry
		}
	}
	destinations := make(map[string]bool)
	for _, registry := range registries {
		address := registry.dialAddress()
		destinations[address] = privateRegistries[address] || privateRegistries[registry.origin.Hostname()]
	}
	authAddress := dockerAuth.dialAddress()
	destinations[authAddress] = privateRegistries[authAddress] || privateRegistries[dockerAuth.origin.Host]
	dialer := &net.Dialer{Timeout: 3 * time.Second}
	return &Resolver{registries: registries, client: newRegistryClient(destinations, net.DefaultResolver.LookupIPAddr, dialer.DialContext)}
}

func splitReference(image string) (host, repository, reference string, pinned bool, err error) {
	if image == "" || strings.TrimSpace(image) != image || strings.ContainsAny(image, " \\?#") || strings.Contains(image, "://") {
		err = fmt.Errorf("use an OCI image reference without a URL or credentials")
		return
	}
	name := image
	if i := strings.IndexByte(name, '@'); i >= 0 {
		reference = name[i+1:]
		name = name[:i]
		pinned = true
		if !digestPattern.MatchString(reference) {
			err = fmt.Errorf("use a full sha256 image digest")
			return
		}
	}
	lastSlash := strings.LastIndexByte(name, '/')
	if colon := strings.LastIndexByte(name, ':'); colon > lastSlash {
		if !pinned {
			reference = name[colon+1:]
		}
		name = name[:colon]
	}
	first, rest, found := strings.Cut(name, "/")
	if found && (strings.ContainsAny(first, ".:") || first == "localhost") {
		host = strings.ToLower(first)
		repository = rest
	} else {
		host = dockerRegistry
		repository = name
	}
	if host == "docker.io" || host == "index.docker.io" {
		host = dockerRegistry
	}
	if host == dockerRegistry && !strings.Contains(repository, "/") {
		repository = "library/" + repository
	}
	if !repositoryPattern.MatchString(repository) || strings.ContainsAny(host, "@/#?\\ ") {
		err = fmt.Errorf("invalid registry or repository name")
		return
	}
	if !pinned {
		if reference == "" {
			reference = "latest"
		}
		if !tagPattern.MatchString(reference) {
			err = fmt.Errorf("invalid image tag")
		}
	}
	return
}

func (r *Resolver) Pin(ctx context.Context, image string) (string, error) {
	host, repository, ref, pinned, err := splitReference(image)
	if err != nil {
		return "", err
	}
	registry, ok := r.registries[host]
	if !ok {
		return "", fmt.Errorf("this registry is not approved for bounded execution; ask the installation administrator")
	}
	outputHost := registry.origin.Host
	if outputHost == dockerRegistry {
		outputHost = "docker.io"
	}
	if pinned {
		return outputHost + "/" + repository + "@" + ref, nil
	}
	manifestPath := "/v2/" + repository + "/manifests/" + ref
	response, err := r.manifest(ctx, registry, manifestPath, "")
	if err != nil {
		return "", err
	}
	if response.StatusCode == http.StatusUnauthorized {
		challenge := response.Header.Get("WWW-Authenticate")
		_ = response.Body.Close()
		token, err := r.token(ctx, registry, repository, challenge)
		if err != nil {
			return "", err
		}
		response, err = r.manifest(ctx, registry, manifestPath, token)
		if err != nil {
			return "", err
		}
	}
	defer func() { _ = response.Body.Close() }()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("registry could not resolve this image tag (HTTP %d); no configuration was saved", response.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, maxManifest+1))
	if err != nil {
		return "", err
	}
	if len(body) > maxManifest {
		return "", fmt.Errorf("registry manifest exceeds its read budget")
	}
	var manifest struct {
		SchemaVersion int    `json:"schemaVersion"`
		MediaType     string `json:"mediaType"`
	}
	if json.Unmarshal(body, &manifest) != nil || manifest.SchemaVersion != 2 {
		return "", fmt.Errorf("registry returned an unsupported image manifest")
	}
	sum := sha256.Sum256(body)
	digest := "sha256:" + hex.EncodeToString(sum[:])
	if reported := response.Header.Get("Docker-Content-Digest"); reported != "" && reported != digest {
		return "", fmt.Errorf("registry manifest digest does not match its content")
	}
	return outputHost + "/" + repository + "@" + digest, nil
}

func (r *Resolver) manifest(ctx context.Context, registry registryDestination, path, token string) (*http.Response, error) {
	request, err := registry.request(ctx, path)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Accept", "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json")
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	return r.client.Do(request)
}

func bearerParameters(header string) (map[string]string, error) {
	scheme, rest, ok := strings.Cut(header, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") {
		return nil, fmt.Errorf("registry requires unsupported authentication; supply a digest")
	}
	result := make(map[string]string)
	for rest = strings.TrimSpace(rest); rest != ""; rest = strings.TrimSpace(rest) {
		key, tail, ok := strings.Cut(rest, "=")
		if !ok || key == "" || !strings.HasPrefix(tail, `"`) {
			return nil, fmt.Errorf("invalid registry authentication challenge")
		}
		key = strings.ToLower(strings.TrimSpace(key))
		tail = tail[1:]
		var value strings.Builder
		closed := false
		for len(tail) > 0 {
			c := tail[0]
			tail = tail[1:]
			if c == '"' {
				closed = true
				break
			}
			if c == '\\' {
				if len(tail) == 0 {
					break
				}
				c = tail[0]
				tail = tail[1:]
			}
			value.WriteByte(c)
		}
		if !closed || len(value.String()) > 2048 {
			return nil, fmt.Errorf("invalid registry authentication challenge")
		}
		if _, exists := result[key]; exists {
			return nil, fmt.Errorf("duplicate registry authentication parameter")
		}
		result[key] = value.String()
		rest = strings.TrimSpace(tail)
		if rest == "" {
			break
		}
		if rest[0] != ',' {
			return nil, fmt.Errorf("invalid registry authentication parameters")
		}
		rest = rest[1:]
	}
	return result, nil
}

func (r *Resolver) token(ctx context.Context, registry registryDestination, repository, challenge string) (string, error) {
	parameters, err := bearerParameters(challenge)
	if err != nil {
		return "", err
	}
	realm, err := url.Parse(parameters["realm"])
	if err != nil || realm.Scheme != "https" || realm.User != nil || realm.Fragment != "" {
		return "", fmt.Errorf("registry authentication endpoint is not approved")
	}
	destination := registry
	if registry.origin.Host == dockerRegistry && realm.Host == dockerAuth.origin.Host {
		destination = dockerAuth
	} else if realm.Host != registry.origin.Host {
		return "", fmt.Errorf("registry authentication endpoint is not approved")
	}
	query := realm.Query()
	query.Set("scope", "repository:"+repository+":pull")
	if parameters["service"] != "" {
		query.Set("service", parameters["service"])
	}
	request, err := destination.request(ctx, realm.Path)
	if err != nil {
		return "", err
	}
	request.URL.RawPath = realm.RawPath
	request.URL.RawQuery = query.Encode()
	response, err := r.client.Do(request)
	if err != nil {
		return "", err
	}
	defer func() { _ = response.Body.Close() }()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("registry token request was refused")
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, 65537))
	if err != nil || len(body) > 65536 {
		return "", fmt.Errorf("registry token response exceeds its read budget")
	}
	var token struct {
		Token       string `json:"token"`
		AccessToken string `json:"access_token"`
	}
	if json.Unmarshal(body, &token) != nil {
		return "", fmt.Errorf("invalid registry token response")
	}
	if token.Token == "" {
		token.Token = token.AccessToken
	}
	if token.Token == "" || len(token.Token) > 16384 || strings.ContainsAny(token.Token, "\r\n") {
		return "", fmt.Errorf("invalid registry pull token")
	}
	return token.Token, nil
}
