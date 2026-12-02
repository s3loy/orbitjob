package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/gin-gonic/gin"
	"orbitjob/internal/admin/app/account"
	"orbitjob/internal/admin/http/apperror"
)

func TestOpenAPIIncludesEmittedAccountErrorCodes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	codes := ServiceOpenAPIDocument().Components.Schemas["APIError"].Properties["code"].Enum
	for _, tc := range []struct {
		err    error
		status int
		code   string
	}{
		{account.ErrRecentAuth, http.StatusForbidden, "recent_auth_required"},
		{account.ErrPasswordLinkUnavailable, http.StatusBadRequest, "password_link_unavailable"},
		{account.ErrMemberAccessChanged, http.StatusConflict, "member_access_changed"},
		{account.ErrLastWorkspaceAdmin, http.StatusConflict, "last_workspace_admin"},
	} {
		t.Run(tc.code, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			context, _ := gin.CreateTestContext(recorder)
			accountError(context, fmt.Errorf("account operation: %w", tc.err))
			var response apperror.ErrorResponse
			if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
				t.Fatal(err)
			}
			if recorder.Code != tc.status || string(response.Error.Code) != tc.code {
				t.Fatalf("account error = HTTP %d, %+v", recorder.Code, response)
			}
			if !slices.Contains(codes, string(response.Error.Code)) {
				t.Fatalf("OpenAPI excludes emitted account error code %q: %v", response.Error.Code, codes)
			}
		})
	}
}
