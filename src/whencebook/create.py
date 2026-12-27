"""Make a new, empty data repo from the template: the layout's folders, a manifest and a .gitignore."""

import json
import re
import shutil
from importlib import resources
from pathlib import Path

from .profile import VERSION, profile
from .tree import parse

KEEP = ("changes", "proofs", "logs", "history", "notes", "private", "work")


def template_dir():
    return Path(str(resources.files(__package__).joinpath("template")))


def create(dest, manifest=None):
    """Create the repo at `dest` (which must be missing or empty) and return its path. `manifest` is merged into the
    template's family.json, one level deep (so {"home": {...}} replaces the home block)."""
    dest = Path(dest)
    if dest.exists() and any(dest.iterdir()):
        raise FileExistsError(f"{dest} is not empty")
    shutil.copytree(template_dir(), dest, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("__pycache__"))
    (dest / "dot-gitignore").rename(dest / ".gitignore")
    layout = profile()["layout"]
    for key in KEEP:
        d = dest / layout[key]
        d.mkdir(parents=True, exist_ok=True)
        if key != "work" and not any(d.iterdir()):
            (d / ".gitkeep").write_text("")
    (dest / "tree").mkdir(exist_ok=True)
    m = json.loads((dest / "family.json").read_text(encoding="utf-8"))
    m.update(manifest or {})
    m["format"] = VERSION
    (dest / "family.json").write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return dest


def _with_home(raw, who, fail):
    """The tree with its Home Person set to `who`. Lines are worked out from the Home Person, so there must be one."""
    tree = parse(raw)
    if who is None:
        if tree.home not in tree.people:
            fail("this tree has no Home Person: say who it's about with --home \"Their Name\"")
        return raw
    found = [p for p in tree.people.values() if who in (p.id, p.name)]
    if len(found) != 1:
        fail(f"{len(found) or 'no'} people are {who!r}: use a Gramps ID" + "".join(f"\n  {p.id} {p.name}" for p in found))
    return re.sub(rb"<people\b[^>]*>", b'<people home="%s">' % found[0].handle.encode(), raw, count=1)


def main():
    """`whencebook-new <folder> <tree.gramps>`: a new data repo holding a tree exported from Gramps."""
    import argparse
    import gzip

    p = argparse.ArgumentParser(prog="whencebook-new", description=main.__doc__)
    p.add_argument("folder", type=Path)
    p.add_argument("tree", type=Path, help="a Gramps XML export (.gramps)")
    p.add_argument("--home", help="who the tree is about, by name or Gramps ID, if Gramps has no Home Person set")
    p.add_argument("--family", default="", help="the family's name, for the website")
    args = p.parse_args()
    try:
        raw = args.tree.read_bytes()
        raw = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
        if b"gramps-project.org/xml/" not in raw[:2000]:
            p.error(f"{args.tree} isn't a Gramps XML export (in Gramps: Family Trees > Export > Gramps XML)")
        raw = _with_home(raw, args.home, p.error)
        d = create(args.folder, {"family": args.family})
    except OSError as e:
        p.error(str(e))
    (d / profile()["layout"]["tree"]).write_bytes(raw)
    (d / "tree" / "README.md").unlink()
    print(f"Made {d}")
