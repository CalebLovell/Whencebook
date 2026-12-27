"""The manifest (family.json) is valid, in a version this code reads, and the tree file is where the layout says."""

import jsonschema

from whencebook.testing import report
from whencebook import VERSION, compatible, schema


def test_manifest_matches_its_schema(manifest):
    errors = sorted(jsonschema.Draft202012Validator(schema("manifest")).iter_errors(manifest), key=str)
    report([f"{'/'.join(map(str, e.path)) or '(top)'}: {e.message}" for e in errors], "manifest errors")


def test_format_version_is_readable(manifest):
    assert compatible(manifest["format"]), f"data repo is format {manifest['format']}; this code reads {VERSION}"


def test_tree_is_plain_xml(repo):
    """Plain, not gzipped, so every change shows as a readable diff."""
    head = repo.tree_file.read_bytes()[:2]
    assert head != b"\x1f\x8b", f"{repo.tree_file.name} is gzipped; store it as plain XML"


def test_tree_has_a_home_person(tree):
    assert tree.home and tree.home in tree.people, "the tree names no Home Person"


def test_changesets_have_the_envelope(repo):
    import json

    v = jsonschema.Draft202012Validator(schema("changeset"))
    problems = []
    d = repo.path("changes")
    for f in sorted(d.glob("*.json")) if d.exists() else []:
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except ValueError as e:
            problems.append(f"{f.name}: not JSON ({e})")
            continue
        problems += [f"{f.name}: {e.message}" for e in v.iter_errors(data)]
    report(problems, "changesets that don't match the envelope")
