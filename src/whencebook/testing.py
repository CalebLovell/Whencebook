"""Shared by the conformance tests and by any tool's own data tests."""

import pytest


def report(problems, what):
    """Fail with every offender listed, so one run shows the whole backlog."""
    if problems:
        lines = "\n".join(f"  {p}" for p in problems[:200])
        more = f"\n  ... and {len(problems) - 200} more" if len(problems) > 200 else ""
        pytest.fail(f"{len(problems)} {what}:\n{lines}{more}", pytrace=False)
