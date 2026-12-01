package imagepin

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"slices"
	"strings"
	"testing"
)

func TestRegistryTransportRestrictsDNSAndDialToApprovedDestinations(t *testing.T) {
	const authority = "registry.example:5443"
	dialErr := errors.New("stub did not connect")
	for _, tc := range []struct {
		name    string
		private bool
		want    []string
	}{
		{name: "public", want: []string{"93.184.216.34:5443"}},
		{name: "explicit private", private: true, want: []string{"10.1.0.2:5443", "100.72.0.2:5443", "[fd00::2]:5443", "93.184.216.34:5443"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var lookups []string
			var dials []string
			client := newRegistryClient(map[string]bool{authority: tc.private},
				func(_ context.Context, host string) ([]net.IPAddr, error) {
					lookups = append(lookups, host)
					var addresses []net.IPAddr
					for _, ip := range []string{
						"127.0.0.1", "::ffff:127.0.0.1", "169.254.1.2", "fe80::2", "224.0.0.2",
						"10.1.0.2", "100.72.0.2", "fd00::2", "93.184.216.34",
					} {
						addresses = append(addresses, net.IPAddr{IP: net.ParseIP(ip)})
					}
					return addresses, nil
				},
				func(_ context.Context, network, address string) (net.Conn, error) {
					if network != "tcp" {
						t.Errorf("unexpected network %q", network)
					}
					dials = append(dials, address)
					return nil, dialErr
				},
			)
			transport := client.Transport.(*http.Transport)
			if transport.Proxy != nil {
				t.Fatal("registry transport enables a proxy")
			}
			if _, err := transport.DialContext(context.Background(), "tcp", "registry.example:443"); err == nil {
				t.Fatal("transport accepted an unapproved port")
			}
			if _, err := transport.DialContext(context.Background(), "tcp", "unapproved.example:5443"); err == nil {
				t.Fatal("transport accepted an unapproved authority")
			}
			if len(lookups) != 0 || len(dials) != 0 {
				t.Fatalf("unapproved authority reached DNS or dialer: %v, %v", lookups, dials)
			}
			if _, err := transport.DialContext(context.Background(), "tcp", authority); !errors.Is(err, dialErr) {
				t.Fatalf("approved authority did not reach the stub dialer: %v", err)
			}
			if !slices.Equal(lookups, []string{"registry.example"}) || !slices.Equal(dials, tc.want) {
				t.Fatalf("lookups = %v, dials = %v, want %v", lookups, dials, tc.want)
			}
		})
	}
}

type registryRoundTripper func(*http.Request) (*http.Response, error)

func (roundTrip registryRoundTripper) RoundTrip(request *http.Request) (*http.Response, error) {
	return roundTrip(request)
}

func TestRegistryRequestKeepsApprovedOriginAndDoesNotFollowRedirect(t *testing.T) {
	resolver := New([]string{" Registry.Example:5443 "}, nil)
	var requests []string
	resolver.client.Transport = registryRoundTripper(func(request *http.Request) (*http.Response, error) {
		requests = append(requests, request.URL.String())
		return &http.Response{
			StatusCode: http.StatusFound,
			Header:     http.Header{"Location": {"/v2/other/manifests/release"}},
			Body:       http.NoBody,
		}, nil
	})
	if _, err := resolver.Pin(context.Background(), "registry.example:5443/platform/report:release"); err == nil {
		t.Fatal("redirect was accepted as a manifest")
	}
	want := []string{"https://registry.example:5443/v2/platform/report/manifests/release"}
	if !slices.Equal(requests, want) {
		t.Fatalf("requests = %v, want %v", requests, want)
	}
}

func TestDockerHubTokenUsesFixedAuthenticationOrigin(t *testing.T) {
	resolver := New(nil, nil)
	var requests int
	resolver.client.Transport = registryRoundTripper(func(request *http.Request) (*http.Response, error) {
		requests++
		if request.URL.Scheme != "https" || request.URL.Host != "auth.docker.io" || request.URL.Path != "/token" {
			t.Errorf("unexpected token URL %q", request.URL)
		}
		if request.URL.Query().Get("scope") != "repository:platform/report:pull" {
			t.Errorf("unexpected token scope %q", request.URL.Query().Get("scope"))
		}
		return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(`{"token":"test-only"}`))}, nil
	})
	challenge := `Bearer realm="https://auth.docker.io/token",service="registry.docker.io"`
	token, err := resolver.token(context.Background(), resolver.registries[dockerRegistry], "platform/report", challenge)
	if err != nil || token != "test-only" || requests != 1 {
		t.Fatalf("expected one successful token request, got %d and %v", requests, err)
	}
}
