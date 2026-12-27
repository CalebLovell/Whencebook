"""Living people stay private: marked Private in the tree, and never named in what readers show
(the layout's "shown" folders). Folders outside those (private/, changes/, archive/) may name them."""

import re
from datetime import date

from whencebook.testing import report

TEXT = {".md", ".json", ".txt", ".tsv"}
LIFESPAN = 100  # Gramps's "probably alive" uses 110; anyone born in the last 100 years with no death is checked


def test_the_probably_living_are_private(tree, prof):
    born_after = date.today().year - LIFESPAN
    problems = []
    for p in tree.people.values():
        b = p.first(*prof["events"]["birth"])
        if p.private or not b or not b.date[:4].isdigit() or int(b.date[:4]) < born_after:
            continue
        if not p.first(*prof["events"]["death"]):
            problems.append(f"{p.id} {p.name} (born {b.date[:4]}, no death)")
    report(problems, "people born in the last 100 years with no death who aren't marked Private")


def test_no_living_name_where_it_is_shown(tree, manifest, repo, prof):
    """A shared name the records use for someone else goes in the manifest's "not_living", with why."""
    others = {p.name for p in tree.people.values() if not p.private}
    allowed = set(manifest.get("not_living", {})) | others
    names = {p.name for p in tree.people.values()
             if p.private and p.handle != tree.home and len(p.name.split()) >= 2} - allowed
    if not names:
        return
    # A match counts only as the whole name: not inside a longer one ("Mary Ann Ashgrove" isn't "Ann Ashgrove").
    pat = re.compile(r"(?<![\w'])(?<![A-Z][a-z]\s)("
                     + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")(?![\w'])")
    problems = []
    for d in prof["layout"]["shown"]:
        for f in sorted((repo.root / d).rglob("*")):
            if f.is_file() and f.suffix in TEXT:
                for m in set(pat.findall(f.read_text(encoding="utf-8", errors="ignore"))):
                    problems.append(f"{f.relative_to(repo.root).as_posix()}: {m}")
    report(problems, "living people named where readers show them (move the file to private/, or name them by relation)")
