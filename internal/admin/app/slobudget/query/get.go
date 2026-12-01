package query

import (
	"context"
	"errors"
	"time"

	"orbitjob/internal/core/domain/slo"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/domain/validation"
)

// budgetReader retrieves current budgets.
type budgetReader interface {
	GetCurrent(ctx context.Context, tenantID, resourceGroupID string, sloID int64) (slo.Budget, error)
}

// GetBudgetUseCase handles budget retrieval.
type GetBudgetUseCase struct {
	repo budgetReader
}

// NewGetBudgetUseCase creates a new use case.
func NewGetBudgetUseCase(repo budgetReader) *GetBudgetUseCase {
	return &GetBudgetUseCase{repo: repo}
}

// GetInput contains the parameters for retrieval.
type GetInput struct {
	SLOID int64
}

// GetItem is the read model for a budget.
type GetItem struct {
	WindowStart      string  `json:"window_start"`
	WindowEnd        string  `json:"window_end"`
	BudgetTotal      float64 `json:"budget_total"`
	BudgetConsumed   float64 `json:"budget_consumed"`
	BudgetRemaining  float64 `json:"budget_remaining"`
	BurnRate         float64 `json:"burn_rate"`
	Status           string  `json:"status"`
	Version          int     `json:"version"`
	EvaluatedAt      string  `json:"evaluated_at,omitempty"`
	EvaluationReason string  `json:"evaluation_reason,omitempty"`
}

func evaluationTime(at time.Time) string {
	if at.IsZero() {
		return ""
	}
	return at.UTC().Format(time.RFC3339Nano)
}

// Get retrieves the current budget for an SLO.
func (uc *GetBudgetUseCase) Get(ctx context.Context, tenantID, resourceGroupID string, sloID int64) (GetItem, error) {
	if sloID <= 0 {
		return GetItem{}, validation.New("slo_id", "slo_id must be positive")
	}

	budget, err := uc.repo.GetCurrent(ctx, tenantID, resourceGroupID, sloID)
	if err != nil {
		// Newly created SLOs may have no budget rows yet (evaluation cycle not run).
		// Return an empty budget instead of 404 — "no consumption yet" is a valid state.
		var notFound *resource.NotFoundError
		if errors.As(err, &notFound) && notFound.Resource == "budget" {
			return GetItem{
				BudgetTotal:     0,
				BudgetConsumed:  0,
				BudgetRemaining: 0,
				Status:          "no_data",
			}, nil
		}
		return GetItem{}, err
	}

	return GetItem{
		WindowStart:      budget.WindowStart.Format("2006-01-02T15:04:05Z"),
		WindowEnd:        budget.WindowEnd.Format("2006-01-02T15:04:05Z"),
		BudgetTotal:      budget.BudgetTotal,
		BudgetConsumed:   budget.BudgetConsumed,
		BudgetRemaining:  budget.BudgetRemaining,
		BurnRate:         budget.BurnRate,
		Status:           budget.Status,
		Version:          budget.Version,
		EvaluatedAt:      evaluationTime(budget.EvaluatedAt),
		EvaluationReason: budget.EvaluationReason,
	}, nil
}
