#!/usr/bin/env python3
"""Package-content checks; these do not install or run OrbitJob."""

from pathlib import Path
import re
import shutil
import tempfile
import unittest

import package_documentation as documentation


REVISION = "b" * 40
SOURCE_URL = f"https://github.com/s3loy/orbitjob/blob/{REVISION}"


class PackageDocumentationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.repo = self.root / "repo"
        self.bundle = self.root / "bundle"
        self.repo.mkdir()
        self.bundle.mkdir()

    def source(self, name, text):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def packaged(self, name, text):
        path = self.bundle / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def run_relocation(self):
        return documentation.relocate_documentation(self.repo, self.bundle, REVISION)

    def test_preserves_bundled_links_and_pins_repository_files_and_directories(self):
        self.source("CONTRIBUTING.md", "# Contribute\n\n## Review changes\n")
        self.source("deploy/env/runtime.env", "APP_ENV=production\n")
        self.packaged("docs/setup/install.md", "# Install\n\n## Verify installation\n")
        page = self.packaged("docs/guide.md", """# Guide

[Continue](setup/install.md?view=plain#verify-installation)
[Review
changes](../CONTRIBUTING.md?plain=1#review-changes)
[Environment](../deploy/env/)
<a href="../CONTRIBUTING.md#review-changes">Review</a>

[review-ref]: ../CONTRIBUTING.md#review-changes "Contribution details"
Use [the review procedure][review-ref].
""")
        counts = self.run_relocation()
        result = page.read_text()
        self.assertIn("[Continue](setup/install.md?view=plain#verify-installation)", result)
        self.assertIn(f"[Review\nchanges]({SOURCE_URL}/CONTRIBUTING.md?plain=1#review-changes)", result)
        self.assertIn(f"[Environment](https://github.com/s3loy/orbitjob/tree/{REVISION}/deploy/env)", result)
        self.assertIn(f'href="{SOURCE_URL}/CONTRIBUTING.md#review-changes"', result)
        self.assertIn(f'[review-ref]: {SOURCE_URL}/CONTRIBUTING.md#review-changes "Contribution details"', result)
        self.assertEqual(counts, {"documents": 2, "local_links": 5, "revision_links": 4})
        self.assertEqual(self.run_relocation()["revision_links"], 0)
        self.assertEqual(page.read_text(), result)

    def test_supports_spaces_nested_parentheses_and_destination_titles(self):
        self.source("docs/Design (review).md", "# Design\n\n## Actual inputs\n")
        page = self.packaged("README.md", """# Package

[Design](<docs/Design (review).md#actual-inputs> "Read design")
[Encoded](docs/Design%20(review).md#actual-inputs)
""")
        self.run_relocation()
        destination = f"{SOURCE_URL}/docs/Design%20%28review%29.md#actual-inputs"
        self.assertIn(f'[Design](<{destination}> "Read design")', page.read_text())
        self.assertIn(f"[Encoded]({destination})", page.read_text())

    def test_leaves_commands_literals_comments_and_immutable_history_untouched(self):
        protected = """````markdown
```bash
[missing](missing-in-fence.md)
```
````

~~~sh
printf '[missing](missing-in-tilde.md)'
~~~

`[missing](inline.md)` and ``[missing](inline-with-`-marker.md)``

    [missing](indented.md)

<code>[missing](html-code.md)</code>
<pre>
```literal
[missing](html-pre.md)
</pre>

<!-- [missing](comment.md) -->

[Historical](https://github.com/s3loy/orbitjob/blob/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/docs/old.md#old)
[External](https://docs.example.org/guide?q=1#section)
"""
        page = self.packaged("README.md", "# Package\n\n" + protected)
        self.assertEqual(self.run_relocation()["local_links"], 0)
        self.assertEqual(page.read_text(), "# Package\n\n" + protected)

    def test_nested_list_links_are_not_mistaken_for_indented_code(self):
        self.source("docs/current.md", "# Current\n")
        self.packaged("docs/guide.md", """# Guide

- Prepare inputs.
    Continue with [current instructions](current.md).
    - Review.
        Open [the same instructions](current.md).

        ```sh
        printf '[literal](do-not-rewrite.md)'
        ```
""")
        counts = self.run_relocation()
        self.assertEqual(counts["revision_links"], 2)
        result = (self.bundle / "docs/guide.md").read_text()
        self.assertEqual(result.count(f"{SOURCE_URL}/docs/current.md"), 2)
        self.assertIn("printf '[literal](do-not-rewrite.md)'", result)

    def test_missing_targets_or_fragments_fail_before_any_rewrite(self):
        self.source("source.md", "# Real section\n")
        for bad in ["absent.md", "source.md#absent", "bundled.md#absent"]:
            with self.subTest(target=bad):
                self.packaged("bundled.md", "# Bundled\n")
                page = self.packaged("README.md", f"# Package\n[Good](source.md#real-section)\n[Bad]({bad})\n")
                original = page.read_text()
                with self.assertRaises(documentation.DocumentationError):
                    self.run_relocation()
                self.assertEqual(page.read_text(), original)

    def test_heading_aliases_code_text_and_duplicate_headings(self):
        self.packaged("guide.md", """# Guide
<a id="stable-alias"></a>
## Use `--source-id`
## Repeated
## Repeated
""")
        self.packaged("README.md", """# Package
[Alias](guide.md#stable-alias)
[Flag](guide.md#use---source-id)
[Duplicate](guide.md#repeated-1)
""")
        self.assertEqual(self.run_relocation()["local_links"], 3)

    def test_code_examples_cannot_create_false_fragment_targets(self):
        self.packaged("guide.md", '# Guide\n\n`<a id="not-an-anchor"></a>`\n')
        self.packaged("README.md", "# Package\n[Missing](guide.md#not-an-anchor)\n")
        with self.assertRaises(documentation.DocumentationError):
            self.run_relocation()

    def test_rejects_escaping_paths_invalid_revision_and_unclosed_fence(self):
        for text in ["[Outside](../outside.md)", "```md\n[Open](missing.md)"]:
            with self.subTest(text=text):
                self.packaged("README.md", text)
                with self.assertRaises(documentation.DocumentationError):
                    self.run_relocation()
        self.packaged("README.md", "# Package\n")
        with self.assertRaises(documentation.DocumentationError):
            documentation.relocate_documentation(self.repo, self.bundle, "main")


class ActualInstallationDocumentationTests(unittest.TestCase):
    def test_current_package_document_manifest_and_generated_readme_form_a_closed_graph(self):
        repo = Path(__file__).resolve().parents[1]
        script = (repo / "scripts/package-installation.sh").read_text()
        manifest = re.search(r"^installation_docs=\(\n(.*?)^\)", script, flags=re.S | re.M)[1].split()
        self.assertIn("CHANGELOG.md", manifest)
        self.assertIn("docs/tasks/checks-and-slos.md", manifest)
        self.assertNotIn("docs/verification.md", manifest)
        self.assertIn('"${installation_docs[@]}" bin/orbitjob-* > SHA256SUMS', script)
        introduction = script.split('cat >> "$bundle/README.md" <<\'EOF\'\n', 1)[1].split("\nEOF", 1)[0]
        self.assertNotIn("preview", introduction.lower())
        with tempfile.TemporaryDirectory() as temporary:
            bundle = Path(temporary)
            for name in manifest:
                target = bundle / name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(repo / name, target)
            (bundle / "README.md").write_text("# OrbitJob installation package\n\n" + introduction)
            counts = documentation.relocate_documentation(repo, bundle, REVISION)
            self.assertEqual(counts["documents"], sum(name.endswith(".md") for name in manifest) + 1)
            self.assertGreater(counts["local_links"], 300)
            self.assertGreater(counts["revision_links"], 0)
            self.assertTrue((bundle / "CHANGELOG.md").is_file())
            self.assertTrue((bundle / "docs/tasks/checks-and-slos.md").is_file())
            self.assertFalse((bundle / "docs/verification.md").exists())
            self.assertIn(f"{SOURCE_URL}/docs/verification.md", (bundle / "docs/known-issues.md").read_text())
            self.assertIn(f"{SOURCE_URL}/charts/orbitjob/values.yaml", (bundle / "docs/reference/configuration.md").read_text())


if __name__ == "__main__":
    unittest.main()
