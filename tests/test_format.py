"""The format's own tests: the reader, the version rule, and the conformance tests on the sample family,
including that they catch each kind of fault they exist for."""

import gzip
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from whencebook import DataRepo, compatible, load

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = ROOT / "examples" / "sample-family"


def test_sample_is_current():
    """examples/sample-family is exactly what tools/make_sample.py writes."""
    before = (SAMPLE / "tree" / "tree.gramps.xml").read_text(encoding="utf-8")
    sys.path.insert(0, str(ROOT / "tools"))
    import make_sample

    assert make_sample.build().xml() == before, "run python tools/make_sample.py"


def test_reader_and_lines():
    tree = DataRepo.find(SAMPLE).tree()
    assert tree.people[tree.home].name == "Nora Ashgrove"
    heads = [p.name for p in tree.line_heads()]
    assert heads == ["Samuel Ashgrove", "Clara Brannock", "James Tolliver", "Edith Kettering",
                     "Henry Penhallow", "Alice Wexley", "Frederick Quennell", "Mary Lindqvist"]
    walk = [(g, p.name) for g, p in tree.walk(tree.by_id["I0009"].id)]
    assert walk[:3] == [(0, "Samuel Ashgrove"), (1, "John Ashgrove"), (1, "Sarah Greaves")]
    # the walk stops above an Immigrant: John's parents are never reached, Isaac and Josiah are
    assert [n for _, n in walk][3:] == ["Isaac Greaves", "Josiah Greaves"]
    assert len(tree.direct_ancestors()) == 19


def _small_tree(tmp_path, links):
    """A tree of people named a, b, c... from {child: (father, mother)}; `a` is the Home Person."""
    people = sorted({x for c, ps in links.items() for x in (c, *ps) if x} | {"a"})
    fams = "".join(f'<family handle="f{c}" id="F{c}">' + (f'<father hlink="{f}"/>' if f else "")
                   + (f'<mother hlink="{m}"/>' if m else "") + f'<childref hlink="{c}"/></family>'
                   for c, (f, m) in links.items())
    body = "".join(f'<person handle="{p}" id="{p}"><name><first>{p}</first></name>'
                   + (f'<childof hlink="f{p}"/>' if p in links else "") + "</person>" for p in people)
    path = tmp_path / "t.gramps"
    path.write_text(f'<database xmlns="http://gramps-project.org/xml/1.7.2/"><people home="a">{body}</people>'
                    f"<families>{fams}</families></database>", encoding="utf-8")
    return load(path)


@pytest.mark.parametrize("links, heads", [
    ({}, []),  # nobody but the Home Person: no line yet
    ({"a": ("b", "c")}, ["b", "c"]),  # parents only
    ({"a": ("b", "c"), "b": ("d", "e")}, ["d", "e", "c"]),  # grandparents on one side
    ({"a": ("b", "c"), "b": ("d", "e"), "d": ("f", None)}, ["f", "e", "c"]),  # one great-grandparent
])
def test_a_line_starts_at_the_oldest_known_person(tmp_path, links, heads):
    assert [p.id for p in _small_tree(tmp_path, links).line_heads()] == heads


def test_gzipped_trees_are_read_too(tmp_path):
    raw = (SAMPLE / "tree" / "tree.gramps.xml").read_bytes()
    (tmp_path / "t.gramps").write_bytes(gzip.compress(raw))
    assert len(load(tmp_path / "t.gramps").people) == 27


def test_version_rule():
    assert compatible("1.0") and compatible("1.0.3")
    assert not compatible("2.0") and not compatible("1.9", "1.0.0")


def conform(root):
    env = {**os.environ, "PYTHONPATH": str(ROOT / "src")}
    r = subprocess.run([sys.executable, "-m", "whencebook.conformance", str(root), "--tb=no", "-rf"],
                       capture_output=True, text=True, env=env, cwd=root)
    return r.returncode, r.stdout


def test_sample_conforms():
    code, out = conform(SAMPLE)
    assert code == 0, out


def edit(path, old, new, count=1):
    s = path.read_text(encoding="utf-8")
    assert old in s, old
    path.write_text(s.replace(old, new, count), encoding="utf-8")


FAULTS = {
    "uncited event": lambda d: edit(d / "tree/tree.gramps.xml", '<description>In 1930 he kept',
                                    '<description>In 1930 he kept', 1) or _uncite(d),
    "unknown tag": lambda d: edit(d / "tree/tree.gramps.xml", 'name="Review"', 'name="Colonial"'),
    "unknown event type": lambda d: edit(d / "tree/tree.gramps.xml", "<type>Occupation</type>", "<type>Job</type>"),
    "undated research note": lambda d: edit(d / "tree/tree.gramps.xml", "<text>2026-01-10: searched", "<text>searched"),
    "grade word": lambda d: edit(d / "tree/tree.gramps.xml", "<page>1930 census", "<page>STRONG 1930 census"),
    "bad grade": lambda d: edit(d / "tree/tree.gramps.xml", 'value="Probable"', 'value="Likely"'),
    "title in first name": lambda d: edit(d / "tree/tree.gramps.xml", "<first>Josiah</first>", "<first>Rev. Josiah</first>"),
    "living not private": lambda d: edit(d / "tree/tree.gramps.xml", ' id="I0004" priv="1"', ' id="I0004"'),
    "living named where shown": lambda d: edit(d / "notes/NEXT-STEPS.md", "Next:", "Ask Laura Ashgrove. Next:"),
    "missing proof file": lambda d: (d / "research/proofs/quennell-arrival.md").unlink(),
    "unknown person in a proof": lambda d: edit(d / "research/proofs/quennell-arrival.md", "[I0015]", "[I0999]"),
    "gzipped tree": lambda d: (d / "tree/tree.gramps.xml").write_bytes(
        gzip.compress((d / "tree/tree.gramps.xml").read_bytes())),
    "bad manifest": lambda d: edit(d / "family.json", '"family"', '"familly"'),
    "newer format": lambda d: edit(d / "family.json", '"format": "1.0"', '"format": "2.0"'),
    "bad changeset": lambda d: edit(next((d / "changes").glob("*.json")), '"batch"', '"name"'),
    "orphan citation": lambda d: edit(d / "tree/tree.gramps.xml", "  <citations>\n",
                                      '  <citations>\n    <citation handle="_cx" change="1" id="C9999"><page>x</page>'
                                      '<confidence>2</confidence><sourceref hlink="_s0001"/></citation>\n'),
}


def _uncite(d):
    f = d / "tree/tree.gramps.xml"
    s = f.read_text(encoding="utf-8")
    s = re.sub(r"(<description>In 1930 he kept[^<]*</description>)\s*<citationref hlink=\"[^\"]+\"/>", r"\1", s)
    f.write_text(s, encoding="utf-8")


@pytest.mark.parametrize("fault", sorted(FAULTS))
def test_conformance_catches(fault, tmp_path):
    d = tmp_path / "repo"
    shutil.copytree(SAMPLE, d)
    FAULTS[fault](d)
    code, out = conform(d)
    assert code != 0, f"{fault} was not caught:\n{out}"


def test_create_makes_a_repo_the_reader_finds(tmp_path):
    import json

    from whencebook import DataRepo, create, schema
    import jsonschema
    d = create(tmp_path / "new", {"family": "Ashgrove"})
    assert (d / ".gitignore").exists() and (d / "research" / "proofs").is_dir() and (d / "changes").is_dir()
    m = json.loads((d / "family.json").read_text(encoding="utf-8"))
    jsonschema.validate(m, schema("manifest"))
    assert m["family"] == "Ashgrove" and DataRepo.find(d).root == d
    with pytest.raises(FileExistsError):
        create(d)


def new(*args):
    env = {**os.environ, "PYTHONPATH": str(ROOT / "src")}
    return subprocess.run([sys.executable, "-c", "from whencebook.create import main; main()", *map(str, args)],
                          capture_output=True, text=True, env=env)


def test_new_takes_a_gramps_export(tmp_path):
    """A gzipped export becomes a data repo; one with no Home Person needs to be told who it's about."""
    xml = (SAMPLE / "tree" / "tree.gramps.xml").read_text(encoding="utf-8")
    export = tmp_path / "e.gramps"
    export.write_bytes(gzip.compress(xml.encode()))
    assert new(tmp_path / "a", export).returncode == 0
    assert (tmp_path / "a/tree/tree.gramps.xml").read_text(encoding="utf-8") == xml

    export.write_text(re.sub(r"<people home=\"[^\"]+\"", "<people", xml), encoding="utf-8")
    r = new(tmp_path / "b", export)
    assert r.returncode != 0 and "--home" in r.stderr and not (tmp_path / "b").exists()
    assert new(tmp_path / "b", export, "--home", "Nora Ashgrove").returncode == 0
    tree = DataRepo.find(tmp_path / "b").tree()
    assert tree.people[tree.home].name == "Nora Ashgrove"

    export.write_text("not a tree", encoding="utf-8")
    assert "isn't a Gramps XML export" in new(tmp_path / "c", export).stderr
