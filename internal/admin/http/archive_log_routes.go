package http

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"orbitjob/internal/admin/http/apperror"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/logarchive"
)

type instanceArchivePath struct {
	RunID    int64  `uri:"run_id" binding:"required,min=1"`
	TenantID string `form:"tenant_id"`
}
type functionArchivePath struct {
	ID       int64  `uri:"id" binding:"required,min=1"`
	RunID    string `uri:"run_id" binding:"required,uuid"`
	TenantID string `form:"tenant_id"`
}
type cleanupReceipt struct {
	State string `json:"state"`
}

func archiveLogRoutes() []routeDefinition {
	var routes []routeDefinition
	for _, function := range []bool{false, true} {
		function := function
		prefix := "/instances/:run_id/logs/archive"
		kind := "instance"
		var params any = instanceArchivePath{}
		if function {
			prefix = "/functions/:id/runs/:run_id/logs/archive"
			kind = "function"
			params = functionArchivePath{}
		}
		for _, operation := range []string{"read", "download", "delete"} {
			operation := operation
			path := prefix
			method := http.MethodGet
			permission := kind + ":ReadLogs"
			if operation == "download" {
				path += "/download"
			}
			if operation == "delete" {
				method = http.MethodDelete
				permission = kind + ":DeleteLogs"
			}
			routes = append(routes, routeDefinition{method: method, path: path, permission: permission, resource: tenantScoped(kind), resourceForHandler: func(h *Handler) middleware.ResourceResolver { return h.archiveResource(function) }, enabled: func(h *Handler) bool { return h != nil && h.archiveDirectory != nil && h.archiveReader != nil }, register: func(r gin.IRouter, h *Handler) {
				if operation == "delete" {
					r.DELETE(path, h.requestArchiveCleanup)
				} else {
					r.GET(path, h.readArchive(operation == "download"))
				}
			}, spec: archiveOperation(operation, kind, params)})
		}
	}
	return routes
}

func archiveOperation(operation, kind string, pathParams any) operationDefinition {
	resource := "Job Run"
	if kind == "function" {
		resource = "Function invocation"
	}
	spec := operationDefinition{
		id:              operation + kind + "ExecutionArchive",
		tags:            []string{"Logs"},
		parameterModels: []any{pathParams},
		responses: []responseDefinition{
			{statusCode: http.StatusNotFound, description: "The archive or its parent resource could not be found", model: apperror.ErrorResponse{}},
		},
	}
	if operation == "delete" {
		spec.summary = "Request deletion of a " + resource + " log archive"
		spec.description = "Request cleanup of the entire archive for a completed execution, including every Attempt. Read filters and cursors cannot narrow the deletion. The API records the request and its audit event together. Cleanup runs asynchronously and preserves the execution summary."
		spec.responses = append(spec.responses,
			responseDefinition{statusCode: http.StatusAccepted, description: "Cleanup requested for the entire archive", model: cleanupReceipt{}, example: cleanupReceipt{State: "requested"}},
			responseDefinition{statusCode: http.StatusInternalServerError, description: "The cleanup request could not be recorded, including when completion has not been recorded or cleanup was already requested", model: apperror.ErrorResponse{}},
		)
		return spec
	}
	spec.parameterModels = append(spec.parameterModels, logarchive.Query{})
	if operation == "download" {
		spec.summary = "Download archived logs for a " + resource
		spec.description = "Download retained records as plain text. The export starts after the supplied cursor and applies any Attempt and text filters across pages. The limit controls the size of each page. If the first page cannot be read, the API returns 503. After the download starts, inspect the file for output gaps and the final export marker."
		spec.responses = append(spec.responses, responseDefinition{statusCode: http.StatusOK, description: "Plain-text export of retained records with collection status and gap markers", contentType: "text/plain", model: ""})
	} else {
		spec.summary = "Read archived logs for a " + resource
		spec.description = "Read one page of retained records with the collection state and any known gaps. can_delete is present and true only when the caller has the independent DeleteLogs permission on the resolved archive resource. Filter by Attempt or text. Pass the returned next cursor as after to continue reading. If the archive reader fails, the API returns 503."
		spec.responses = append(spec.responses, responseDefinition{statusCode: http.StatusOK, description: "Archive page with retained records, collection state, gaps, the next cursor and the caller's optional deletion capability", model: archivePageResponse{}})
	}
	return spec
}
