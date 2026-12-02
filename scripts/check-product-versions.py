#!/usr/bin/env python3
"""Check product metadata before publishing a versioned installation."""

import json
from pathlib import Path
import re
import sys


def exactly_one(pattern, text, label):
    values = re.findall(pattern, text, re.MULTILINE | re.DOTALL)
    if len(values) != 1:
        raise ValueError(f"{label} must contain one explicit product version")
    return values[0]


def check(expected, root):
    source = (root / "internal/admin/http/openapi.go").read_text()
    owner = exactly_one(
        r'Info:\s*OpenAPIInfo\s*\{[^}]*?\bVersion:\s*"([^"]+)"',
        source,
        "OpenAPI source",
    )
    spec = (root / "api/openapi.yaml").read_text()
    info = exactly_one(r"^info:[ \t]*\n(.*?)(?=^\S|\Z)", spec, "OpenAPI document")
    generated = exactly_one(r"^  version:[ \t]*([^\r\n]+)", info, "OpenAPI info")
    generated = generated.strip().strip('"\'')
    package = json.loads((root / "web/package.json").read_text())
    lock = json.loads((root / "web/package-lock.json").read_text())
    versions = {
        "OpenAPI source": owner,
        "OpenAPI info.version": generated,
        "Console package.version": package.get("version"),
        "Console lock.version": lock.get("version"),
        "Console lock.packages[root].version": lock.get("packages", {}).get("", {}).get("version"),
    }
    errors = [f"{name} is {actual!r}; expected {expected!r}"
              for name, actual in versions.items() if actual != expected]
    if errors:
        raise ValueError("\n".join(errors))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: check-product-versions.py VERSION SOURCE_DIRECTORY")
    try:
        check(sys.argv[1], Path(sys.argv[2]))
    except (OSError, ValueError, TypeError, AttributeError) as error:
        sys.exit(f"Product version check failed: {error}")
    print(f"Product versions match {sys.argv[1]}")
