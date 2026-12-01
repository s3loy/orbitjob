package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"

	"orbitjob/internal/admin/http/apperror"
	"orbitjob/internal/core/domain/policy"
)

func TestAuth_BearerToken_Valid(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	hash, _ := bcrypt.GenerateFromPassword([]byte(key), bcrypt.MinCost)

	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_001", "tenant-42", "tenant", nil, nil, string(hash), nil, nil))

	auth := NewAuth(db)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/api/v1/jobs", nil)
	c.Request.Header.Set("Authorization", "Bearer "+key)

	auth.Middleware()(c)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	tid, src := TenantID(c.Request.Context())
	if tid != "tenant-42" {
		t.Fatalf("expected tenant-42, got %q", tid)
	}
	if src != TenantSourceAPIKey {
		t.Fatalf("expected api_key source, got %q", src)
	}
}

func TestAuth_BearerToken_DatabaseUnavailable(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_badkey0000000000"

	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_badkey00").
		WillReturnError(sqlmock.ErrCancelled)

	auth := NewAuth(db)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/api/v1/jobs", nil)
	c.Request.Header.Set("Authorization", "Bearer "+key)

	auth.Middleware()(c)

	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
	if !c.IsAborted() {
		t.Fatal("expected request to be aborted")
	}
}

type unavailableDocuments struct{}

func (unavailableDocuments) EffectiveDocuments(context.Context, string, string) ([]policy.Document, error) {
	return nil, context.DeadlineExceeded
}

func TestAuth_RunRead_PermissionsUnavailable(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	hash, err := bcrypt.GenerateFromPassword([]byte(key), bcrypt.MinCost)
	if err != nil {
		t.Fatalf("hash test key: %v", err)
	}
	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_001", "tenant-42", "tenant", nil, nil, string(hash), nil, nil))

	auth := NewAuth(db)
	auth.Documents = unavailableDocuments{}
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/v1/instances/15", nil)
	c.Request.Header.Set("Authorization", "Bearer "+key)
	auth.Middleware()(c)

	if w.Code != http.StatusServiceUnavailable || !c.IsAborted() {
		t.Fatalf("expected an aborted 503 request, got status %d and aborted=%t", w.Code, c.IsAborted())
	}
	if got := w.Header().Get("Retry-After"); got != "1" {
		t.Errorf("Retry-After = %q, want 1", got)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestAuth_NoToken_PrivatePath_401(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/api/v1/jobs", nil)

	auth.Middleware()(c)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
	if !c.IsAborted() {
		t.Fatal("expected request to be aborted")
	}
}

func TestAuth_NoToken_PublicPath_Allowed(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)

	for _, path := range []string{"/healthz", "/openapi.json", "/metrics"} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("GET", path, nil)

		auth.Middleware()(c)

		if c.IsAborted() {
			t.Fatalf("expected %s to be public, but request was aborted", path)
		}
	}
}

func TestAuth_HeaderFallback_Disabled(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/api/v1/jobs", nil)
	c.Request.Header.Set("X-OrbitJob-Tenant-Id", "tenant-fallback")

	auth.Middleware()(c)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when only header is provided, got %d", w.Code)
	}
	if !c.IsAborted() {
		t.Fatal("expected request to be aborted")
	}
}

// --- validateAPIKey edge cases ---

func TestValidateAPIKey_NilDB(t *testing.T) {
	auth := &Auth{DB: nil}
	_, ok := auth.validateAPIKey(context.Background(), "otj_a1b2c3d4e5f6g7h8")
	if ok {
		t.Fatal("expected false when DB is nil")
	}
}

func TestValidateAPIKey_MissingPrefix(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)
	_, ok := auth.validateAPIKey(context.Background(), "badprefix_a1b2c")
	if ok {
		t.Fatal("expected false for key without otj_ prefix")
	}
}

func TestValidateAPIKey_TooShort(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)
	_, ok := auth.validateAPIKey(context.Background(), "otj_short")
	if ok {
		t.Fatal("expected false for key shorter than 12 chars")
	}
}

func TestValidateAPIKey_MultipleCandidatesMatchCorrectHash(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	wrongHash, _ := bcrypt.GenerateFromPassword([]byte("otj_a1b2c3d4wrong-key"), bcrypt.MinCost)
	matchingHash, _ := bcrypt.GenerateFromPassword([]byte(key), bcrypt.MinCost)
	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_newer", "tenant-wrong", "tenant", nil, nil, string(wrongHash), nil, nil).
			AddRow("ak_matching", "tenant-42", "tenant", nil, nil, string(matchingHash), nil, nil))

	auth := NewAuth(db)
	row, ok := auth.validateAPIKey(context.Background(), key)
	if !ok || row.TenantID == nil || *row.TenantID != "tenant-42" {
		t.Fatalf("validateAPIKey() = %+v, %v", row, ok)
	}
}

func TestValidateAPIKey_BcryptMismatch(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	otherKey := "otj_0000000000000000"
	hash, _ := bcrypt.GenerateFromPassword([]byte(otherKey), bcrypt.MinCost)

	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_001", "tenant-42", "tenant", nil, nil, string(hash), nil, nil))

	auth := NewAuth(db)
	_, ok := auth.validateAPIKey(context.Background(), key)
	if ok {
		t.Fatal("expected false for bcrypt mismatch")
	}
}

func TestValidateAPIKey_Revoked(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	hash, _ := bcrypt.GenerateFromPassword([]byte(key), bcrypt.MinCost)
	revoked := "2026-01-01"

	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_001", "tenant-42", "tenant", nil, nil, string(hash), &revoked, nil))

	auth := NewAuth(db)
	_, ok := auth.validateAPIKey(context.Background(), key)
	if ok {
		t.Fatal("expected false for revoked key")
	}
}

func TestValidateAPIKey_Expired(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	key := "otj_a1b2c3d4e5f6g7h8"
	hash, _ := bcrypt.GenerateFromPassword([]byte(key), bcrypt.MinCost)
	expired := "2020-01-01"

	mock.ExpectQuery("SELECT id, tenant_id, kind, resource_group_id, boundary_policy_id, key_hash, revoked, expired").
		WithArgs("otj_a1b2c3d4").
		WillReturnRows(sqlmock.NewRows([]string{"id", "tenant_id", "kind", "resource_group_id", "boundary_policy_id", "key_hash", "revoked", "expired"}).
			AddRow("ak_001", "tenant-42", "tenant", nil, nil, string(hash), nil, &expired))

	auth := NewAuth(db)
	_, ok := auth.validateAPIKey(context.Background(), key)
	if ok {
		t.Fatal("expected false for expired key")
	}
}

func TestAuth_UnauthorizedResponseBody(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	auth := NewAuth(db)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/api/v1/jobs", nil)

	auth.Middleware()(c)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}

	var body apperror.ErrorResponse
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid JSON body: %v", err)
	}
	if body.Error.Code != apperror.CodeUnauthorized {
		t.Fatalf("expected code=%q, got %q", apperror.CodeUnauthorized, body.Error.Code)
	}
	if body.Error.Message == "" {
		t.Fatal("expected non-empty message")
	}
}
