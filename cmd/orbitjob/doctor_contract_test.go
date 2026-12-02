package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type doctorContextTrace struct {
	fixture    kubeRunner
	calls      [][]string
	contextErr error
}

func (k *doctorContextTrace) run(ctx context.Context, args ...string) ([]byte, error) {
	k.calls = append(k.calls, append([]string(nil), args...))
	if strings.Join(args, " ") == "config current-context" {
		if k.contextErr != nil {
			return nil, k.contextErr
		}
		return []byte("selected-cluster\n"), nil
	}
	if len(args) >= 2 && args[0] == "--context" {
		if args[1] != "selected-cluster" {
			return nil, fmt.Errorf("unexpected selected context %q", args[1])
		}
		args = args[2:]
	}
	return k.fixture.run(ctx, args...)
}

func TestDoctorPinsContextBeforeReadingCredentials(t *testing.T) {
	t.Setenv("ORBITJOB_API_KEY", "")
	kube := &doctorContextTrace{fixture: doctorTestKube(false)}
	withFakeKube(t, func() kubeRunner { return kube })
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeItems(t, w, nil)
	}))
	t.Cleanup(api.Close)
	captureStdout(t, func() {
		if err := doctorCommand(t.Context(), []string{"--api-url", api.URL}); err != nil {
			t.Fatalf("doctor: %v", err)
		}
	})
	if len(kube.calls) < 2 || strings.Join(kube.calls[0], " ") != "config current-context" {
		t.Fatalf("doctor did not select a context before inspecting credentials: %v", kube.calls)
	}
	for _, args := range kube.calls[1:] {
		if len(args) < 2 || args[0] != "--context" || args[1] != "selected-cluster" {
			t.Fatalf("cluster read depends on the mutable current context: %v", args)
		}
	}
}

func TestDoctorStopsWhenContextCannotBeSelected(t *testing.T) {
	for _, jsonOutput := range []bool{false, true} {
		t.Run(fmt.Sprintf("json=%v", jsonOutput), func(t *testing.T) {
			t.Setenv("ORBITJOB_API_KEY", "")
			kube := &doctorContextTrace{fixture: doctorTestKube(false), contextErr: fmt.Errorf("kubeconfig unavailable")}
			withFakeKube(t, func() kubeRunner { return kube })
			requests := 0
			api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				requests++
				writeItems(t, w, nil)
			}))
			t.Cleanup(api.Close)
			args := []string{"--api-url", api.URL}
			if jsonOutput {
				args = append(args, "--json")
			}
			output := captureStdout(t, func() {
				if err := doctorCommand(t.Context(), args); err == nil {
					t.Error("doctor accepted unavailable cluster identity")
				}
			})
			if len(kube.calls) != 1 || requests != 0 {
				t.Fatalf("unselected context allowed credential or service reads: calls=%v requests=%d", kube.calls, requests)
			}
			if !strings.Contains(output, "[FAIL]") || !strings.Contains(output, "context") {
				t.Fatalf("missing context failure: %s", output)
			}
			if jsonOutput {
				var lines []CheckLine
				if err := json.Unmarshal([]byte(output), &lines); err != nil || len(lines) != 1 {
					t.Fatalf("context failure is not a diagnostic JSON result: %q, %v", output, err)
				}
			}
		})
	}
}

func TestDoctorRejectsMalformedSuccessfulAPIResponse(t *testing.T) {
	for _, body := range []string{"not JSON", `<html>sign in</html>`, `{}`, `{"items":{}}`, `{"items":[{}]}`, `{"items":[{"id":""}]}`} {
		t.Run(body, func(t *testing.T) {
			t.Setenv("ORBITJOB_API_KEY", "fixture-key")
			withFakeKube(t, func() kubeRunner { return doctorTestKube(false) })
			api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				_, _ = w.Write([]byte(body))
			}))
			t.Cleanup(api.Close)
			output := captureStdout(t, func() {
				if err := doctorCommand(t.Context(), []string{"--api-url", api.URL}); err == nil {
					t.Error("doctor accepted a response without a valid tenant list")
				}
			})
			if !strings.Contains(output, "[FAIL] admin API") || strings.Contains(output, "[OK] admin API") {
				t.Fatalf("malformed response reported as healthy: %s", output)
			}
		})
	}
}

func TestDoctorNormalizesAPIURLLikeOtherCommands(t *testing.T) {
	t.Setenv("ORBITJOB_API_KEY", "fixture-key")
	withFakeKube(t, func() kubeRunner { return doctorTestKube(false) })
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/tenants" {
			http.NotFound(w, r)
			return
		}
		writeItems(t, w, nil)
	}))
	t.Cleanup(api.Close)
	captureStdout(t, func() {
		if err := doctorCommand(t.Context(), []string{"--api-url", api.URL + "/"}); err != nil {
			t.Fatalf("doctor did not normalize API base URL: %v", err)
		}
	})
}
