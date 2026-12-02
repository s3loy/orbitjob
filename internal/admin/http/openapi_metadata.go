package http

import (
	"strconv"
	"strings"

	"orbitjob/internal/admin/app/job/command"
	"orbitjob/internal/admin/http/apperror"
	"orbitjob/internal/admin/http/middleware"
)

type deletedResponse struct {
	Deleted bool `json:"deleted"`
}

// Shared metadata describes the middleware mounted in main, Handler.Register
// and requestTenant. It never changes registration or authorization behavior.
func applyAdminOperationMetadata(route routeDefinition, op *Operation, registry *schemaRegistry) {
	if !middleware.SafeMethod(route.method) {
		op.Parameters = append(op.Parameters, Parameter{Name: "X-CSRF-Token", In: "header", Schema: Schema{Type: "string", Description: "For a write authenticated by a session cookie, send the CSRF token from GET /api/v1/auth/session. Keep it with that session. Bearer API key requests do not need this header."}}, Parameter{Name: "Origin", In: "header", Schema: Schema{Type: "string", Description: "Exact configured public origin. Required for browser credential/capability submissions and cookie-authenticated unsafe requests; browser clients set this header automatically."}})
	}
	errorSchema := registry.schemaForModel(apperror.ErrorResponse{}, schemaModeResponse)
	failures := map[int]string{
		400: "Malformed request or invalid input; inspect error.code, error.message and optional error.field",
		401: "Missing, invalid, expired or revoked API key or human session",
		413: "Request body exceeds the shared 1 MiB limit",
		500: "Internal error, including unavailable authorization context or permission loading",
	}
	if route.permission != "" || route.path == "/identity" {
		failures[403] = "Authenticated credential lacks the exact target grant, violates its boundary, or cannot select this tenant or resource group"
	}
	for status, description := range failures {
		key := strconv.Itoa(status)
		if _, exists := op.Responses[key]; exists {
			continue
		}
		response := Response{Description: description, Content: map[string]MediaType{"application/json": {Schema: errorSchema}}}
		applyStandardResponseHeaders(&response)
		op.Responses[key] = response
	}
	if op.OperationID == "listSLOBudgets" {
		op.Parameters = append(op.Parameters, parametersFromModel(sloIDURI{})...)
	}
	switch op.OperationID {
	case "deleteCheck", "deleteSLI", "deleteSLO":
		response := op.Responses["200"]
		response.Content = map[string]MediaType{"application/json": {Schema: registry.schemaForModel(deletedResponse{}, schemaModeResponse)}}
		op.Responses["200"] = response
		if op.OperationID == "deleteSLI" {
			op.Description += " The current SLI store returns 404 for either an absent row or a stale version; reload before deciding whether a new delete is appropriate."
		} else {
			conflict := Response{Description: "Version conflict; reload the resource before submitting a new delete intent", Content: map[string]MediaType{"application/json": {Schema: errorSchema}}}
			applyStandardResponseHeaders(&conflict)
			op.Responses["409"] = conflict
		}
	}

	if operationSelectsTenant(route) && !operationHasQuery(op, "tenant_id") {
		op.Parameters = append(op.Parameters, Parameter{Name: "tenant_id", In: "query", Schema: Schema{Type: "string"}})
	}
	for i := range op.Parameters {
		parameter := &op.Parameters[i]
		if op.OperationID == "triggerJob" && parameter.Name == idempotencyKeyHeader {
			parameter.Schema.Description = "Generate one key per intended execution. On retry, keep the same key, active revision, tenant and authenticated principal. The service trims the value and accepts up to 128 bytes after trimming. Omitting it gives each request a fresh occurrence identity. Reconciliation depends on retained identities."
		}
		if parameter.In != "query" {
			continue
		}
		switch parameter.Name {
		case "tenant_id":
			parameter.Schema.Description = "Explicit target tenant for human members and platform credentials; required for tenant-scoped operations with a platform key. Tenant credentials may omit it or repeat their own tenant; selecting another tenant is forbidden. Explicit /tenants/{id}/... management routes use the path target instead. Conflicting body/query selectors are refused."
		case "action":
			parameter.Schema.Description = "Repeat action once per exact capability probe, paired by position with resource; at most 64 pairs. Known concrete actions only, without action wildcards."
		case "resource":
			parameter.Schema.Description = "Repeat resource once per action, in the same order, using an orbitjob:<tenant>:<group>:<type>/<id> ARN. Ordinary targets must match the selected tenant; supported explicit management collection probes may target their own collection."
		case "tail_lines":
			parameter.Schema.Description = "Number of lines to request from the end of the task container log (1 to 500). Omit this parameter or pass zero to use 200."
			zero := 0.0
			parameter.Schema.Minimum = &zero
		case "limit_bytes":
			parameter.Schema.Description = "Maximum size of the UTF-8 snapshot in bytes (1 to 65536). Omit this parameter or pass zero to use 32768. Check truncated to see whether output was cut short."
			zero := 0.0
			parameter.Schema.Minimum = &zero
		case "wait_seconds":
			parameter.Schema.Description = "Omit this parameter or pass zero to return immediately. A value from 1 to 60 waits up to that many seconds for a terminal JobRun phase. The workload can continue after the wait expires."
		case "expected_version":
			parameter.Schema.Description = "Reviewed Function version; must match both saved definition and active executable revision. A mismatch returns 409 without publishing an older revision."
		}
	}
	if op.Description == "" {
		switch op.OperationID {
		case "getIdentity":
			op.Description = "Authenticate the caller and return credential labels, configured namespace mapping and exact requested policy decisions. Requires no resource grant just to identify the caller. Platform credentials may omit tenant_id for identity only; tenant-specific metadata and ordinary capability targets require an explicit target. Pair repeated action and resource parameters in order, at most 64 pairs. Allowed capability probes do not bypass independent resource-group or runtime checks. Namespace mappings describe configuration, not cluster readiness."
		case "listTenantPolicies":
			op.Description = "List the explicit path tenant's policies and platform presets after policy:List is authorized on that target collection. Ordinary workload queries retain their original tenant scope."
		case "listTenantResourceGroups":
			op.Description = "List resource groups for the explicit path tenant after group:List is authorized on that target collection. Selecting a management target does not switch ordinary workload query scope."
		}
	}

	if op.RequestBody != nil {
		media := op.RequestBody.Content["application/json"]
		media.Example = operationRequestExample(op.OperationID)
		op.RequestBody.Content["application/json"] = media
	}
}

func jobTriggerReceiptExample() command.TriggerResult {
	const occurrence = "fbefe28332774a158c30630eb1249157168bff50a1a705b9b3728b3cd25986ee"
	return command.TriggerResult{
		Namespace:     "workloads",
		Name:          "invoice-check-" + occurrence,
		OccurrenceKey: occurrence,
		Trigger:       "Manual",
		Created:       true,
	}
}

func operationHasQuery(op *Operation, name string) bool {
	for _, parameter := range op.Parameters {
		if parameter.In == "query" && parameter.Name == name {
			return true
		}
	}
	return false
}

func operationSelectsTenant(route routeDefinition) bool {
	// Explicit management routes resolve their path/owner target, and workspace
	// discovery filters caller-visible labels without a business tenant selector.
	if strings.HasPrefix(route.path, "/auth/") || route.path == "/workspaces" || strings.HasPrefix(route.path, "/api_keys/") {
		return false
	}
	return !strings.HasPrefix(route.path, "/tenants/:id/")
}

// Examples demonstrate technical behavior without selecting existing endpoint,
// resource or version inputs on behalf of the reader.
func operationRequestExample(id string) any {
	switch id {
	case "createPolicy", "createTenantPolicy":
		return map[string]any{"name": "Read job definitions", "document": map[string]any{"statement": []any{map[string]any{"effect": "Allow", "action": []string{"job:List", "job:Get"}, "resource": []string{"orbitjob:self:*:job/*"}}}}}
	case "previewWorkflowSchedule":
		return map[string]any{"schedule": "0 9 * * 1-5", "time_zone": "UTC", "count": 5}
	case "createFunction":
		return map[string]any{"name": "disk-usage-snapshot", "image": "busybox:1.37.0", "command": []string{"df"}, "args": []string{"-P", "/"}}
	case "applyjobDefinition":
		return map[string]any{"request_id": "11111111-1111-4111-8111-111111111111", "dry_run": true, "spec_json": `{"executionPolicyVersion":1,"jobTemplate":{"image":"busybox:1.37.0","command":["df"],"args":["-P","/"]}}`}
	}
	return nil
}
