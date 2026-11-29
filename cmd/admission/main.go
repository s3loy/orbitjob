package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	_ "github.com/lib/pq"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	adminpostgres "orbitjob/internal/admin/store/postgres"
	"orbitjob/internal/admission"
	"orbitjob/internal/operator"
)

func main() {
	if err := run(); err != nil {
		slog.Error("workload admission stopped", "error", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	mapping, err := operator.ParseNamespaceTenants(os.Getenv(operator.NamespaceTenantsTableEnv))
	if err != nil {
		return err
	}
	namespace := os.Getenv("POD_NAMESPACE")
	if namespace == "" {
		return fmt.Errorf("POD_NAMESPACE is required")
	}
	certificate, err := tls.LoadX509KeyPair("/tls/server.crt", "/tls/server.key")
	if err != nil {
		return fmt.Errorf("load admission TLS certificate: %w", err)
	}
	ca, err := os.ReadFile("/tls/ca.crt")
	if err != nil {
		return fmt.Errorf("read admission TLS trust bundle: %w", err)
	}
	roots := x509.NewCertPool()
	if !roots.AppendCertsFromPEM(ca) {
		return fmt.Errorf("invalid admission TLS trust bundle")
	}
	verify := x509.VerifyOptions{DNSName: "orbitjob-admission." + namespace + ".svc", Roots: roots}
	dsn := os.Getenv("RUNTIME_DSN")
	if dsn == "" {
		return fmt.Errorf("RUNTIME_DSN is required")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		return fmt.Errorf("open admission database")
	}
	defer func() { _ = db.Close() }()
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(4)
	db.SetConnMaxLifetime(5 * time.Minute)
	native := make(map[string]bool)
	for _, name := range strings.Split(os.Getenv("ADMISSION_NATIVE_WRITERS"), ",") {
		if name = strings.TrimSpace(name); name != "" {
			native[name] = true
		}
	}
	handler := admission.Server{Namespaces: mapping, DefinitionWriter: "system:serviceaccount:" + namespace + ":orbitjob-admin-api", NativeWriters: native, Definitions: adminpostgres.DefinitionOperations{DB: db}}
	server := &http.Server{Addr: ":8443", Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 16384, TLSConfig: &tls.Config{MinVersion: tls.VersionTLS13, Certificates: []tls.Certificate{certificate}}}
	health := http.NewServeMux()
	prometheus.MustRegister(prometheus.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "orbitjob_admission_tls_not_after_seconds",
		Help: "Expiry time of the loaded admission serving certificate, in Unix seconds.",
	}, func() float64 { return float64(certificate.Leaf.NotAfter.Unix()) }))
	health.Handle("/metrics", promhttp.Handler())
	health.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	health.HandleFunc("/readyz", func(w http.ResponseWriter, r *http.Request) {
		if _, err := certificate.Leaf.Verify(verify); err != nil {
			http.Error(w, "admission TLS certificate cannot be verified", http.StatusServiceUnavailable)
			return
		}
		check, cancel := context.WithTimeout(r.Context(), time.Second)
		defer cancel()
		if db.PingContext(check) != nil {
			http.Error(w, "admission database unavailable", http.StatusServiceUnavailable)
			return
		}
		if _, err := db.ExecContext(check, `SELECT admitted_uid,admission_nonce_hash FROM definition_operations LIMIT 0`); err != nil {
			http.Error(w, "admission schema unavailable", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
	probe := &http.Server{Addr: ":8084", Handler: health, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second, WriteTimeout: 5 * time.Second}
	errorsCh := make(chan error, 2)
	go func() { errorsCh <- server.ListenAndServeTLS("", "") }()
	go func() { errorsCh <- probe.ListenAndServe() }()
	select {
	case <-ctx.Done():
	case err = <-errorsCh:
	}
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = server.Shutdown(shutdown)
	_ = probe.Shutdown(shutdown)
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}
