// Package httplab measures a synchronous HTTP request that completes its work
// before responding. It does not provide durable queueing or delivery recovery.
package httplab

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"orbitjob-mq-lab/internal/lab"
	"orbitjob-mq-lab/internal/synclab"
)

const maxBody = 128 * 1024

type client struct {
	lab.Client
	base      string
	http      *http.Client
	transport *http.Transport
}

func New(cfg lab.Config) (lab.Client, error) {
	base := strings.TrimRight(cfg.URL, "/")
	if base == "" {
		base = "http://127.0.0.1:28080"
	}
	u, err := url.Parse(base)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.RawQuery != "" || u.Fragment != "" {
		return nil, errors.New("HTTP worker URL must be an http(s) base URL without a query or fragment")
	}
	httpClient, transport := newHTTPClient()
	inner, err := synclab.New(cfg, func(ctx context.Context, message lab.Message) (lab.Message, error) {
		return process(ctx, httpClient, base+"/work", message)
	}, true)
	if err != nil {
		transport.CloseIdleConnections()
		return nil, err
	}
	return &client{Client: inner, base: base, http: httpClient, transport: transport}, nil
}

func newHTTPClient() (*http.Client, *http.Transport) {
	transport := &http.Transport{
		DialContext:           (&net.Dialer{Timeout: 3 * time.Second, KeepAlive: 30 * time.Second}).DialContext,
		MaxConnsPerHost:       4,
		MaxIdleConns:          4,
		MaxIdleConnsPerHost:   4,
		IdleConnTimeout:       30 * time.Second,
		ResponseHeaderTimeout: 5 * time.Second,
		DisableCompression:    true,
	}
	return &http.Client{
		Transport: transport,
		Timeout:   10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}, transport
}

func (c *client) Setup(ctx context.Context) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/healthz", nil)
	if err != nil {
		return err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return fmt.Errorf("HTTP worker health check: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusNoContent {
		return fmt.Errorf("HTTP worker health check returned %s", response.Status)
	}
	return c.Client.Setup(ctx)
}

func process(ctx context.Context, httpClient *http.Client, endpoint string, message lab.Message) (lab.Message, error) {
	body, err := json.Marshal(message)
	if err != nil {
		return lab.Message{}, err
	}
	if len(body) > maxBody {
		return lab.Message{}, errors.New("HTTP task exceeds the 128 KiB request limit")
	}
	// Use a non-rewindable body and a non-idempotent POST. In particular, omit
	// GetBody so Transport cannot replay even a reused-connection write failure.
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, io.NopCloser(bytes.NewReader(body)))
	if err != nil {
		return lab.Message{}, err
	}
	request.ContentLength = int64(len(body))
	request.Header.Set("Content-Type", "application/json")
	response, err := httpClient.Do(request)
	if err != nil {
		return lab.Message{}, fmt.Errorf("HTTP work outcome may be unknown: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return lab.Message{}, fmt.Errorf("HTTP worker returned %s", response.Status)
	}
	responseBody, err := io.ReadAll(io.LimitReader(response.Body, maxBody+1))
	if err != nil {
		return lab.Message{}, fmt.Errorf("read HTTP work response: %w", err)
	}
	if len(responseBody) > maxBody {
		return lab.Message{}, errors.New("HTTP work response exceeds 128 KiB")
	}
	var completed lab.Message
	decoder := json.NewDecoder(bytes.NewReader(responseBody))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&completed); err != nil {
		return lab.Message{}, fmt.Errorf("decode HTTP work response: %w", err)
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		return lab.Message{}, errors.New("HTTP work response contains trailing data")
	}
	if completed != message {
		return lab.Message{}, errors.New("HTTP work response changed the task identity or payload")
	}
	return completed, nil
}

func (c *client) Close() error {
	err := c.Client.Close()
	c.transport.CloseIdleConnections()
	return err
}
