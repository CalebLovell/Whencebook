"""What the tree points at is there, and what the repo holds can be pushed."""

import re
import subprocess

from whencebook.testing import report


def test_every_linked_file_exists(tree, repo):
    problems = [f"{p.id} {p.name}: {m}" for p in tree.people.values() for m in p.media
                if not (repo.root / m).exists()]
    report(problems, "media files the tree links to that aren't in the data repo")


def test_ids_in_proofs_are_people_in_the_tree(tree, repo, prof):
    """Proofs name people as [I0123]; readers make those links, so each must exist."""
    ident = re.compile(prof["proof_id"])
    problems = []
    for f in sorted(repo.path("proofs").glob("*.md")):
        for pid in sorted(set(ident.findall(f.read_text(encoding="utf-8")))):
            if pid not in tree.by_id:
                problems.append(f"{f.name}: [{pid}]")
    report(problems, "person IDs in proofs that aren't in the tree")


def test_no_file_too_big_for_github(repo, prof):
    out = subprocess.run(["git", "ls-files", "-s"], cwd=repo.root, capture_output=True, text=True).stdout
    problems = []
    for line in out.splitlines():
        path = line.split("\t", 1)[1]
        f = repo.root / path
        if f.is_file() and f.stat().st_size > prof["max_file_bytes"]:
            problems.append(f"{path} ({f.stat().st_size // 1_000_000} MB)")
    report(problems, "tracked files over GitHub's 100 MB limit")
