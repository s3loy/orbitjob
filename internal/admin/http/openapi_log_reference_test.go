package http

import (
	"strings"
	"testing"
)

func TestOpenAPILogReferenceIdentitiesAndDefaultLimits(t *testing.T) {
	doc := ServiceOpenAPIDocument()
	for _, tc := range []struct {
		path, idType, idFormat, identity string
	}{
		{"/api/v1/instances/{run_id}/attempts/{attempt}/logs", "integer", "int64", "Run ledger ID returned by listInstances"},
		{"/api/v1/functions/{id}/runs/{run_id}/attempts/{attempt}/logs", "string", "uuid", "Function run_id is its history UUID"},
	} {
		t.Run(tc.path, func(t *testing.T) {
			op := doc.Paths[tc.path].Get
			if op == nil || !strings.Contains(op.Description, tc.identity) {
				t.Fatalf("log reference does not identify its own run ID: %+v", op)
			}
			id := parameterSchema(op.Parameters, "run_id", "path")
			if id.Type != tc.idType || id.Format != tc.idFormat {
				t.Fatalf("run_id schema = %+v", id)
			}
			for name, max := range map[string]float64{"tail_lines": 500, "limit_bytes": 65536} {
				limit := parameterSchema(op.Parameters, name, "query")
				if limit.Minimum == nil || *limit.Minimum != 0 || limit.Maximum == nil || *limit.Maximum != max {
					t.Errorf("%s must permit zero for defaults and retain its upper bound: %+v", name, limit)
				}
				if !strings.Contains(limit.Description, "pass zero") {
					t.Errorf("%s does not explain its zero-value default", name)
				}
			}
		})
	}
}
