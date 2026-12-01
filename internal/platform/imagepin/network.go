package imagepin

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"
)

const dockerRegistry = "registry-1.docker.io"

var dockerAuth = registryDestination{origin: url.URL{Scheme: "https", Host: "auth.docker.io"}}

type registryDestination struct {
	origin url.URL
}

func configuredRegistry(authority string) (registryDestination, bool) {
	authority = strings.ToLower(strings.TrimSpace(authority))
	origin, err := url.Parse("https://" + authority)
	if err != nil || origin.Host != authority || origin.Hostname() == "" {
		return registryDestination{}, false
	}
	return registryDestination{origin: *origin}, true
}

func (d registryDestination) dialAddress() string {
	port := d.origin.Port()
	if port == "" {
		port = "443"
	}
	return net.JoinHostPort(d.origin.Hostname(), port)
}

func (d registryDestination) request(ctx context.Context, path string) (*http.Request, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, d.origin.String(), nil)
	if err != nil {
		return nil, err
	}
	// Only a configured origin supplies the request authority.
	request.URL.Path = path
	return request, nil
}

var sharedAddressSpace = netip.MustParsePrefix("100.64.0.0/10")
var thisNetwork = netip.MustParsePrefix("0.0.0.0/8")
var reservedIPv4 = netip.MustParsePrefix("240.0.0.0/4")

func registryAddressAllowed(ip netip.Addr, private bool) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || thisNetwork.Contains(ip) || reservedIPv4.Contains(ip) {
		return false
	}
	return private || (!ip.IsPrivate() && !sharedAddressSpace.Contains(ip))
}

func newRegistryClient(
	destinations map[string]bool,
	lookup func(context.Context, string) ([]net.IPAddr, error),
	dial func(context.Context, string, string) (net.Conn, error),
) *http.Client {
	transport := &http.Transport{
		ForceAttemptHTTP2:   true,
		MaxIdleConns:        100,
		IdleConnTimeout:     90 * time.Second,
		TLSHandshakeTimeout: 10 * time.Second,
		DialContext: func(ctx context.Context, network, address string) (net.Conn, error) {
			private, approved := destinations[address]
			if !approved {
				return nil, fmt.Errorf("registry destination is not approved")
			}
			host, port, err := net.SplitHostPort(address)
			if err != nil {
				return nil, err
			}
			addresses, err := lookup(ctx, host)
			if err != nil {
				return nil, err
			}
			last := fmt.Errorf("registry has no approved address")
			for _, address := range addresses {
				ip, ok := netip.AddrFromSlice(address.IP)
				if !ok || !registryAddressAllowed(ip, private) {
					continue
				}
				conn, err := dial(ctx, network, net.JoinHostPort(ip.Unmap().String(), port))
				if err == nil {
					return conn, nil
				}
				last = err
			}
			return nil, last
		},
	}
	return &http.Client{Transport: transport, Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}
