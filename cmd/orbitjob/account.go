package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"sort"
	"strings"

	appsv1 "k8s.io/api/apps/v1"
)

const (
	accountAdminDeployment = "orbitjob-admin-api"
	accountInitialSecret   = "orbitjob-initial-admin"
)

var accountUsername = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$`)

type accountInstallation struct {
	namespace string
	origin    string
	loopback  bool
}

func accountCommand(ctx context.Context, args []string) error {
	const usageLine = "orbitjob account <initial-password|setup|recover> [--context CONTEXT] [--namespace NS] [--origin URL] [--username USERNAME]"
	if len(args) == 1 && (args[0] == "-h" || args[0] == "--help") {
		_, err := fmt.Fprintln(stdoutWriter, "Usage:", usageLine)
		return err
	}
	if len(args) == 0 || (args[0] != "initial-password" && args[0] != "setup" && args[0] != "recover") {
		return usageFail(usageLine)
	}
	action := args[0]
	fs := flagSet(usageLine)
	contextName := fs.String("context", "", "Kubernetes context (defaults to the current context)")
	namespace := fs.String("namespace", "", "installation namespace (discovered when omitted)")
	origin := fs.String("origin", "", "public Console origin (defaults to the deployment's configured origin)")
	username := fs.String("username", "", "administrator username for recovery (prompted when omitted)")
	help, err := parseArgs(fs, args[1:], usageLine)
	if err != nil || help {
		return err
	}
	if fs.NArg() != 0 || (action != "recover" && *username != "") {
		return usageFail(usageLine)
	}
	kube := newKubeRunner()
	if *contextName == "" {
		out, err := kube.run(ctx, "config", "current-context")
		if err != nil {
			return err
		}
		*contextName = strings.TrimSpace(string(out))
		if *contextName == "" {
			return fatal("select a Kubernetes context or supply --context")
		}
	}
	installation, err := discoverAccountInstallation(ctx, kube, *contextName, *namespace, *origin, action != "initial-password")
	if err != nil {
		return err
	}
	if action == "initial-password" {
		return readInitialAccountPassword(ctx, kube, *contextName, installation)
	}
	if action == "recover" {
		action = "recovery"
		if *username == "" {
			_, _ = fmt.Fprintf(os.Stderr, "Administrator username for %s in %s: ", installation.namespace, *contextName)
			*username, _ = bufio.NewReader(os.Stdin).ReadString('\n')
			*username = strings.TrimSpace(*username)
		}
		if !accountUsername.MatchString(*username) {
			return fatal("enter an administrator username or supply --username")
		}
	}
	return issueAccountLink(ctx, kube, *contextName, installation, action, *username)
}

func discoverAccountInstallation(ctx context.Context, kube kubeRunner, contextName, namespace, origin string, needsOrigin bool) (accountInstallation, error) {
	var deployments appsv1.DeploymentList
	if namespace == "" {
		out, err := kube.run(ctx, "--context", contextName, "get", "deployments", "--all-namespaces",
			"--field-selector", "metadata.name="+accountAdminDeployment,
			"-l", "app.kubernetes.io/name="+accountAdminDeployment, "-o", "json")
		if err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "forbidden") {
				out, namespaceErr := kube.run(ctx, "--context", contextName, "config", "view", "--minify", "-o", "jsonpath={.contexts[0].context.namespace}")
				if configured := strings.TrimSpace(string(out)); namespaceErr == nil && configured != "" {
					return discoverAccountInstallation(ctx, kube, contextName, configured, origin, needsOrigin)
				}
				return accountInstallation{}, fatal("cannot list OrbitJob installations in context %q. Supply --namespace from the Helm installation output", contextName)
			}
			return accountInstallation{}, err
		}
		if err := json.Unmarshal(out, &deployments); err != nil {
			return accountInstallation{}, fatal("read OrbitJob deployments: %v", err)
		}
	} else {
		out, err := kube.run(ctx, "--context", contextName, "-n", namespace, "get", "deployment", accountAdminDeployment, "-o", "json")
		if err != nil {
			return accountInstallation{}, err
		}
		var deployment appsv1.Deployment
		if err := json.Unmarshal(out, &deployment); err != nil {
			return accountInstallation{}, fatal("read OrbitJob deployment: %v", err)
		}
		deployments.Items = []appsv1.Deployment{deployment}
	}
	var installations []accountInstallation
	for _, d := range deployments.Items {
		if d.Name != accountAdminDeployment || d.Namespace == "" || (namespace != "" && namespace != d.Namespace) {
			continue
		}
		for _, c := range d.Spec.Template.Spec.Containers {
			if c.Name != "admin-api" {
				continue
			}
			installation := accountInstallation{namespace: d.Namespace}
			for _, e := range c.Env {
				switch e.Name {
				case "CONSOLE_PUBLIC_ORIGIN":
					installation.origin = e.Value
				case "CONSOLE_ALLOW_INSECURE_LOCALHOST":
					installation.loopback = e.Value == "true"
				}
			}
			installations = append(installations, installation)
			break
		}
	}
	if len(installations) == 0 {
		return accountInstallation{}, fatal("no OrbitJob Admin deployment found in context %q", contextName)
	}
	if origin != "" && len(installations) > 1 {
		var matching []accountInstallation
		for _, installation := range installations {
			if installation.origin == origin {
				matching = append(matching, installation)
			}
		}
		if len(matching) > 0 {
			installations = matching
		}
	}
	if len(installations) > 1 {
		namespaces := make([]string, 0, len(installations))
		for _, installation := range installations {
			namespaces = append(namespaces, installation.namespace)
		}
		sort.Strings(namespaces)
		return accountInstallation{}, fatal("multiple OrbitJob installations in context %q (%s). Supply --namespace", contextName, strings.Join(namespaces, ", "))
	}
	selected := installations[0]
	if origin == "" {
		origin = selected.origin
	}
	if origin == "" && needsOrigin {
		return accountInstallation{}, fatal("Console origin is unset in namespace %q. Supply --origin from the Console address", selected.namespace)
	}
	if selected.origin != "" && selected.origin != origin {
		return accountInstallation{}, fatal("the Admin deployment in namespace %q is configured for a different Console origin", selected.namespace)
	}
	if strings.HasPrefix(origin, "http://") && !selected.loopback {
		return accountInstallation{}, fatal("the Admin deployment in namespace %q does not allow loopback HTTP", selected.namespace)
	}
	selected.origin = origin
	return selected, nil
}

func readInitialAccountPassword(ctx context.Context, kube kubeRunner, contextName string, target accountInstallation) error {
	out, err := kube.run(ctx, "--context", contextName, "-n", target.namespace, "get", "secret", accountInitialSecret, "--ignore-not-found", "-o", "json")
	if err != nil {
		return err
	}
	if len(strings.TrimSpace(string(out))) == 0 {
		return fatal("initial password Secret is absent in namespace %q. Use the current password or follow installation recovery from the Console", target.namespace)
	}
	var secret struct {
		Data map[string][]byte `json:"data"`
	}
	if err := json.Unmarshal(out, &secret); err != nil || string(secret.Data["username"]) != "admin" || len(secret.Data["password"]) == 0 {
		return fatal("initial password Secret in namespace %q has invalid credential data", target.namespace)
	}
	credential := struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}{Username: string(secret.Data["username"]), Password: string(secret.Data["password"])}
	encoded, err := json.Marshal(credential)
	if err != nil {
		return err
	}
	_, _ = fmt.Fprintf(os.Stderr, "OrbitJob in context %q, namespace %q\n", contextName, target.namespace)
	return savePrivateAccountFile("initial-password", "Initial sign-in saved to", func() ([]byte, error) {
		return append(encoded, '\n'), nil
	})
}

func issueAccountLink(ctx context.Context, kube kubeRunner, contextName string, target accountInstallation, action, username string) error {
	return savePrivateAccountFile(action, "Private link saved to", func() ([]byte, error) {
		_, _ = fmt.Fprintf(os.Stderr, "OrbitJob %s in context %q, namespace %q, Console %s\n", action, contextName, target.namespace, target.origin)
		args := []string{"--context", contextName, "-n", target.namespace, "exec", "deployment/" + accountAdminDeployment,
			"-c", "admin-api", "--", "/orbitjob-identity", "-action", action, "-origin", target.origin}
		if username != "" {
			args = append(args, "-username", username)
		}
		out, err := kube.run(ctx, args...)
		if err != nil {
			return nil, err
		}
		var link struct{ Token, URL string }
		if json.Unmarshal(out, &link) != nil || link.Token == "" || link.URL != target.origin+"/console/connection#setup="+link.Token {
			return nil, fatal("the identity command did not return a link for the selected Console")
		}
		return out, nil
	})
}

func savePrivateAccountFile(action, label string, load func() ([]byte, error)) error {
	f, err := os.CreateTemp("", "orbitjob-"+action+"-*.json")
	if err != nil {
		return err
	}
	saved := false
	defer func() {
		_ = f.Close()
		if !saved {
			_ = os.Remove(f.Name())
		}
	}()
	value, err := load()
	if err != nil {
		return err
	}
	if _, err := f.Write(value); err != nil {
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	saved = true
	_, err = fmt.Fprintf(stdoutWriter, "%s %s\n", label, f.Name())
	return err
}
