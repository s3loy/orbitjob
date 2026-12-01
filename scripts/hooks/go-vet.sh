#!/usr/bin/env bash
# go-vet gate: vet only the packages that contain staged Go files. Scoping to
# those packages keeps unrelated in-flight work from failing your commit; the
# full `go vet ./...` stays in CI (make vet / make check).
set -euo pipefail

staged=$(git -c core.quotePath=false diff --cached --name-only --diff-filter=ACM -- '*.go')
if [ -z "$staged" ]; then
	exit 0
fi

# One package per staged file (its directory), de-duplicated. A file at the
# module root has no directory component, and dirname maps it to ".".
pkgs=$(printf '%s\n' "$staged" |
	while IFS= read -r f; do
		dirname "$f"
	done |
	sort -u)
if [ -z "$pkgs" ]; then
	exit 0
fi

# A staged package can belong to a nested module, such as an experiment.
# Vet each module's changed packages together without widening the scope.
module_for() {
	local dir=$1
	while [[ $dir != . && ! -f $dir/go.mod ]]; do
		dir=$(dirname "$dir")
	done
	printf '%s\n' "$dir"
}

modules=$(while IFS= read -r d; do module_for "$d"; done <<<"$pkgs" | sort -u)
while IFS= read -r module; do
	args=()
	while IFS= read -r d; do
		[[ $(module_for "$d") == "$module" ]] || continue
		if [[ $d == "$module" ]]; then
			args+=(".")
		elif [[ $module == . ]]; then
			args+=("./$d")
		else
			args+=("./${d#"$module"/}")
		fi
	done <<<"$pkgs"
	echo "go vet from $module: ${args[*]}"
	(cd "$module" && go vet "${args[@]}")
done <<<"$modules"
