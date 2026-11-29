package main

import (
	"context"
	"flag"
	"fmt"
	"os"

	"orbitjob/internal/platform/dbconfig"
)

func main() {
	if err := run(context.Background(), os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	if len(args) > 0 {
		switch args[0] {
		case "check-migrations":
			return runCheckMigrations(args[1:], os.Stdout)
		case "check-role-credential":
			return runCheckRoleCredential(ctx, args[1:], os.Stdout)
		}
	}
	opts, err := parseOptions(args)
	if err != nil {
		return err
	}
	return runSetup(ctx, opts, defaultSetupDeps())
}

const (
	defaultStatePath       = ".runtime/database.json"
	defaultRuntimeEnvPath  = ".runtime/database.env"
	defaultBundledEndpoint = "postgres://pg:5432/orbitjob?sslmode=disable"
	defaultBundledOwner    = "orbitjob"
)

func parseOptions(args []string) (setupOptions, error) {
	if len(args) == 0 || args[0] != "setup" {
		return setupOptions{}, fmt.Errorf("usage: configure <setup|check-migrations|check-role-credential> [options]")
	}
	set := flag.NewFlagSet("configure setup", flag.ContinueOnError)
	mode := set.String("mode", string(dbconfig.ModeBundled), "database mode: bundled or external")
	dsnFile := set.String("database-dsn-file", "", "file containing the external bootstrap DSN")
	state := set.String("state", defaultStatePath, "installation database state path")
	runtimeEnv := set.String("runtime-env", defaultRuntimeEnvPath, "generated runtime environment path")
	endpoint := set.String("bundled-endpoint", defaultBundledEndpoint, "bundled PostgreSQL endpoint")
	ownerUser := set.String("bundled-owner-user", defaultBundledOwner, "bundled PostgreSQL owner username")
	ownerPassword := set.String("bundled-owner-password", os.Getenv("PG_PASSWORD"), "bundled PostgreSQL owner password")
	reconfigure := set.Bool("reconfigure", false, "replace existing installation configuration")
	checkOnly := set.Bool("check-only", false, "check the external database without writing database or local state")
	checkDatabase := set.String("expect-database", "", "expected database name from the installation handoff")
	checkUser := set.String("expect-user", "", "expected database login from the installation handoff")
	if err := set.Parse(args[1:]); err != nil {
		return setupOptions{}, err
	}
	parsedMode := dbconfig.Mode(*mode)
	if parsedMode != dbconfig.ModeBundled && parsedMode != dbconfig.ModeExternal {
		return setupOptions{}, fmt.Errorf("database mode must be bundled or external")
	}
	preflightRequested := *checkOnly
	set.Visit(func(f *flag.Flag) {
		if f.Name == "expect-database" || f.Name == "expect-user" {
			preflightRequested = true
		}
	})
	if preflightRequested {
		if parsedMode != dbconfig.ModeExternal || *reconfigure {
			return setupOptions{}, fmt.Errorf("database preflight requires external mode without --reconfigure")
		}
		if *checkDatabase == "" || *checkUser == "" {
			return setupOptions{}, fmt.Errorf("database preflight requires both --expect-database and --expect-user")
		}
	}
	return setupOptions{
		Mode: parsedMode, BootstrapDSNFile: *dsnFile, StatePath: *state, RuntimeEnvPath: *runtimeEnv,
		BundledEndpoint: *endpoint, BundledOwner: dbconfig.Credentials{Username: *ownerUser, Password: *ownerPassword}, Reconfigure: *reconfigure,
		CheckOnly: *checkOnly, ExpectedDatabase: *checkDatabase, ExpectedUser: *checkUser,
	}, nil
}
