package main

import (
	"context"
	"crypto/tls"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/lib/pq"

	platformmigrate "orbitjob/internal/platform/migrate"
)

func checkExternalDatabase(ctx context.Context, deps setupDeps, opts setupOptions, bootstrapDSN string) error {
	db, err := deps.OpenDB(bootstrapDSN)
	if err != nil {
		return preflightQueryError(err)
	}
	defer func() { _ = db.Close() }()
	return verifyExternalDatabase(ctx, db, opts, bootstrapDSN, deps.Out, opts.CheckOnly)
}

func verifyExternalDatabase(ctx context.Context, db *sql.DB, opts setupOptions, bootstrapDSN string, out io.Writer, requireRoleAdministration bool) error {
	config, err := pq.NewConfig(bootstrapDSN)
	if err != nil {
		return fmt.Errorf("database preflight: invalid PostgreSQL connection settings")
	}
	ctx, cancel := context.WithTimeout(ctx, databasePingTimeout)
	defer cancel()
	const query = `
SELECT current_database(), current_user,
       login.rolsuper OR login.rolcreaterole, pg_has_role(db.datdba, 'USAGE'),
       COALESCE(session.ssl, false), COALESCE(session.version, '')
FROM pg_catalog.pg_roles AS login
JOIN pg_catalog.pg_database AS db ON db.datname = current_database()
LEFT JOIN pg_catalog.pg_stat_ssl AS session ON session.pid = pg_backend_pid()
WHERE login.rolname = current_user`
	var database, username, tlsVersion string
	var canCreateRoles, hasOwnerRights, encrypted bool
	if err := db.QueryRowContext(ctx, query).Scan(&database, &username, &canCreateRoles, &hasOwnerRights, &encrypted, &tlsVersion); err != nil {
		return preflightQueryError(err)
	}
	if database != opts.ExpectedDatabase || username != opts.ExpectedUser {
		return fmt.Errorf("database preflight: connected to database %q as %q, expected %q as %q", database, username,
			opts.ExpectedDatabase, opts.ExpectedUser)
	}
	if !canCreateRoles || !hasOwnerRights {
		return fmt.Errorf("database preflight: login %q has CREATEROLE=%t and database owner rights=%t; both are required", username,
			canCreateRoles, hasOwnerRights)
	}
	if requireRoleAdministration {
		if err := checkManagedRoleAdministration(ctx, db); err != nil {
			return err
		}
	}
	_, _ = fmt.Fprintf(out, "PostgreSQL preflight passed for database %q as %q.\n", database, username)
	if requireRoleAdministration {
		_, _ = fmt.Fprintln(out, "PostgreSQL checked administration of existing OrbitJob login roles and table owner.")
	}
	if encrypted {
		_, _ = fmt.Fprintf(out, "PostgreSQL reports TLS on its session (%s).\n", tlsVersion)
	} else {
		_, _ = fmt.Fprintln(out, "PostgreSQL reports no TLS on its session.")
	}
	switch config.SSLMode {
	case pq.SSLModeVerifyFull:
		_, _ = fmt.Fprintln(out, "Client policy requires certificate chain and host name verification for TCP.")
	case pq.SSLModeVerifyCA:
		_, _ = fmt.Fprintln(out, "Client policy requires certificate chain verification for TCP.")
	default:
		_, _ = fmt.Fprintln(out, "Client policy does not require full certificate verification.")
	}
	return nil
}

func checkManagedRoleAdministration(ctx context.Context, db *sql.DB) error {
	ctx, cancel := context.WithTimeout(ctx, databasePingTimeout)
	defer cancel()
	// ALTER ROLE ... PASSWORD accepts indirect ADMIN OPTION. The table-owner
	// GRANT instead needs an admin grantor whose privileges the login inherits.
	const query = `
SELECT actor.rolname, ARRAY(
    SELECT role.rolname::text
    FROM pg_catalog.pg_roles AS role
    WHERE role.rolname = ANY($1::name[])
      AND role.oid <> actor.oid
      AND NOT pg_catalog.pg_has_role(actor.oid, role.oid, 'MEMBER WITH ADMIN OPTION')
    ORDER BY role.rolname
), EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS table_owner
    WHERE table_owner.rolname = 'orbitjob_table_owner' AND NOT actor.rolsuper
      AND NOT EXISTS (
          SELECT 1
          FROM pg_catalog.pg_auth_members AS membership
          WHERE membership.roleid = table_owner.oid AND membership.admin_option
            AND pg_catalog.pg_has_role(actor.oid, membership.member, 'USAGE')
      )
)
FROM pg_catalog.pg_roles AS actor
WHERE actor.rolname = current_user`
	var username string
	var missingRoles pq.StringArray
	var cannotGrantTableOwner bool
	if err := db.QueryRowContext(ctx, query, pq.Array(platformmigrate.ManagedLoginRoles())).Scan(&username, &missingRoles, &cannotGrantTableOwner); err != nil {
		return preflightQueryError(err)
	}
	var problems []string
	if len(missingRoles) != 0 {
		problems = append(problems, "lacks ADMIN OPTION on "+strings.Join(missingRoles, ", "))
	}
	if cannotGrantTableOwner {
		problems = append(problems, "cannot grant orbitjob_table_owner to the migrator (requires direct or inherited ADMIN OPTION)")
	}
	if len(problems) != 0 {
		return fmt.Errorf("database preflight: login %q %s; ask the database administrator to grant role administration before setup",
			username, strings.Join(problems, " and "))
	}
	return nil
}

// Report actionable connection categories without including the DSN, TLS
// file paths, or any private details returned by the connector.
func preflightQueryError(err error) error {
	var certificate *tls.CertificateVerificationError
	var postgres *pq.Error
	switch {
	case errors.As(err, &certificate):
		return fmt.Errorf("database preflight: certificate verification failed; check the trust chain and server host name")
	case errors.As(err, &postgres):
		return fmt.Errorf("database preflight: PostgreSQL returned SQLSTATE %s", postgres.Code)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("database preflight: connection check timed out")
	default:
		return fmt.Errorf("database preflight: could not inspect the connection; check its address, credentials and TLS configuration")
	}
}
