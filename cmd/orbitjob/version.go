package main

import (
	"context"
	"fmt"
	"runtime/debug"
)

// Release packaging sets these from the same fields it writes to RELEASE.
var releaseVersion, releaseRevision, releaseSource string

func versionCommand(_ context.Context, args []string) error {
	const usageLine = "orbitjob version"
	flags := flagSet(usageLine)
	help, err := parseArgs(flags, args, usageLine)
	if err != nil || help {
		return err
	}
	if flags.NArg() != 0 {
		return usageFail(usageLine)
	}

	version, revision, source := releaseVersion, releaseRevision, releaseSource
	if version == "" {
		version, revision, source = "dev", "unknown", "unknown"
		if info, ok := debug.ReadBuildInfo(); ok {
			for _, setting := range info.Settings {
				switch setting.Key {
				case "vcs.revision":
					revision = setting.Value
				case "vcs.modified":
					source = "clean"
					if setting.Value == "true" {
						source = "working-tree"
					}
				}
			}
		}
	}
	_, err = fmt.Fprintf(stdoutWriter, "version=%s\nrevision=%s\nsource=%s\n", version, revision, source)
	return err
}
