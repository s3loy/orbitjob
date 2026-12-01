package imagepin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestRegistryResolutionPinsExactBytesAndLimitsTokenScope(t *testing.T) {
	body := `{"schemaVersion":2,"mediaType":"application/vnd.oci.image.manifest.v1+json","config":{},"layers":[]}`
	var base string
	calls := 0
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.URL.Path == "/token" {
			if r.URL.Query().Get("scope") != "repository:platform/report:pull" {
				t.Error("token scope expanded")
			}
			_, _ = fmt.Fprint(w, `{"token":"test-only-pull-token"}`)
			return
		}
		if r.URL.Path != "/v2/platform/report/manifests/release" {
			t.Errorf("unexpected manifest path %s", r.URL.Path)
		}
		if r.Header.Get("Authorization") == "" {
			w.Header().Set("WWW-Authenticate", `Bearer realm="`+base+`/token",service="test-registry",scope="repository:untrusted:push"`)
			w.WriteHeader(401)
			return
		}
		if r.Header.Get("Authorization") != "Bearer test-only-pull-token" {
			t.Error("pull token was not scoped to the manifest request")
		}
		_, _ = fmt.Fprint(w, body)
	}))
	defer server.Close()
	base = server.URL
	u, _ := url.Parse(base)
	resolver := New([]string{u.Host}, nil)
	client := server.Client()
	client.CheckRedirect = resolver.client.CheckRedirect
	resolver.client = client
	pinned, err := resolver.Pin(context.Background(), u.Host+"/platform/report:release")
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256([]byte(body))
	want := u.Host + "/platform/report@sha256:" + hex.EncodeToString(sum[:])
	if pinned != want || calls != 3 {
		t.Fatalf("pin=%s want=%s calls=%d", pinned, want, calls)
	}
}

func TestRegistryRejectsDigestMismatchAndUnapprovedAuthenticationEndpoint(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Docker-Content-Digest", "sha256:"+strings.Repeat("a", 64))
		_, _ = fmt.Fprint(w, `{"schemaVersion":2}`)
	}))
	defer server.Close()
	u, _ := url.Parse(server.URL)
	resolver := New([]string{u.Host}, nil)
	resolver.client = server.Client()
	if _, err := resolver.Pin(context.Background(), u.Host+"/platform/report:release"); err == nil {
		t.Fatal("accepted a digest that differs from the manifest bytes")
	}
	resolver.client.Transport = registryRoundTripper(func(_ *http.Request) (*http.Response, error) {
		t.Fatal("an unapproved authentication endpoint reached the transport")
		return nil, nil
	})
	if _, err := resolver.token(context.Background(), resolver.registries["ghcr.io"], "platform/report", `Bearer realm="https://unapproved.example/token"`); err == nil {
		t.Fatal("registry selected an arbitrary token endpoint")
	}
	if _, err := bearerParameters(`Bearer realm="https://ghcr.io/token",realm="https://other/token"`); err == nil {
		t.Fatal("accepted duplicate authentication parameters")
	}
}

func TestPinnedImagesNeedNoNetworkAndRequireAnApprovedRegistry(t *testing.T) {
	resolver := New([]string{"registry.example:5443"}, []string{"[fd00::2]:5443"})
	resolver.client = nil
	digest := "@sha256:" + strings.Repeat("a", 64)
	for _, tc := range []struct{ input, want string }{
		{"report", "docker.io/library/report"},
		{"ghcr.io/platform/report", "ghcr.io/platform/report"},
		{"registry.example:5443/platform/report", "registry.example:5443/platform/report"},
		{"[fd00::2]:5443/platform/report", "[fd00::2]:5443/platform/report"},
	} {
		actual, err := resolver.Pin(context.Background(), tc.input+digest)
		if err != nil || actual != tc.want+digest {
			t.Fatalf("pin %q = %q, want %q: %v", tc.input, actual, tc.want+digest, err)
		}
	}
	if _, err := resolver.Pin(context.Background(), "unapproved.example/platform/report:release"); err == nil {
		t.Fatal("resolved an unapproved registry")
	}
}
