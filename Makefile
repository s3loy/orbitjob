.PHONY: dev build build-all test test-cover test-cover-check test-race bench bench-etcd-memory bench-etcd integration
.PHONY: lint vet check openapi-check openapi-gen tidy-check hooks
.PHONY: docker-build kind-load observability-status
.PHONY: kind-up kind-db kind-status kind-down kind-verify kind-env test-python
.PHONY: kind-clusters kind-clean-stale kind-start kind-limits
.PHONY: helm-migrations-sync helm-migrations-check helm-check
.PHONY: migrate-up migrate-version
.PHONY: loadtest-preflight loadtest-generate loadtest-prepare loadtest-run
.PHONY: loadtest-verify loadtest-report loadtest-clean loadtest-smoke loadtest-long loadtest-full
.PHONY: clean

DEV_DSN      ?= postgres://postgres:postgres@localhost:5432/orbitjob?sslmode=disable
DATABASE_URL ?= postgres://postgres:postgres@localhost:5432/orbitjob?sslmode=disable

# ---- Local commit hooks ----
# Install pre-commit and ggshield using CONTRIBUTING.md, "Local hooks", then
# authenticate ggshield and install the Git hooks.
# `pre-commit install` also installs the commit-msg hook, via
# default_install_hook_types in .pre-commit-config.yaml. Bypassing with
# `git commit --no-verify` is for documented emergencies only (CONTRIBUTING.md).
hooks:
	@if ! command -v pre-commit >/dev/null 2>&1; then \
		echo "pre-commit is not installed. See CONTRIBUTING.md, Local hooks." >&2; \
		echo "Use your package manager, pipx or a Python virtual environment." >&2; \
		exit 1; \
	fi
	pre-commit install

# ---- Build ----
build:
	go build ./...

build-all:
	@mkdir -p bin
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/admin-api   ./cmd/admin-api/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/scheduler   ./cmd/scheduler/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/operator    ./cmd/operator/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/configure   ./cmd/configure/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/bootstrap   ./cmd/bootstrap/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/migrate     ./cmd/migrate/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/log-archive ./cmd/log-archive/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/orbitjob    ./cmd/orbitjob/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/orbitjob-identity ./cmd/orbitjob-identity/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/healthcheck ./cmd/healthcheck/
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/admission ./cmd/admission/

# ---- Test ----
test:
	go test ./...

test-cover:
	go test -coverprofile=coverage.out ./...
	go tool cover -func=coverage.out

# Coverage gate, threshold defined in CONTRIBUTING.md
test-cover-check: test-cover
	bash scripts/check-coverage.sh coverage.out

test-race:
	go test -race ./...

# Packages that carry benchmarks. `bench` is scoped to them so it stays a
# fast always-on target; plain ./... would rerun every test suite for the
# same measurements.
BENCH_PACKAGES := \
	./internal/core/domain/coordination/ \
	./internal/core/domain/jobrun/ \
	./internal/core/domain/check/ \
	./internal/core/app/execution/ \
	./internal/core/app/checkobserve/ \
	./internal/platform/election/

# -run='^$' skips the test suites: the benchmark run measures, it does not
# re-verify. bench.txt is the file the Benchmark workflow feeds to
# github-action-benchmark, so the tee is part of the contract.
bench:
	bash scripts/run-benchmarks.sh $(BENCH_PACKAGES)

# bench-etcd-memory runs the election benchmarks at higher count for
# benchstat-style comparisons. Takes minutes: the contention benchmark holds
# each lock for a millisecond by design.
bench-etcd-memory:
	go test -run='^$$' -bench=. -benchmem -count=5 ./internal/platform/election/

# bench-etcd runs the election benchmarks against a live etcd. Requires an
# etcd reachable at ETCD_ENDPOINTS (default localhost:2379). Against an
# unreachable endpoint the run does not fail fast — the etcd client retries
# in the background — so bring the server up first.
bench-etcd:
	go test -tags etcd -run='^$$' -bench=. -benchmem -count=5 ./internal/platform/election/

# Integration packages share one database and some tests rebuild public, so
# package-level parallelism can remove pgcrypto while another package uses it.
integration:
	@test -n "$$TEST_DATABASE_DSN" || { printf 'TEST_DATABASE_DSN is required; integration tests must not be skipped\n' >&2; exit 2; }
	go test -p=1 -count=1 -tags integration ./db/migrations ./internal/platform/postgrestest ./internal/admin/bootstrap ./internal/admin/http ./internal/admin/store/postgres ./internal/core/store/postgres ./scripts/loadtest ./deploy/kind/console-fixture

# ---- Lint & Vet ----
lint:
	golangci-lint run

vet:
	go vet ./...

# ---- Quality Checks ----
check: lint vet test-race openapi-check tidy-check

test-python:
	@set -e; for test_file in scripts/*_test.py; do python3 -B "$$test_file"; done
	@echo "All checks passed."

openapi-check:
	go run ./cmd/openapi-gen -check -out api/openapi.yaml

openapi-gen:
	go run ./cmd/openapi-gen -out api/openapi.yaml

tidy-check:
	go mod tidy -diff

# ---- Docker ----
# Local builds serve development only. Published images are built and pushed
# by release.yml on tag; helm install pulls ghcr.io/s3loy/orbitjob-* directly.
#
# TAG follows the chart appVersion, so upgrades touch Chart.yaml only.
# Dev loop: make docker-build TAG=dev && make kind-load TAG=dev
REGISTRY ?= ghcr.io/s3loy
APP_VERSION := $(shell sed -n 's/^appVersion: *"\(.*\)"/\1/p' charts/orbitjob/Chart.yaml)
TAG ?= v$(APP_VERSION)

DOCKER_COMPONENTS := admin-api:admin scheduler:scheduler operator:operator migrate:migrate bootstrap:bootstrap log-archive:log-archive admission:admission

docker-build:
	@set -e; for pair in $(DOCKER_COMPONENTS); do \
	  name=$${pair%%:*}; target=$${pair##*:}; \
	  echo "==> orbitjob-$$name (target $$target)"; \
	  bash scripts/registry-mirror-kind.sh build --target $$target -t $(REGISTRY)/orbitjob-$$name:$(TAG) .; \
	done

# Load locally built images into kind to avoid a registry pull
kind-load:
	@set -e; for pair in $(DOCKER_COMPONENTS); do \
	  name=$${pair%%:*}; \
	  echo "==> load orbitjob-$$name"; \
	  kind load docker-image $(REGISTRY)/orbitjob-$$name:$(TAG) --name $(KIND_CLUSTER); \
	done

	@bash scripts/load-log-collector.sh $(KIND_CLUSTER)

# The Docker Compose local path was removed. The product is Kubernetes-only and
# the operator needs a cluster, so a Compose install could not run it; the
# Dockerfile can no longer build the dispatcher or worker stages either. Use the
# kind path (make kind-up -> kind-db -> docker-build -> kind-load -> helm).
#
# Checks an installation that is already running and port-forwarded.
observability-status:
	@bash scripts/observability-status.sh

# Installs the cluster observability stack: kube-prometheus-stack as its OWN
# helm release into the "monitoring" namespace (never part of charts/orbitjob),
# plus the OrbitJob scrape wiring, alert rules, and Grafana dashboard. Values
# come from the file under deploy/monitoring/, never from --set. Idempotent:
# re-running an upgrade with the same values is a no-op. Never touches the
# orbitjob release.
KPS_VERSION ?= 91.4.1

monitoring-up:
	helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null 2>&1 || true
	helm repo update prometheus-community >/dev/null
	helm upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack \
	  --version $(KPS_VERSION) \
	  --namespace monitoring --create-namespace \
	  -f deploy/monitoring/values-kube-prometheus-stack.yaml
	kubectl apply -f deploy/monitoring/namespace.yaml
	kubectl apply -f deploy/monitoring/orbitjob-observability.yaml
	kubectl apply -f deploy/monitoring/grafana-dashboards.yaml

monitoring-down:
	kubectl delete -f deploy/monitoring/orbitjob-observability.yaml --ignore-not-found
	kubectl delete -f deploy/monitoring/grafana-dashboards.yaml --ignore-not-found
	helm uninstall kube-prometheus-stack --namespace monitoring || true
	kubectl delete namespace monitoring --ignore-not-found

# ---- Local Kubernetes ----
# The canonical local cluster. Reuse it for every checkout and task; do not
# create one kind cluster per task or worktree. Verification scripts may create
# their own fixed-name clusters, but they must delete them when done.
KIND_CLUSTER ?= orbitjob-dev

helm-migrations-sync:
	bash scripts/helm-migrations.sh sync

helm-migrations-check:
	bash scripts/helm-migrations.sh check

# operator.namespaceTenants is required, so rendering the chart needs a value.
# The bootstrap tenant owns the default namespace, which is what a local install
# uses too.
HELM_SAMPLE_TENANTS ?= "default=00000000000000000000000001"

helm-check: helm-migrations-check
	helm lint charts/orbitjob --set operator.namespaceTenants=$(HELM_SAMPLE_TENANTS)
	helm template orbitjob charts/orbitjob --set operator.namespaceTenants=$(HELM_SAMPLE_TENANTS) >/dev/null
	bash scripts/chart-assert.sh

# Prepares PostgreSQL and the installation Secret the chart needs. kind-up only
# builds the cluster; without this the Helm hooks fail with
# CreateContainerConfigError and the release lands in `failed`.
kind-db:
	@if [ -n "$${ORBITJOB_REGISTRY_MIRRORS:-}" ]; then \
	  test "$$(kubectl config current-context)" = kind-$(KIND_CLUSTER) || \
	    { echo 'kind-db requires the kind-$(KIND_CLUSTER) context with a registry mirror profile' >&2; exit 1; }; \
	  bash scripts/registry-mirror-kind.sh preload-postgres $(KIND_CLUSTER); \
	fi
	bash scripts/kind-db.sh

kind-up:
	@if kind get clusters | grep -qx "$(KIND_CLUSTER)"; then \
		echo "kind cluster $(KIND_CLUSTER) already exists."; \
	elif [ -n "$${ORBITJOB_REGISTRY_MIRRORS:-}" ]; then \
		bash scripts/registry-mirror-kind.sh create $(KIND_CLUSTER) --config deploy/kind/orbitjob-dev.yaml --wait 5m; \
	else \
		kind create cluster --name $(KIND_CLUSTER) --config deploy/kind/orbitjob-dev.yaml --wait 5m; \
	fi
	@if [ -n "$${ORBITJOB_REGISTRY_MIRRORS:-}" ]; then \
		bash scripts/registry-mirror-kind.sh apply $(KIND_CLUSTER); \
	fi
	@bash scripts/kind-node-limits.sh $(KIND_CLUSTER)
	@kubectl config use-context kind-$(KIND_CLUSTER) >/dev/null
	@$(MAKE) --no-print-directory kind-status

kind-status:
	@test "$$(kubectl config current-context)" = "kind-$(KIND_CLUSTER)"
	@kubectl wait --for=condition=Ready node/$(KIND_CLUSTER)-control-plane --timeout=60s
	@kubectl get nodes -o wide
	@kubectl get pods -A

kind-verify: helm-check
	ORBITJOB_IMAGE_TAG=$(TAG) bash deploy/kind/verify-install.sh

# List every kind cluster so stale per-task clusters are visible.
kind-clusters:
	@kind get clusters

# Dry-run by default; pass ARGS=--yes to delete non-allowlisted orbitjob-* clusters.
kind-clean-stale:
	@bash scripts/local-cluster-cleanup.sh $(ARGS)

# Start a stopped cluster one node at a time and wait for readiness.
kind-start:
	@bash scripts/kind-start.sh $(KIND_CLUSTER)

# Apply cgroup limits and disable auto-restart on an existing cluster's nodes.
kind-limits:
	@bash scripts/kind-node-limits.sh $(KIND_CLUSTER)

kind-down:
	@printf "Type 'delete-kind' to remove the $(KIND_CLUSTER) cluster: "; read answer; \
	[ "$$answer" = "delete-kind" ] || { echo "Cancelled."; exit 1; }; \
	kind delete cluster --name $(KIND_CLUSTER)

kind-env:
	@context="kind-$(KIND_CLUSTER)"; \
	if ! current_context=$$(kubectl config current-context 2>/dev/null) || [ "$$current_context" != "$$context" ]; then \
		printf 'Error: Not connected to %s cluster\n' "$$context" >&2; \
		printf 'Run: kubectl config use-context %s\n' "$$context" >&2; \
		exit 1; \
	fi; \
	if ! encoded_key=$$(kubectl --context "$$context" -n orbitjob-system get secret bootstrap-api-key -o jsonpath='{.data.api-key}'); then \
		echo "Error: Cannot read bootstrap-api-key in orbitjob-system." >&2; \
		exit 1; \
	fi; \
	if ! api_key=$$(printf '%s' "$$encoded_key" | base64 -d) || [ -z "$$api_key" ]; then \
		echo "Error: bootstrap-api-key must contain a nonempty base64-encoded api-key field." >&2; \
		exit 1; \
	fi; \
	escaped_key=$$(printf '%s' "$$api_key" | sed "s/'/'\\\\''/g") || exit 1; \
	printf '# OrbitJob environment variables for %s\n' "$$context"; \
	printf "export ORBITJOB_API_KEY='%s'\n" "$$escaped_key"; \
	printf "export ORBITJOB_API='http://localhost:18080'\n"

# ---- Database Migrations ----
migrate-up:
	MIGRATION_MODE=migrate MIGRATOR_DSN="$(DATABASE_URL)" MIGRATIONS_DIR=db/migrations go run ./cmd/migrate

migrate-version:
	psql "$(DATABASE_URL)" -Atqc 'SELECT COALESCE(max(version), 0) FROM schema_migrations'

# ---- Clean ----
clean:
	rm -f coverage.out
	rm -rf bin/

# ---- Load Qualification ----
# Config and profile must stay in sync: standard.yaml→standard,
# smoke.yaml→smoke, long.yaml→long.
LOADTEST_CONFIG ?= test/load/config/standard.yaml
LOADTEST_PROFILE ?= standard
LOADTEST_IMAGES ?= test/load/config/images.lock.yaml
RUN_ID ?= $(shell date -u +%Y%m%dT%H%M%SZ)-$(shell git rev-parse --short HEAD)

loadtest-preflight:
	go run ./scripts/loadtest preflight --config "$(LOADTEST_CONFIG)" --images "$(LOADTEST_IMAGES)" --profile "$(LOADTEST_PROFILE)"

loadtest-generate:
	go run ./scripts/loadtest generate --config "$(LOADTEST_CONFIG)" --images "$(LOADTEST_IMAGES)" --profile "$(LOADTEST_PROFILE)" --run-id "$(RUN_ID)"

# The fixture TLS secret is generated right before it is applied, never
# committed: the private key does not enter git history.
loadtest-prepare:
	kubectl apply -f deploy/load/namespace.yaml
	kubectl apply -f deploy/load/operations-rbac.yaml
	kubectl apply -f deploy/load/fixture-configmap.yaml
	bash deploy/load/make-tls-cert.sh
	kubectl apply -f deploy/load/fixture-tls-secret.yaml
	kubectl apply -f deploy/load/fixture.yaml
	kubectl apply -f deploy/load/postgres.yaml

loadtest-run:
	@echo "loadtest run requires a live cluster; use make loadtest-full for full flow"

loadtest-verify:
	go run ./scripts/loadtest verify --config "$(LOADTEST_CONFIG)" --run-id "$(RUN_ID)"

loadtest-report:
	go run ./scripts/loadtest report --run-id "$(RUN_ID)"

loadtest-clean:
	@test -n "$(RUN_ID)" || { printf 'RUN_ID is required\n' >&2; exit 2; }
	go run ./scripts/loadtest clean --run-id "$(RUN_ID)" --confirm

loadtest-smoke:
	@echo "NON-STANDARD RUN - NOT A RELEASE QUALIFICATION"
	go run ./scripts/loadtest preflight --config test/load/config/smoke.yaml --images "$(LOADTEST_IMAGES)" --profile smoke --check-only

loadtest-long:
	@echo "NON-STANDARD RUN - NOT A RELEASE QUALIFICATION"
	go run ./scripts/loadtest preflight --config test/load/config/long.yaml --images "$(LOADTEST_IMAGES)" --profile long --check-only

loadtest-full: loadtest-preflight loadtest-generate
	@echo "Full 4-hour qualification run requires manual review of preflight and generated manifest."
