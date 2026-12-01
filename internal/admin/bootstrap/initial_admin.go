package bootstrap

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"orbitjob/internal/admin/app/account"

	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

const (
	initialAdminUsername = "admin"
	initialAdminSecret   = "orbitjob-initial-admin"
	initialAdminJobKey   = "bootstrap-job"
	initialPasswordBytes = 32
)

// EnsureInitialAdmin creates the first Console account on a fresh Helm install.
// The identity lock covers both the claimed-state check and the account creation.
func EnsureInitialAdmin(ctx context.Context, repo account.Repository, writer *K8sSecretWriter, jobUID string) (bool, error) {
	if jobUID == "" {
		return false, errors.New("initial admin bootstrap requires the Job UID")
	}
	created := false
	err := repo.Transaction(ctx, func(scoped account.Repository) error {
		service := account.NewService(scoped)
		initialized, err := service.Initialized(ctx)
		if err != nil || initialized {
			return err
		}
		password, err := initialAdminPassword(ctx, writer, jobUID)
		if err != nil {
			return err
		}
		claim, err := service.IssueInstallationCapability(ctx, "setup", initialAdminUsername, time.Minute)
		if err != nil {
			return err
		}
		if _, err := service.Setup(ctx, claim.Token, initialAdminUsername, password, ""); err != nil {
			return err
		}
		created = true
		return nil
	})
	return created && err == nil, err
}

func initialAdminPassword(ctx context.Context, writer *K8sSecretWriter, jobUID string) (string, error) {
	secrets := writer.Client.CoreV1().Secrets(writer.Namespace)
	existing, err := secrets.Get(ctx, initialAdminSecret, metav1.GetOptions{})
	if err == nil {
		// A retry of this Job can finish delivery with the original password.
		// A fresh installation must never adopt a credential from another Job.
		if string(existing.Data[initialAdminJobKey]) != jobUID {
			return "", fmt.Errorf("initial admin Secret %s belongs to another bootstrap Job", initialAdminSecret)
		}
		password := string(existing.Data["password"])
		raw, decodeErr := base64.RawURLEncoding.DecodeString(password)
		if decodeErr != nil || len(raw) != initialPasswordBytes || string(existing.Data["username"]) != initialAdminUsername {
			return "", errors.New("initial admin Secret has invalid credential data")
		}
		return password, nil
	}
	if !apierrors.IsNotFound(err) {
		return "", fmt.Errorf("read initial admin Secret %s: %w", initialAdminSecret, err)
	}
	var raw [initialPasswordBytes]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", fmt.Errorf("generate initial admin password: %w", err)
	}
	password := base64.RawURLEncoding.EncodeToString(raw[:])
	if err := writer.Write(ctx, initialAdminSecret, map[string]string{
		"username":         initialAdminUsername,
		"password":         password,
		initialAdminJobKey: jobUID,
	}); err != nil {
		return "", fmt.Errorf("write initial admin credential: %w", err)
	}
	return password, nil
}
