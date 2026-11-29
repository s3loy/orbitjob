// mq-worker completes simulated tasks synchronously for the HTTP baseline.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"syscall"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

const maxBody = 128 * 1024

var taskID = regexp.MustCompile(`^[a-z][a-z0-9_]{0,60}-[0-9]{6}$`)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	healthcheck := flag.Bool("healthcheck", false, "check the local worker's readiness and exit")
	flag.Parse()
	if flag.NArg() != 0 {
		return errors.New("mq-worker accepts only --healthcheck")
	}
	if *healthcheck {
		client := &http.Client{Timeout: 2 * time.Second}
		response, err := client.Get("http://127.0.0.1:8080/healthz")
		if err != nil {
			return err
		}
		defer response.Body.Close()
		if response.StatusCode != http.StatusNoContent {
			return fmt.Errorf("worker health check returned %s", response.Status)
		}
		return nil
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	server := &http.Server{
		Addr: ":8080", Handler: newHandler(),
		ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second,
		MaxHeaderBytes: 8 * 1024,
	}
	errCh := make(chan error, 1)
	go func() { errCh <- server.ListenAndServe() }()
	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			_ = server.Close()
			return err
		}
		return nil
	}
}

func newHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /work", work)
	return mux
}

func work(w http.ResponseWriter, request *http.Request) {
	mediaType, _, err := mime.ParseMediaType(request.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		http.Error(w, "Content-Type must be application/json", http.StatusUnsupportedMediaType)
		return
	}
	request.Body = http.MaxBytesReader(w, request.Body, maxBody)
	defer request.Body.Close()
	decoder := json.NewDecoder(request.Body)
	decoder.DisallowUnknownFields()
	var message lab.Message
	if err := decoder.Decode(&message); err != nil {
		decodeError(w, err)
		return
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		if err == nil {
			err = errors.New("request contains more than one JSON value")
		}
		decodeError(w, err)
		return
	}
	if !taskID.MatchString(message.ID) || message.SentNS <= 0 || message.WorkMS < 0 || message.WorkMS > 1000 || len(message.Payload) < 1 || len(message.Payload) > 65536 {
		http.Error(w, "invalid task identity, timestamp, duration, or payload", http.StatusBadRequest)
		return
	}
	// This is an I/O-like wait, not a CPU workload. The response is produced
	// only after the simulated work finishes. A canceled caller stops the wait.
	if message.WorkMS > 0 {
		timer := time.NewTimer(time.Duration(message.WorkMS) * time.Millisecond)
		defer timer.Stop()
		select {
		case <-request.Context().Done():
			return
		case <-timer.C:
		}
	}
	if request.Context().Err() != nil {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(message); err != nil {
		fmt.Fprintln(os.Stderr, "write work response:", err)
	}
}

func decodeError(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		http.Error(w, "request exceeds 128 KiB", http.StatusRequestEntityTooLarge)
		return
	}
	http.Error(w, "invalid task JSON", http.StatusBadRequest)
}
