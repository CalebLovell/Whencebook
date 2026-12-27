"""A family data repo: where it is, its manifest, and the paths the format fixes (SPEC.md, "Layout")."""

import json
import os
from dataclasses import dataclass
from pathlib import Path

from .profile import profile

ENV = "FAMILY_DATA"


class NotADataRepo(Exception):
    pass


@dataclass
class DataRepo:
    root: Path

    @classmethod
    def find(cls, start=None):
        """The data repo named by `start`, else $FAMILY_DATA, else the nearest folder above the working directory
        that holds a manifest."""
        manifest = profile()["layout"]["manifest"]
        if start is None and os.environ.get(ENV):
            start = os.environ[ENV]
        if start is not None:
            root = Path(start).resolve()
            if not (root / manifest).is_file():
                raise NotADataRepo(f"{root} has no {manifest}")
            return cls(root)
        here = Path.cwd().resolve()
        for d in (here, *here.parents):
            if (d / manifest).is_file():
                return cls(d)
        raise NotADataRepo(f"no {manifest} in {here} or above it; pass a path or set {ENV}")

    def path(self, part):
        """A layout path (profile.json "layout"), absolute."""
        return self.root / profile()["layout"][part]

    @property
    def manifest(self):
        return json.loads(self.path("manifest").read_text(encoding="utf-8"))

    @property
    def tree_file(self):
        return self.path("tree")

    @property
    def home_countries(self):
        return set(self.manifest["home"]["countries"])

    def tree(self):
        from .tree import load

        return load(self.tree_file)
