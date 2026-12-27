"""The format profile (profile.json) and its version."""

import json
from functools import cache
from importlib.resources import files

VERSION = "1.1.0"


@cache
def profile():
    return json.loads(files(__package__).joinpath("profile.json").read_text(encoding="utf-8"))


def schema(name):
    return json.loads(files(__package__).joinpath("schemas", f"{name}.schema.json").read_text(encoding="utf-8"))


def compatible(version, supported=VERSION):
    """A data repo at `version` can be read by code written for `supported`: same major, not newer minor."""
    a = [int(x) for x in str(version).split(".")[:2]] + [0]
    b = [int(x) for x in supported.split(".")[:2]] + [0]
    return a[0] == b[0] and a[1] <= b[1]
