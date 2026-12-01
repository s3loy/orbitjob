package http

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	jobquery "orbitjob/internal/admin/app/job/query"
)

type savedScheduleFixture string

func (f savedScheduleFixture) Get(_ context.Context, in jobquery.GetInput) (jobquery.GetItem, error) {
	return jobquery.GetItem{ID: in.ID, TenantID: in.TenantID, Schedule: string(f)}, nil
}

func TestGetJobCalendarPreviewUsesSavedSchedule(t *testing.T) {
	for _, tc := range []struct {
		name, schedule, query string
		want                  bool
	}{
		{name: "normal detail read", schedule: "0 0 * * *"},
		{name: "calendar opt-in", schedule: "CRON_TZ=Etc/UTC 23 8 * * *", query: "?schedule_preview=true", want: true},
		{name: "manual job", query: "?schedule_preview=true"},
		{name: "relative duration descriptor", schedule: "@every 15m", query: "?schedule_preview=true"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, savedScheduleFixture(tc.schedule), nil)
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", ""))
			r.GET("/jobs/:id", h.GetJob)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest("GET", "/jobs/5"+tc.query, nil))
			var item jobquery.GetItem
			if err := json.Unmarshal(w.Body.Bytes(), &item); w.Code != 200 || err != nil || item.ID != 5 {
				t.Fatalf("saved detail: status=%d id=%d error=%v", w.Code, item.ID, err)
			}
			preview := item.SchedulePreview
			if (preview != nil) != tc.want {
				t.Fatalf("unexpected preview: %+v", preview)
			}
			if preview == nil {
				return
			}
			if preview.TimeZone != "Etc/UTC" || len(preview.Upcoming) != 3 || w.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("unexpected saved calendar: %+v", preview)
			}
			after := preview.CalculatedAt
			for _, instant := range preview.Upcoming {
				if instant.Location() != time.UTC || instant.Hour() != 8 || instant.Minute() != 23 || !instant.After(after) {
					t.Fatalf("bad UTC calendar instant: %v after %v", instant, after)
				}
				after = instant
			}
		})
	}
}
