"""Conformance tests: does a data repo follow the format? Run on any data repo:

    python -m whencebook.conformance [DATA_ROOT]

They read only the data repo, profile.json and the schemas. A failing test lists every offender.
"""

import os
import sys
from pathlib import Path


def run(data_root=None, extra=()):
    import pytest

    if data_root is not None:
        os.environ["FAMILY_DATA"] = str(Path(data_root).resolve())
    here = Path(__file__).resolve().parent
    return pytest.main([str(here), "-q", "-p", "no:cacheprovider", "--import-mode=importlib", "--rootdir", str(here), *extra])


def main():
    args = sys.argv[1:]
    root = args.pop(0) if args and not args[0].startswith("-") else None
    sys.exit(run(root, args))
