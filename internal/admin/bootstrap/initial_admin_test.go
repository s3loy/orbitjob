package bootstrap

import (
	"context"
	"encoding/base64"
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes/fake"
)

func TestInitialAdminPasswordKeepsCredentialWithinBootstrapJob(t *testing.T) {
	ctx := context.Background()
	namespace := "orbitjob-system"
	jobUID := "55eae6e3-38bf-42aa-bc6b-dbf00d443c03"
	client := fake.NewSimpleClientset()
	writer := &K8sSecretWriter{Client: client, Namespace: namespace}
	secrets := client.CoreV1().Secrets(namespace)

	password, err := initialAdminPassword(ctx, writer, jobUID)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := base64.RawURLEncoding.DecodeString(password)
	if err != nil || len(raw) != initialPasswordBytes {
		t.Fatal("expected a generated password with 32 random bytes")
	}
	pending, err := secrets.Get(ctx, initialAdminSecret, metav1.GetOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if pending.StringData["username"] != initialAdminUsername || pending.StringData[initialAdminJobKey] != jobUID {
		t.Fatal("credential was not bound to the account and generating Job")
	}
	// The API server persists stringData as data. The fake client does not.
	pending.Data = map[string][]byte{}
	for key, value := range pending.StringData {
		pending.Data[key] = []byte(value)
	}
	pending.StringData = nil
	if _, err := secrets.Update(ctx, pending, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}

	beforeRetry := len(client.Actions())
	retry, err := initialAdminPassword(ctx, writer, jobUID)
	if err != nil || retry != password {
		t.Fatal("retry of the same Job did not reuse its original password")
	}
	if _, err := initialAdminPassword(ctx, writer, "f2b3384e-f4b7-465b-909f-b18bab87facd"); err == nil {
		t.Fatal("another Job must reject the existing credential")
	}
	for _, action := range client.Actions()[beforeRetry:] {
		if action.GetVerb() != "get" {
			t.Fatal("reading and refusing pending credentials must not trigger a Secret write")
		}
	}
}

func TestInitialAdminPasswordRejectsIncompleteCredentials(t *testing.T) {
	namespace := "orbitjob-system"
	jobUID := "55eae6e3-38bf-42aa-bc6b-dbf00d443c03"
	writer := &K8sSecretWriter{
		Namespace: namespace,
		Client: fake.NewSimpleClientset(&corev1.Secret{
			ObjectMeta: metav1.ObjectMeta{Name: initialAdminSecret, Namespace: namespace},
			Data:       map[string][]byte{initialAdminJobKey: []byte(jobUID)},
		}),
	}
	if _, err := initialAdminPassword(context.Background(), writer, jobUID); err == nil {
		t.Fatal("an incomplete credential must not be applied")
	}
}
