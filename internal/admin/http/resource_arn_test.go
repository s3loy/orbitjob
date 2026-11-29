package http

import (
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/gin-gonic/gin"

	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/platform/scan"
)

func TestNumericRouteARNUsesTheBoundID(t *testing.T) {
	for _, tc := range []struct {
		kind, parameter string
	}{
		{"job", "id"},
		{"instance", "run_id"},
		{"workflow", "id"},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest("GET", "/", nil)
			tenant := scan.GenerateID()
			middleware.SetPrincipal(c, middleware.Principal{Kind: middleware.KindTenant, TenantID: tenant})
			c.Params = gin.Params{{Key: tc.parameter, Value: "007"}}
			arn, err := tenantScopedNumeric(tc.kind, tc.parameter)(c)
			if err != nil || arn.ID != strconv.FormatInt(7, 10) || arn.Type != tc.kind || arn.Tenant != tenant {
				t.Fatalf("route resolved to %v, err=%v", arn, err)
			}
			c.Params[0].Value = "0"
			if _, err := tenantScopedNumeric(tc.kind, tc.parameter)(c); err == nil {
				t.Fatal("accepted an invalid numeric identity")
			}
		})
	}
}
