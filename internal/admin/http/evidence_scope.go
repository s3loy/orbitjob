package http

import (
	"context"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/oklog/ulid/v2"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/domain/validation"
)

type evidenceScopeReader interface {
	CheckGroup(context.Context, string, int64) (string, error)
	SLIGroup(context.Context, string, int64) (string, error)
	CheckRunGroup(context.Context, string, int64) (string, error)
	SLOGroup(context.Context, string, int64) (string, error)
	AlertGroup(context.Context, string, int64) (string, error)
}

func (h *Handler) SetEvidenceScopeReader(reader evidenceScopeReader) { h.evidenceScopes = reader }

type evidenceScopeContextKey struct{}

const readCheckResultAction = "checkrun:Get"

// Preserve the authorized resource or collection group in the following query.
// Direct handler tests and unqualified reads retain the credential's scope.
func evidenceQueryGroup(c *gin.Context) string {
	if arn, ok := resolvedEvidenceScope(c); ok && arn.Group != "*" {
		return arn.Group
	}
	return groupFrom(c)
}

func resolvedEvidenceScope(c *gin.Context) (policy.ARN, bool) {
	arn, ok := c.Request.Context().Value(evidenceScopeContextKey{}).(policy.ARN)
	return arn, ok
}

func evidenceResource(kind string) func(*Handler) middleware.ResourceResolver {
	return func(h *Handler) middleware.ResourceResolver {
		return func(c *gin.Context) (policy.ARN, error) { return h.resolveEvidenceResource(c, kind) }
	}
}

func (h *Handler) resolveEvidenceResource(c *gin.Context, kind string) (policy.ARN, error) {
	principal, ok := middleware.PrincipalFrom(c)
	if !ok {
		return policy.ARN{}, errNoPrincipal
	}
	tenant, err := requestTenant(c)
	if err != nil {
		return policy.ARN{}, err
	}
	id, err := numericPathID(c, "id")
	if err != nil {
		return policy.ARN{}, err
	}
	if h == nil || h.evidenceScopes == nil {
		return policy.ARN{}, middleware.ErrAuthorizationLookup
	}
	var group string
	switch kind {
	case "check":
		group, err = h.evidenceScopes.CheckGroup(c.Request.Context(), tenant, id)
	case "sli":
		group, err = h.evidenceScopes.SLIGroup(c.Request.Context(), tenant, id)
	case "checkrun":
		group, err = h.evidenceScopes.CheckRunGroup(c.Request.Context(), tenant, id)
	case "slo":
		group, err = h.evidenceScopes.SLOGroup(c.Request.Context(), tenant, id)
	case "sloalert":
		group, err = h.evidenceScopes.AlertGroup(c.Request.Context(), tenant, id)
	default:
		return policy.ARN{}, middleware.ErrAuthorizationLookup
	}
	if err != nil {
		return policy.ARN{}, err
	}
	arn, err := evidenceARN(tenant, principal.ResourceGroupID, kind, id, group)
	if err != nil {
		return policy.ARN{}, err
	}
	c.Request = c.Request.WithContext(context.WithValue(c.Request.Context(), evidenceScopeContextKey{}, arn))
	return arn, nil
}

func evidenceARN(tenant, credentialGroup, kind string, id int64, group string) (policy.ARN, error) {
	if credentialGroup != "" && credentialGroup != group {
		return policy.ARN{}, &resource.NotFoundError{Resource: kind, ID: id}
	}
	if group == "" {
		group = "*"
	}
	return policy.ARN{Tenant: tenant, Group: group, Type: kind, ID: strconv.FormatInt(id, 10)}, nil
}

// A collection has no single stored group or ID. Prove the caller covers the
// complete query domain, including Deny and boundaries, before any rows/counts
// are read. Budget exhaustion refuses the whole request rather than filtering
// only an already paginated result or exposing an unfiltered count.
func evidenceCollection(kind, action string) middleware.ResourceResolver {
	return func(c *gin.Context) (policy.ARN, error) {
		arn, err := tenantScoped(kind)(c)
		if err != nil {
			return policy.ARN{}, err
		}
		if err := requireCollectionScope(c, action, arn); err != nil {
			return policy.ARN{}, err
		}
		return arn, nil
	}
}

func checkCollectionResource(c *gin.Context) (policy.ARN, error) {
	arn, err := tenantScoped("check")(c)
	if err != nil {
		return arn, err
	}
	groups, supplied := c.GetQueryArray("resource_group_id")
	if !supplied {
		return arn, nil
	}
	if len(groups) != 1 {
		return arn, validation.New("resource_group_id", "select one resource group")
	}
	group := groups[0]
	if id, err := ulid.ParseStrict(group); err != nil || id.String() != group {
		return arn, validation.New("resource_group_id", "must be a valid resource group ID")
	}
	if arn.Group != "*" && arn.Group != group {
		return arn, middleware.ErrResourceUnavailable
	}
	arn.Group = group
	if err := requireCollectionScope(c, "check:List", arn); err != nil {
		return arn, err
	}
	c.Request = c.Request.WithContext(context.WithValue(c.Request.Context(), evidenceScopeContextKey{}, arn))
	return arn, nil
}

func requireCollectionScope(c *gin.Context, action string, arn policy.ARN) error {
	docs, ok := middleware.Documents(c)
	if !ok {
		return middleware.ErrAuthorizationLookup
	}
	requested := []policy.Document{{Statement: []policy.Statement{{
		Effect: policy.EffectAllow, Action: []string{action}, Resource: []string{arn.String()},
	}}}}
	if !policy.Permits(requested, docs) {
		return middleware.ErrResourceUnavailable
	}
	return nil
}
