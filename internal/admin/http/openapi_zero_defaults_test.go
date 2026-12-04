package http

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gin-gonic/gin/binding"

	checkdomain "orbitjob/internal/core/domain/check"
	slodomain "orbitjob/internal/core/domain/slo"
	"orbitjob/internal/domain/workflowschedule"
)

func TestOpenAPIWorkflowPreviewCountMatchesRuntime(t *testing.T) {
	gin.SetMode(gin.TestMode)
	schema := ServiceOpenAPIDocument().Components.Schemas["WorkflowSchedulePreviewRequest"].Properties["count"]
	for _, count := range []int{-1, 0, 1, 20, 21} {
		t.Run(fmt.Sprint(count), func(t *testing.T) {
			router := gin.New()
			router.Use(testPrincipalMiddleware("tenant-a", "key-1", ""))
			router.POST("/preview", NewHandler(nil, nil, nil).PreviewWorkflowSchedule)
			request := httptest.NewRequest("POST", "/preview", strings.NewReader(fmt.Sprintf(`{"schedule":"* * * * *","count":%d}`, count)))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			router.ServeHTTP(response, request)
			valid := count >= 0 && count <= 20
			if (response.Code == 200) != valid || (!valid && response.Code != 400) {
				t.Fatalf("count=%d: status=%d body=%s", count, response.Code, response.Body.String())
			}
			if numericSchemaAllows(schema, float64(count)) != valid {
				t.Fatalf("OpenAPI disagrees with HTTP count boundary: %+v", schema)
			}
			if valid {
				var result WorkflowSchedulePreviewResult
				if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
					t.Fatal(err)
				}
				want := count
				if want == 0 {
					want = workflowschedule.DefaultPreviewCount
				}
				if len(result.Upcoming) != want {
					t.Fatalf("count=%d returned %d instants, want %d", count, len(result.Upcoming), want)
				}
			}
		})
	}
}

func TestOpenAPICheckNumericBoundsMatchRuntime(t *testing.T) {
	properties := ServiceOpenAPIDocument().Components.Schemas["CreateCheckRequest"].Properties
	for _, tc := range []struct {
		field string
		value int
		valid bool
	}{
		{"timeout_sec", -1, false},
		{"timeout_sec", 0, true},
		{"timeout_sec", 1, true},
		{"timeout_sec", 30, true},
		{"retry_limit", -1, false},
		{"retry_limit", 0, true},
		{"retry_limit", 10, true},
		{"retry_limit", 11, false},
	} {
		t.Run(fmt.Sprintf("%s=%d", tc.field, tc.value), func(t *testing.T) {
			var request CreateCheckRequest
			payload := fmt.Sprintf(`{"name":"Probe","check_type":"http_health","check_config":{"url":"https://example.com/health"},"schedule_type":"interval","interval_sec":60,"%s":%d}`, tc.field, tc.value)
			if err := json.Unmarshal([]byte(payload), &request); err != nil {
				t.Fatal(err)
			}
			in := request.ToCreateInput()
			_, domainErr := checkdomain.NormalizeCreate(time.Unix(0, 0).UTC(), checkdomain.CreateInput{
				Name: in.Name, TenantID: "01J00000000000000000000000", CheckType: in.CheckType,
				CheckConfig: in.CheckConfig, ScheduleType: in.ScheduleType, IntervalSec: in.IntervalSec,
				TimeoutSec: in.TimeoutSec, RetryLimit: in.RetryLimit,
			})
			runtimeValid := binding.Validator.ValidateStruct(&request) == nil && domainErr == nil
			if runtimeValid != tc.valid {
				t.Fatalf("runtime acceptance=%v, want %v (domain error: %v)", runtimeValid, tc.valid, domainErr)
			}
			if got := numericSchemaAllows(properties[tc.field], float64(tc.value)); got != runtimeValid {
				t.Errorf("OpenAPI acceptance=%v disagrees with runtime=%v", got, runtimeValid)
			}
		})
	}
}

func TestOpenAPISLOBurnBoundsMatchBinding(t *testing.T) {
	properties := ServiceOpenAPIDocument().Components.Schemas["CreateSLORequest"].Properties
	if step := properties["target"].MultipleOf; step == nil || *step != 0.0001 {
		t.Fatalf("target step=%v, want 0.0001", step)
	}
	for _, field := range []string{"alert_fast_burn_rate", "alert_slow_burn_rate"} {
		if step := properties[field].MultipleOf; step == nil || *step != 0.01 {
			t.Fatalf("%s step=%v, want 0.01", field, step)
		}
		for _, alternative := range properties[field].AnyOf {
			if alternative.Type != "number" {
				t.Fatalf("%s alternative loses its numeric type for generated clients: %+v", field, alternative)
			}
		}
		for _, value := range []float64{-1, -0.01, 0, 0.01, 0.099, 0.1, 0.2, 14.4, 9999.99, 10000} {
			t.Run(fmt.Sprintf("%s=%g", field, value), func(t *testing.T) {
				var request CreateSLORequest
				payload := fmt.Sprintf(`{"name":"Availability","sli_id":1,"target":0.99,"window_duration":"24h","%s":%g}`, field, value)
				if err := json.Unmarshal([]byte(payload), &request); err != nil {
					t.Fatal(err)
				}
				bindingValid := binding.Validator.ValidateStruct(&request) == nil
				want := value == 0 || (value >= 0.1 && value <= 9999.99)
				if bindingValid != want {
					t.Fatalf("binding acceptance=%v, want %v", bindingValid, want)
				}
				if got := numericSchemaAllows(properties[field], value); got != bindingValid {
					t.Errorf("OpenAPI acceptance=%v disagrees with binding=%v", got, bindingValid)
				}
			})
		}
	}
	request := CreateSLORequest{Name: "Availability", SLIID: 1, Target: 0.99, WindowDuration: "24h"}
	in, err := request.ToCreateInput()
	if err != nil {
		t.Fatal(err)
	}
	spec, err := slodomain.NormalizeCreate(slodomain.CreateInput{
		Name: in.Name, SLIID: in.SLIID, Target: in.Target, WindowDuration: in.WindowDuration,
		AlertFastBurnRate: in.AlertFastBurnRate, AlertSlowBurnRate: in.AlertSlowBurnRate,
	})
	if err != nil {
		t.Fatal(err)
	}
	if spec.AlertFastBurnRate != slodomain.DefaultFastBurnRate || spec.AlertSlowBurnRate != slodomain.DefaultSlowBurnRate {
		t.Fatalf("zero burn rates did not select the documented defaults: %+v", spec)
	}
	encoded, err := json.Marshal(properties["alert_fast_burn_rate"])
	if err != nil {
		t.Fatal(err)
	}
	var wire struct {
		AnyOf []json.RawMessage `json:"anyOf"`
	}
	if err := json.Unmarshal(encoded, &wire); err != nil || len(wire.AnyOf) != 2 {
		t.Fatalf("OpenAPI JSON lost the zero/default alternatives: %s (error: %v)", encoded, err)
	}
}

// numericSchemaAllows evaluates the numeric constraints used by these contracts.
// The independent binding/domain checks above establish the runtime boundary.
func numericSchemaAllows(schema Schema, value float64) bool {
	if schema.Minimum != nil && value < *schema.Minimum || schema.Maximum != nil && value > *schema.Maximum {
		return false
	}
	if len(schema.AnyOf) == 0 {
		return true
	}
	for _, alternative := range schema.AnyOf {
		if numericSchemaAllows(alternative, value) {
			return true
		}
	}
	return false
}
