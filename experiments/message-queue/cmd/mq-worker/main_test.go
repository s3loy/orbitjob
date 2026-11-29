package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

func task() lab.Message {
	return lab.Message{ID: "mqhttp1-000000", SentNS: 123, Payload: "payload"}
}

func taskJSON(t *testing.T, message lab.Message) []byte {
	t.Helper()
	body, err := json.Marshal(message)
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func TestWorkerCompletesThenEchoesTask(t *testing.T) {
	message := task()
	message.WorkMS = 30
	request := httptest.NewRequest(http.MethodPost, "/work", bytes.NewReader(taskJSON(t, message)))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	start := time.Now()
	newHandler().ServeHTTP(response, request)
	if response.Code != http.StatusOK || time.Since(start) < 30*time.Millisecond {
		t.Fatalf("work was not completed before response: code=%d elapsed=%v", response.Code, time.Since(start))
	}
	var completed lab.Message
	if err := json.Unmarshal(response.Body.Bytes(), &completed); err != nil || completed != message {
		t.Fatalf("task changed: %+v, %v", completed, err)
	}
}

func TestWorkerRejectsInvalidTasks(t *testing.T) {
	tooLong := task()
	tooLong.Payload = strings.Repeat("x", 65537)
	oversized := task()
	oversized.Payload = strings.Repeat("x", maxBody)
	negativeDuration := task()
	negativeDuration.WorkMS = -1
	longDuration := task()
	longDuration.WorkMS = 1001
	tests := []struct {
		name, body string
		status     int
	}{
		{"invalid identity", `{"id":"bad","sent_ns":123,"payload":"x"}`, 400},
		{"missing timestamp", `{"id":"mqhttp1-000000","payload":"x"}`, 400},
		{"unknown field", `{"id":"mqhttp1-000000","sent_ns":123,"payload":"x","extra":true}`, 400},
		{"trailing value", string(taskJSON(t, task())) + " {}", 400},
		{"malformed JSON", `{"id":`, 400},
		{"long payload", string(taskJSON(t, tooLong)), 400},
		{"oversized body", string(taskJSON(t, oversized)), 413},
		{"negative duration", string(taskJSON(t, negativeDuration)), 400},
		{"long duration", string(taskJSON(t, longDuration)), 400},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/work", strings.NewReader(tt.body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			newHandler().ServeHTTP(response, request)
			if response.Code != tt.status {
				t.Fatalf("got HTTP %d, expected %d: %s", response.Code, tt.status, response.Body.String())
			}
		})
	}
}

func TestWorkerHealthAndMethods(t *testing.T) {
	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{http.MethodGet, "/healthz", http.StatusNoContent},
		{http.MethodGet, "/work", http.StatusMethodNotAllowed},
		{http.MethodPost, "/healthz", http.StatusMethodNotAllowed},
		{http.MethodGet, "/missing", http.StatusNotFound},
	} {
		response := httptest.NewRecorder()
		newHandler().ServeHTTP(response, httptest.NewRequest(tc.method, tc.path, nil))
		if response.Code != tc.status {
			t.Fatalf("%s %s: got %d, expected %d", tc.method, tc.path, response.Code, tc.status)
		}
	}
	response := httptest.NewRecorder()
	newHandler().ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/work", bytes.NewReader(taskJSON(t, task()))))
	if response.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("missing content type: %d", response.Code)
	}
}

func TestWorkerStopsCanceledWait(t *testing.T) {
	message := task()
	message.WorkMS = 1000
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	request := httptest.NewRequest(http.MethodPost, "/work", bytes.NewReader(taskJSON(t, message))).WithContext(ctx)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		newHandler().ServeHTTP(response, request)
		close(done)
	}()
	select {
	case <-done:
		if response.Body.Len() != 0 {
			t.Fatal("canceled task produced a completed response")
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("worker continued waiting after cancellation")
	}
}
