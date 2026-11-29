package operator

import (
	"context"
	"errors"
	"fmt"

	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"

	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/domain/workflow"
)

var errWorkflowResourceLost = errors.New("original WorkflowRun resource is unavailable")

// ObserveWorkflowResource verifies the original, still-live execution instance
// before the walker starts steps, and reads cancellation directly from it.
// The ledger owns phase; the live resource owns the user's cancellation intent.
func (r Runtime) ObserveWorkflowResource(ctx context.Context, tenant string, row workflow.Run) (bool, error) {
	if r.Dynamic == nil || r.Revisions == nil {
		return false, fmt.Errorf("workflow resource observer is not configured")
	}
	if row.ResourceUID == "" {
		return false, fmt.Errorf("workflow resource publication is not bound yet")
	}
	rev, err := r.Revisions.RevisionByID(ctx, tenant, row.RevisionID)
	if err != nil {
		return false, err
	}
	if rev.Identity.SourceMode != workflow.SourceModeWorkflow || rev.Identity.SourceUID != row.SourceUID {
		return false, fmt.Errorf("workflow resource pinned revision identity mismatch")
	}
	client := r.Dynamic.Resource(workflowRunGVR).Namespace(rev.Identity.Namespace)
	for _, name := range v1alpha1.RunNameCandidates(rev.Identity.Name, row.OccurrenceKey) {
		obj, err := client.Get(ctx, name, metav1.GetOptions{})
		if apierrors.IsNotFound(err) {
			continue
		}
		if err != nil {
			return false, fmt.Errorf("observe original WorkflowRun: %w", err)
		}
		if string(obj.GetUID()) != row.ResourceUID {
			continue
		}
		if obj.GetDeletionTimestamp() != nil {
			return false, errWorkflowResourceLost
		}
		spec, err := workflowRunSpecFromUnstructured(*obj)
		if err != nil {
			return false, err
		}
		if spec.WorkflowRef.UID != row.SourceUID || spec.WorkflowRef.Name != rev.Identity.Name || spec.DefinitionRevision != row.RevisionID || spec.OccurrenceKey != row.OccurrenceKey || string(spec.Trigger) != string(row.Trigger) || spec.Actor != row.Actor {
			return false, fmt.Errorf("workflow resource spec differs from its recorded execution")
		}
		return spec.CancelRequested, nil
	}
	return false, errWorkflowResourceLost
}
