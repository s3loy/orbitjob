#!/usr/bin/env python3
"""Resolve installer documentation links without changing executable examples."""

import argparse
import html
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import quote, unquote, urlsplit


class DocumentationError(ValueError):
    pass


def _blank(text):
    return "".join("\n" if character == "\n" else " " for character in text)


def _block_mask(markdown):
    """Retain offsets while excluding code blocks, including list containers."""
    markdown = re.sub(r"<pre\b[^>]*>.*?</pre\s*>", lambda match: _blank(match[0]), markdown, flags=re.S | re.I)
    result = []
    fence = None
    lists = []
    blank = True
    indented = False
    for line in markdown.splitlines(keepends=True):
        if fence:
            marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)", line[fence[2]:])
            result.append(_blank(line))
            if marker and marker[1][0] == fence[0] and len(marker[1]) >= fence[1] and not marker[2].strip():
                fence = None
            blank = not line.strip()
            continue
        indentation = len(line) - len(line.lstrip(" "))
        item = re.match(r"^( *)(?:[-+*]|\d+[.)]) +", line)
        if item:
            while lists and indentation <= lists[-1][0]:
                lists.pop()
            lists.append((indentation, item.end()))
        elif line.strip():
            while lists and indentation < lists[-1][1]:
                lists.pop()
        container = lists[-1][1] if lists else 0
        content = line[container:]
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)", content)
        if marker:
            fence = (marker[1][0], len(marker[1]), container)
            result.append(_blank(line))
            indented = False
        elif (content.startswith("    ") or content.startswith("\t")) and (blank or indented):
            result.append(_blank(line))
            indented = True
        else:
            result.append(line)
            if line.strip():
                indented = False
        blank = not line.strip()
    if fence:
        raise DocumentationError("unclosed Markdown fence")
    masked = "".join(result)
    return re.sub(r"<!--.*?-->", lambda match: _blank(match[0]), masked, flags=re.S)


def prose_mask(markdown):
    """Keep offsets while excluding fenced, indented and inline code."""
    masked = _block_mask(markdown)
    masked = re.sub(r"<code\b[^>]*>.*?</code\s*>", lambda match: _blank(match[0]), masked, flags=re.S | re.I)
    # CommonMark code spans close with the same number of backticks.
    position = 0
    spans = []
    for marker in re.finditer(r"`+", masked):
        if marker.start() < position:
            continue
        closing = re.search(r"(?<!`)" + re.escape(marker[0]) + r"(?!`)", masked[marker.end():])
        if closing:
            end = marker.end() + closing.end()
            spans.append((marker.start(), end))
            position = end
    for start, end in reversed(spans):
        masked = masked[:start] + _blank(masked[start:end]) + masked[end:]
    return masked


def _destination(masked, position, angle=True):
    while position < len(masked) and masked[position].isspace():
        position += 1
    start = position
    if angle and masked[position:position + 1] == "<":
        start += 1
        end = masked.find(">", start)
        if end < 0 or "\n" in masked[start:end]:
            return None
        return start, end, end + 1
    depth = 0
    while position < len(masked):
        character = masked[position]
        if character == "\\":
            position += 2
            continue
        if character == "(":
            depth += 1
        elif character == ")":
            if depth == 0:
                break
            depth -= 1
        elif character.isspace():
            break
        position += 1
    return start, position, position


def link_destinations(markdown):
    """Yield destination spans, including wrapped labels and reference targets."""
    masked = prose_mask(markdown)
    destinations = set()
    for opening in re.finditer(r"(?<!\\)\[", masked):
        depth = 1
        position = opening.end()
        while position < len(masked) and depth:
            if masked[position] == "\\":
                position += 2
                continue
            if masked[position] == "[":
                depth += 1
            elif masked[position] == "]":
                depth -= 1
            position += 1
        if depth or masked[position:position + 1] != "(":
            continue
        destination = _destination(masked, position + 1)
        if destination:
            start, end, after = destination
            # After a destination, only a title and the closing parenthesis
            # are permitted. Do not mistake bracketed prose for a link.
            tail = re.match(r"\s*(?:\"[^\"]*\"|'[^']*'|\([^)]*\))?\s*\)", masked[after:])
            if tail:
                destinations.add((start, end))
    for definition in re.finditer(r"^ {0,3}\[[^]\n]+\]:[ \t]*(?:\n[ \t]*)?", masked, flags=re.M):
        destination = _destination(masked, definition.end())
        if destination:
            destinations.add(destination[:2])
    for tag in re.finditer(r"<[a-zA-Z][^>]*>", masked):
        for attribute in re.finditer(r"\b(?:href|src)\s*=\s*([\"'])(.*?)\1", tag[0], flags=re.S | re.I):
            start = tag.start() + attribute.start(2)
            destinations.add((start, tag.start() + attribute.end(2)))
    return sorted(destinations)


def heading_ids(markdown):
    # Headings need their inline-code text, unlike links inside code spans.
    text = _block_mask(markdown)
    identifiers = set(re.findall(r"\b(?:id|name)=[\"']([^\"']+)[\"']", prose_mask(markdown)))
    used = set()
    for heading in re.finditer(r"^ {0,3}#{1,6}[ \t]+(.+?)\s*#*\s*$", text, flags=re.M):
        title = re.sub(r"!?\[([^]]+)\]\([^)]+\)", r"\1", heading[1])
        title = html.unescape(re.sub(r"<[^>]+>", "", title))
        title = re.sub(r"[`*~]", "", title).lower()
        slug = "".join(character for character in title if character in "-_ " or unicodedata.category(character)[0] not in "PSCZ")
        slug = slug.replace(" ", "-")
        unique = slug
        suffix = 0
        while unique in used:
            suffix += 1
            unique = f"{slug}-{suffix}"
        used.add(unique)
        identifiers.add(unique)
    return identifiers


def _inside(root, path):
    try:
        path.relative_to(root)
    except ValueError as error:
        raise DocumentationError(f"target escapes {root}: {path}") from error


def relocate_documentation(repo, bundle, revision):
    repo, bundle = Path(repo).resolve(), Path(bundle).resolve()
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise DocumentationError("repository revision must be a full lowercase commit SHA")
    documents = sorted(bundle.rglob("*.md"))
    anchors = {}
    updates = {}
    links = 0
    pinned = 0
    for document in documents:
        original = document.read_text(encoding="utf-8")
        replacements = []
        for start, end in link_destinations(original):
            target = html.unescape(re.sub(r"\\([!\"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])", r"\1", original[start:end]))
            try:
                url = urlsplit(target)
            except ValueError as error:
                raise DocumentationError(f"{document.relative_to(bundle)}: invalid link {target}") from error
            if url.scheme or url.netloc:
                continue
            links += 1
            if url.path.startswith("/"):
                raise DocumentationError(f"{document.relative_to(bundle)}: unsupported absolute local link {target}")
            relative = Path(unquote(url.path)) if url.path else Path(document.name)
            local = (document.parent / relative).resolve()
            _inside(bundle, local)
            source = (repo / document.relative_to(bundle).parent / relative).resolve()
            _inside(repo, source)
            if local.exists():
                selected = local
            elif source.exists():
                selected = source
                kind = "tree" if source.is_dir() else "blob"
                suffix = target[len(url.path):]
                replacement = f"https://github.com/s3loy/orbitjob/{kind}/{revision}/{quote(source.relative_to(repo).as_posix(), safe='/')}{suffix}"
                replacements.append((start, end, replacement))
                pinned += 1
            else:
                raise DocumentationError(f"{document.relative_to(bundle)}: missing package/repository target {target}")
            if url.fragment and selected.suffix.lower() == ".md":
                if selected not in anchors:
                    anchors[selected] = heading_ids(selected.read_text(encoding="utf-8"))
                if unquote(url.fragment) not in anchors[selected]:
                    raise DocumentationError(f"{document.relative_to(bundle)}: missing Markdown fragment {target}")
        for start, end, replacement in reversed(replacements):
            original = original[:start] + replacement + original[end:]
        updates[document] = original
    # Validate all documents first, so a missing target never produces a
    # partially rewritten package that might be mistaken for a valid result.
    for document, text in updates.items():
        document.write_text(text, encoding="utf-8")
    return {"documents": len(documents), "local_links": links, "revision_links": pinned}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo")
    parser.add_argument("bundle")
    parser.add_argument("revision")
    arguments = parser.parse_args()
    try:
        counts = relocate_documentation(arguments.repo, arguments.bundle, arguments.revision)
    except (DocumentationError, OSError) as error:
        parser.exit(1, f"Package documentation error: {error}\n")
    print(f"Checked {counts['documents']} packaged Markdown files and {counts['local_links']} local links; pinned {counts['revision_links']} repository references")


if __name__ == "__main__":
    main()
