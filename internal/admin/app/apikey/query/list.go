package query

import (
	"context"
	"time"

	"orbitjob/internal/core/domain/apikey"
)

// ListInput is the control-plane query model for listing API keys.
type ListInput struct {
	TenantID              string
	ViewerResourceGroupID string
}

// APIKeyListItem is the control-plane read model used by GET /api/v1/tenants/:id/api_keys.
type APIKeyListItem struct {
	ID        string        `json:"id"`
	Name      string        `json:"name"`
	KeyPrefix string        `json:"key_prefix"`
	CreatedAt time.Time     `json:"created_at"`
	RevokedAt *time.Time    `json:"revoked_at,omitempty"`
	Access    *APIKeyAccess `json:"access,omitempty"`
}

// APIKeyAccess identifies saved bindings. Reading policy documents and group
// names requires the existing authorization for those resources.
type APIKeyAccess struct {
	PolicyIDs        []string `json:"policy_ids"`
	BoundaryPolicyID string   `json:"boundary_policy_id,omitempty"`
	ResourceGroupID  string   `json:"resource_group_id,omitempty"`
}

type apiKeyListReader interface {
	ListByTenant(ctx context.Context, tenantID string) ([]apikey.APIKey, error)
}

// Lister lists API keys.
type Lister struct {
	repo apiKeyListReader
}

// NewLister builds a Lister backed by repo.
func NewLister(repo apiKeyListReader) *Lister {
	return &Lister{repo: repo}
}

// List returns API keys for a tenant.
func (uc *Lister) List(ctx context.Context, in ListInput) ([]APIKeyListItem, error) {
	items, err := uc.repo.ListByTenant(ctx, in.TenantID)
	if err != nil {
		return nil, err
	}

	out := make([]APIKeyListItem, len(items))
	for i, item := range items {
		out[i] = APIKeyListItem{
			ID:        item.ID,
			Name:      item.Name,
			KeyPrefix: item.KeyPrefix,
			CreatedAt: item.CreatedAt,
			RevokedAt: item.RevokedAt,
		}
		// Keep the existing inventory visible to authorized readers. A
		// group-bound credential can inspect bindings only in its group.
		if in.ViewerResourceGroupID == "" || in.ViewerResourceGroupID == item.ResourceGroupID {
			out[i].Access = &APIKeyAccess{
				PolicyIDs:        append([]string{}, item.PolicyIDs...),
				BoundaryPolicyID: item.BoundaryPolicyID,
				ResourceGroupID:  item.ResourceGroupID,
			}
		}
	}
	return out, nil
}
