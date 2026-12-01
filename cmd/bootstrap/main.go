// cmd/bootstrap prepares the default tenant and its bootstrap API key. On a
// fresh Helm installation it also initializes the first Console account.
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	"orbitjob/internal/admin/bootstrap"
	adminpostgres "orbitjob/internal/admin/store/postgres"
	"orbitjob/internal/platform/config"

	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
)

// Test seams for newSecretWriter.
var (
	inClusterConfigFn     = rest.InClusterConfig
	newKubernetesClientFn = func(cfg *rest.Config) (kubernetes.Interface, error) {
		return kubernetes.NewForConfig(cfg)
	}
)

const (
	defaultSecretRoot = "/run/secrets/orbitjob"
	defaultNamespace  = "orbitjob-system"
)

func main() {
	dsn := resolveDSN(os.Args)
	if dsn == "" {
		log.Fatal("DSN required: pass as first argument or set DATABASE_DSN / ADMIN_DSN")
	}

	db, err := adminpostgres.Open(dsn)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }()

	writer, err := newSecretWriter()
	if err != nil {
		log.Fatalf("secret writer: %v", err)
	}

	opts, err := resolveBootstrapOptions()
	if err != nil {
		log.Fatal(err)
	}
	opts.Writer = writer

	res, err := bootstrap.EnsureDefault(context.Background(), db, opts)
	if err != nil {
		log.Fatalf("bootstrap: %v", err)
	}

	if jobUID, enabled := os.LookupEnv("ORBITJOB_INITIAL_ADMIN_JOB_UID"); enabled {
		secretWriter, ok := writer.(*bootstrap.K8sSecretWriter)
		if !ok {
			log.Fatal("initial admin bootstrap requires a Kubernetes Secret writer")
		}
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		created, err := bootstrap.EnsureInitialAdmin(ctx, adminpostgres.NewAccountRepository(db), secretWriter, jobUID)
		if err != nil {
			log.Fatalf("initialize admin: %v", err)
		}
		if created {
			fmt.Fprintln(os.Stderr, "Initial Console account admin created.")
		}
	}

	if res.KeyCreated {
		fmt.Fprintln(os.Stderr, "Bootstrap API key created.")
		return
	}
	fmt.Fprintln(os.Stderr, "Default API key already exists.")
}

func resolveBootstrapOptions() (bootstrap.Options, error) {
	opts := bootstrap.Options{
		APIKey:             os.Getenv("ADMIN_BOOTSTRAP_API_KEY"),
		DisallowDefaultKey: os.Getenv("APP_ENV") == "production",
	}
	if opts.APIKey == "" && opts.DisallowDefaultKey {
		return bootstrap.Options{}, errors.New("ADMIN_BOOTSTRAP_API_KEY is required when APP_ENV=production")
	}
	return opts, nil
}

func resolveDSN(args []string) string {
	if len(args) > 1 && args[1] != "" {
		return args[1]
	}
	dsn, _, _ := config.ResolveDatabaseDSN("ADMIN_DSN", "DATABASE_DSN")
	return dsn
}

func newSecretWriter() (bootstrap.SecretWriter, error) {
	if os.Getenv("ADMIN_BOOTSTRAP_SECRET_BACKEND") == "local" || !inCluster() {
		root := os.Getenv("ADMIN_BOOTSTRAP_SECRET_ROOT")
		if root == "" {
			root = defaultSecretRoot
		}
		return &bootstrap.LocalFileSecretWriter{Root: root}, nil
	}

	cfg, err := inClusterConfigFn()
	if err != nil {
		return nil, fmt.Errorf("in-cluster config: %w", err)
	}
	client, err := newKubernetesClientFn(cfg)
	if err != nil {
		return nil, fmt.Errorf("k8s client: %w", err)
	}
	ns := os.Getenv("ADMIN_BOOTSTRAP_NAMESPACE")
	if ns == "" {
		ns = defaultNamespace
	}
	return &bootstrap.K8sSecretWriter{Client: client, Namespace: ns}, nil
}

func inCluster() bool {
	return os.Getenv("KUBERNETES_SERVICE_HOST") != ""
}
