package httplab

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

func sample() lab.Message {
	return lab.Message{ID: "mqhttp1-000000", SentNS: 123, WorkMS: 5, Payload: "payload"}
}

func TestResponseMustPreserveTask(t *testing.T) {
	tests := []struct {
		name   string
		status int
		body   string
		ok     bool
	}{
		{name: "completed task", status: 200, body: `{"id":"mqhttp1-000000","sent_ns":123,"work_ms":5,"payload":"payload"}`, ok: true},
		{name: "changed identity", status: 200, body: `{"id":"another-000000","sent_ns":123,"work_ms":5,"payload":"payload"}`},
		{name: "changed duration", status: 200, body: `{"id":"mqhttp1-000000","sent_ns":123,"work_ms":0,"payload":"payload"}`},
		{name: "missing payload", status: 200, body: `{"id":"mqhttp1-000000","sent_ns":123,"work_ms":5}`},
		{name: "unexpected field", status: 200, body: `{"id":"mqhttp1-000000","sent_ns":123,"work_ms":5,"payload":"payload","extra":true}`},
		{name: "trailing value", status: 200, body: `{"id":"mqhttp1-000000","sent_ns":123,"work_ms":5,"payload":"payload"} {}`},
		{name: "truncated JSON", status: 200, body: `{"id":`},
		{name: "oversized response", status: 200, body: strings.Repeat(" ", maxBody+1)},
		{name: "worker failure", status: 503, body: "unavailable"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodPost || r.Header.Get("Content-Type") != "application/json" {
					t.Errorf("unexpected request: %s, %s", r.Method, r.Header.Get("Content-Type"))
				}
				w.WriteHeader(tt.status)
				_, _ = w.Write([]byte(tt.body))
			}))
			defer server.Close()
			client, transport := newHTTPClient()
			defer transport.CloseIdleConnections()
			got, err := process(context.Background(), client, server.URL, sample())
			if tt.ok {
				if err != nil || got != sample() {
					t.Fatalf("completed task: got=%+v err=%v", got, err)
				}
			} else if err == nil {
				t.Fatal("invalid completion was accepted")
			}
		})
	}
}

func TestWorkPOSTIsNotReplayedOrRedirected(t *testing.T) {
	t.Run("connection loss", func(t *testing.T) {
		var calls atomic.Int32
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			n := calls.Add(1)
			if n == 1 {
				_ = json.NewEncoder(w).Encode(sample())
				return
			}
			conn, _, err := w.(http.Hijacker).Hijack()
			if err != nil {
				t.Error(err)
				return
			}
			_ = conn.Close()
		}))
		defer server.Close()
		client, transport := newHTTPClient()
		defer transport.CloseIdleConnections()
		if _, err := process(context.Background(), client, server.URL, sample()); err != nil {
			t.Fatal(err)
		}
		if _, err := process(context.Background(), client, server.URL, sample()); err == nil {
			t.Fatal("closed connection was accepted as a completion")
		}
		if got := calls.Load(); got != 2 {
			t.Fatalf("POST was replayed: %d total calls, expected 2", got)
		}
	})
	t.Run("redirect", func(t *testing.T) {
		var destinationCalls atomic.Int32
		destination := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			destinationCalls.Add(1)
			_ = json.NewEncoder(w).Encode(sample())
		}))
		defer destination.Close()
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			http.Redirect(w, r, destination.URL, http.StatusTemporaryRedirect)
		}))
		defer server.Close()
		client, transport := newHTTPClient()
		defer transport.CloseIdleConnections()
		if _, err := process(context.Background(), client, server.URL, sample()); err == nil {
			t.Fatal("redirect was accepted")
		}
		if destinationCalls.Load() != 0 {
			t.Fatal("work POST followed a redirect")
		}
	})
}

func TestWorkRequestRespectsCancellation(t *testing.T) {
	started := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		close(started)
		select {
		case <-r.Context().Done():
		case <-time.After(2 * time.Second):
		}
	}))
	defer server.Close()
	client, transport := newHTTPClient()
	defer transport.CloseIdleConnections()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		_, err := process(ctx, client, server.URL, sample())
		done <- err
	}()
	select {
	case <-started:
	case <-time.After(time.Second):
		t.Fatal("request did not reach the worker")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("expected cancellation, got %v", err)
		}
	case <-time.After(time.Second):
		t.Fatal("HTTP work ignored cancellation")
	}
}
