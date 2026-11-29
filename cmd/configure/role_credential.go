package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/url"
	"os"
	"strings"

	"github.com/lib/pq"

	"orbitjob/internal/platform/dbconfig"
)

func runCheckRoleCredential(ctx context.Context, args []string, out io.Writer) error {
	const usage = "usage: configure check-role-credential --database-dsn-file PATH --password-file PATH --expect-database NAME --expect-user NAME"
	flags := flag.NewFlagSet("configure check-role-credential", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	dsnPath := flags.String("database-dsn-file", "", "private file containing the candidate role DSN")
	passwordPath := flags.String("password-file", "", "private file containing the paired Secret password bytes")
	expectedDatabase := flags.String("expect-database", "", "expected database")
	expectedUser := flags.String("expect-user", "", "expected login role")
	err := flags.Parse(args)
	if errors.Is(err, flag.ErrHelp) {
		_, err := fmt.Fprintln(out, usage)
		return err
	}
	if err != nil || flags.NArg() != 0 || *dsnPath == "" || *passwordPath == "" || *expectedDatabase == "" || *expectedUser == "" {
		return errors.New(usage)
	}

	dsn, err := readRoleCredentialFile(*dsnPath, "DSN")
	if err != nil {
		return err
	}
	password, err := readRoleCredentialFile(*passwordPath, "password")
	if err != nil {
		return err
	}
	rawDSN := strings.TrimSpace(string(dsn))
	parsed, err := dbconfig.ParseBootstrapDSN(rawDSN)
	if err != nil {
		return fmt.Errorf("candidate role DSN must be a PostgreSQL URI with a host, database, login and password")
	}
	uri, err := url.Parse(rawDSN)
	if err != nil {
		return fmt.Errorf("candidate role DSN has invalid PostgreSQL connection settings")
	}
	query, err := url.ParseQuery(uri.RawQuery)
	if err != nil {
		return fmt.Errorf("candidate role DSN has invalid PostgreSQL connection settings")
	}
	const loginOverrides = "use the credentials in the role DSN without login overrides, passfiles or services"
	for name := range query {
		switch strings.ToLower(name) {
		case "user", "password", "passfile", "service", "servicefile":
			return errors.New(loginOverrides)
		}
	}
	config, err := pq.NewConfig(rawDSN)
	if err != nil {
		return fmt.Errorf("candidate role DSN has invalid PostgreSQL connection settings")
	}
	if config.User != parsed.Bootstrap.Username || config.Password != parsed.Bootstrap.Password || config.Passfile != "" || config.Service != "" {
		return errors.New(loginOverrides)
	}
	if config.Password != string(password) {
		return fmt.Errorf("role DSN password does not match the paired Secret password")
	}
	if config.Database != *expectedDatabase || config.User != *expectedUser {
		return fmt.Errorf("role DSN does not specify the expected database %q and login %q", *expectedDatabase, *expectedUser)
	}
	connector, err := pq.NewConnectorConfig(config)
	if err != nil {
		return fmt.Errorf("candidate role DSN has invalid PostgreSQL connection settings")
	}
	_, _ = fmt.Fprintf(out, "The DSN and paired Secret password agree for login %q.\n", *expectedUser)
	db := sql.OpenDB(connector)
	defer func() { _ = db.Close() }()
	ctx, cancel := context.WithTimeout(ctx, databasePingTimeout)
	defer cancel()
	var database, login, activeRole string
	if err := db.QueryRowContext(ctx, "SELECT current_database(), session_user, current_user").Scan(&database, &login, &activeRole); err != nil {
		return preflightQueryError(err)
	}
	if database != *expectedDatabase || login != *expectedUser || activeRole != *expectedUser {
		return fmt.Errorf("fresh connection did not use database %q with login and active role %q", *expectedDatabase, *expectedUser)
	}
	_, _ = fmt.Fprintf(out, "A fresh PostgreSQL connection used database %q, login %q and active role %q.\n", database, login, activeRole)
	return nil
}

func readRoleCredentialFile(path, field string) ([]byte, error) {
	if err := validatePrivateFile(path); err != nil {
		return nil, fmt.Errorf("role %s file must be an accessible private regular file with permissions 0600 or stricter", field)
	}
	content, err := os.ReadFile(path)
	if err != nil || len(content) == 0 {
		return nil, fmt.Errorf("could not read a nonempty role %s file", field)
	}
	return content, nil
}
