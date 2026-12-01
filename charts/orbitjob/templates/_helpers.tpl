{{- define "orbitjob.securityContext" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
runAsNonRoot: true
runAsUser: 65534
capabilities:
  drop: ["ALL"]
{{- end -}}

{{- define "orbitjob.podSecurityContext" -}}
runAsNonRoot: true
runAsUser: 65534
seccompProfile:
  type: RuntimeDefault
{{- end -}}

{{/*
Fully qualified image reference. An empty registry falls back to the bare name.
An optional component digest pins the selected tag to the published image index.
Tag precedence: component value > global.imageTag > chart appVersion with a v prefix,
so an upgrade only touches Chart.yaml.
Usage: {{ include "orbitjob.image" (dict "root" $ "image" $image) }}
*/}}
{{- define "orbitjob.image" -}}
{{- $registry := .root.Values.global.imageRegistry -}}
{{- $tag := .image.tag | default .root.Values.global.imageTag | default (printf "v%s" .root.Chart.AppVersion) -}}
{{- $image := printf "%s:%s" .image.repository $tag -}}
{{- if $registry -}}
{{- $image = printf "%s/%s" $registry $image -}}
{{- end -}}
{{- with .image.digest -}}
{{- if not (regexMatch "^sha256:[0-9a-f]{64}$" .) -}}
{{- fail (printf "invalid digest for image %s: expected sha256:<64 hex characters>" $image) -}}
{{- end -}}
{{- $image = printf "%s@%s" $image . -}}
{{- end -}}
{{- $image -}}
{{- end -}}

{{/*
Image pull policy. Precedence: component value > global.imagePullPolicy > IfNotPresent.
For locally built images in kind: --set global.imagePullPolicy=Never
*/}}
{{- define "orbitjob.imagePullPolicy" -}}
{{- .image.pullPolicy | default .root.Values.global.imagePullPolicy | default "IfNotPresent" -}}
{{- end -}}

{{- define "orbitjob.logTLSGeneration" -}}
{{- $server := lookup "v1" "Secret" .Release.Namespace "orbitjob-log-server-tls" -}}
{{- if or .Values.logs.tls.rotate (not $server) -}}
{{- printf "revision-%d" .Release.Revision -}}
{{- else -}}
{{- index ($server.metadata.annotations | default dict) "orbitjob.io/log-tls-generation" | default "legacy" -}}
{{- end -}}
{{- end -}}

{{/*
Namespace-to-tenant mappings for the operator.

Renders the value or fails the render, so a bad mapping is caught by helm
rather than by a pod that exits on startup. An empty value makes the operator
crash-loop with "OPERATOR_NAMESPACE_TENANTS is required"; a malformed one --
no "=", an empty side, a trailing comma -- makes it exit too. Both are cheaper
to report here, before anything is created.
*/}}
{{- define "orbitjob.operatorNamespaceTenants" -}}
{{- $raw := required "operator.namespaceTenants is required when operator.enabled is true. Set it to \"namespace=tenant[,namespace=tenant]\", or set operator.enabled=false to install without the operator." .Values.operator.namespaceTenants -}}
{{- $normalized := list -}}
{{- range $rawEntry := splitList "," $raw -}}
{{- $entry := trim $rawEntry -}}
{{- $parts := splitList "=" $entry -}}
{{- if ne (len $parts) 2 -}}
{{- fail (printf "operator.namespaceTenants must be \"namespace=tenant[,namespace=tenant]\", got %q" $raw) -}}
{{- end -}}
{{- $namespace := trim (index $parts 0) -}}
{{- $tenant := trim (index $parts 1) -}}
{{- if or (not (regexMatch "^[^=,[:space:]]+$" $namespace)) (not (regexMatch "^[^=,[:space:]]+$" $tenant)) -}}
{{- fail (printf "operator.namespaceTenants must be \"namespace=tenant[,namespace=tenant]\", got %q" $raw) -}}
{{- end -}}
{{- $normalized = append $normalized (printf "%s=%s" $namespace $tenant) -}}
{{- end -}}
{{- join "," $normalized -}}
{{- end }}
