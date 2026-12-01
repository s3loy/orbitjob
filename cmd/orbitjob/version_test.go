package main

import (
	"context"
	"testing"
)

func TestVersionReportsPackagedIdentity(t *testing.T) {
	version, revision, source := releaseVersion, releaseRevision, releaseSource
	t.Cleanup(func() { releaseVersion, releaseRevision, releaseSource = version, revision, source })
	releaseVersion, releaseRevision, releaseSource = "v0.3.0", "test-revision", "working-tree"
	output := captureStdout(t, func() {
		if code := run(context.Background(), []string{"version"}); code != 0 {
			t.Fatalf("version exit = %d, want 0", code)
		}
	})
	const want = "version=v0.3.0\nrevision=test-revision\nsource=working-tree\n"
	if output != want {
		t.Fatalf("version = %q, want %q", output, want)
	}
}
