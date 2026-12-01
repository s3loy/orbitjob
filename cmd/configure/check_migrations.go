package main

import (
	"encoding/csv"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"
	"strings"

	"gopkg.in/yaml.v3"

	"orbitjob/internal/platform/migrate"
)

func runCheckMigrations(args []string, out io.Writer) error {
	options := flag.NewFlagSet("configure check-migrations", flag.ContinueOnError)
	options.SetOutput(out)
	ledgerPath := options.String("ledger", "", "CSV export of the installed migration ledger")
	manifestPath := options.String("manifest", "", "rendered candidate migration ConfigMap")
	if err := options.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return nil
		}
		return err
	}
	if *ledgerPath == "" || *manifestPath == "" || options.NArg() != 0 {
		return fmt.Errorf("usage: configure check-migrations --ledger FILE --manifest FILE")
	}
	ledger, err := os.Open(*ledgerPath)
	if err != nil {
		return fmt.Errorf("open installed migration ledger: %w", err)
	}
	defer func() { _ = ledger.Close() }()
	applied, err := readAppliedLedger(ledger)
	if err != nil {
		return err
	}
	manifest, err := os.Open(*manifestPath)
	if err != nil {
		return fmt.Errorf("open candidate migration ConfigMap: %w", err)
	}
	defer func() { _ = manifest.Close() }()
	candidate, err := readCandidateMigrations(manifest)
	if err != nil {
		return err
	}
	for i, record := range applied {
		if i >= len(candidate) {
			return fmt.Errorf("candidate is missing applied migration %04d_%s", record.Version, record.Name)
		}
		file := candidate[i]
		if file.Name != record.Name {
			return fmt.Errorf("applied migration %04d is %q but the candidate names it %q", record.Version, record.Name, file.Name)
		}
		if file.Checksum != record.Checksum {
			return fmt.Errorf("candidate checksum mismatch for applied migration %04d_%s", record.Version, record.Name)
		}
	}
	last := applied[len(applied)-1]
	_, _ = fmt.Fprintf(out, "Verified %d applied migrations through %04d_%s.\n", len(applied), last.Version, last.Name)
	pending := candidate[len(applied):]
	_, _ = fmt.Fprintf(out, "Pending candidate migrations: %d\n", len(pending))
	for _, file := range pending {
		_, _ = fmt.Fprintf(out, "  %04d_%s\n", file.Version, file.Name)
	}
	return nil
}

func readAppliedLedger(in io.Reader) ([]migrate.AppliedMigration, error) {
	reader := csv.NewReader(in)
	header, err := reader.Read()
	if err != nil || !slices.Equal(header, []string{"version", "name", "checksum"}) {
		return nil, fmt.Errorf("installed migration ledger CSV must start with version,name,checksum")
	}
	var applied []migrate.AppliedMigration
	for {
		fields, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("read installed migration ledger: %w", err)
		}
		version, err := strconv.Atoi(fields[0])
		if err != nil || version != len(applied)+1 {
			return nil, fmt.Errorf("installed migration ledger has a gap or an invalid row at version %04d", len(applied)+1)
		}
		applied = append(applied, migrate.AppliedMigration{Version: version, Name: fields[1], Checksum: fields[2]})
	}
	if len(applied) == 0 {
		return nil, fmt.Errorf("installed migration ledger contains no applied migrations")
	}
	return applied, nil
}

func readCandidateMigrations(in io.Reader) ([]migrate.Migration, error) {
	var configMap struct {
		APIVersion string `yaml:"apiVersion"`
		Kind       string `yaml:"kind"`
		Metadata   struct {
			Name string `yaml:"name"`
		} `yaml:"metadata"`
		Data map[string]string `yaml:"data"`
	}
	decoder := yaml.NewDecoder(in)
	if err := decoder.Decode(&configMap); err != nil {
		return nil, fmt.Errorf("read the rendered candidate migration ConfigMap")
	}
	var trailing yaml.Node
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		return nil, fmt.Errorf("candidate input must contain exactly one rendered migration ConfigMap")
	}
	if configMap.APIVersion != "v1" || configMap.Kind != "ConfigMap" || !strings.HasSuffix(configMap.Metadata.Name, "-migrations") {
		return nil, fmt.Errorf("candidate input must be the rendered OrbitJob migration ConfigMap")
	}
	return migrate.LoadConfigMapFiles(configMap.Data)
}
