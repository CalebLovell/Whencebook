"""Fixtures for the conformance tests: the data repo ($FAMILY_DATA or the nearest above the working directory)."""

import pytest

from whencebook import DataRepo, profile


@pytest.fixture(scope="session")
def repo():
    return DataRepo.find()


@pytest.fixture(scope="session")
def manifest(repo):
    return repo.manifest


@pytest.fixture(scope="session")
def prof():
    return profile()


@pytest.fixture(scope="session")
def tree(repo):
    if not repo.tree_file.exists():
        pytest.fail(f"no tree at {repo.tree_file}", pytrace=False)
    return repo.tree()
