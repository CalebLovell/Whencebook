"""The tree follows the profile: types, attributes, grades, tags, note types, citations on every event."""

import re

from whencebook.testing import report


def test_titles_are_not_in_first_names(tree, prof):
    title = re.compile(prof["title_in_first_name"])
    report([f"{p.id} {p.name!r}" for p in tree.people.values() if title.match(p.name)], "titles in first names")


def test_attributes_and_grades(tree, prof):
    known = set(prof["attributes"]["grades"]) | set(prof["attributes"]["bookkeeping"])
    grades = set(prof["grade_values"])
    problems = []
    for p in tree.people.values():
        for k, v in p.attributes.items():
            if k not in known:
                problems.append(f"{p.id} unknown attribute {k}")
            elif k in prof["attributes"]["grades"] and v not in grades:
                problems.append(f"{p.id} {k}={v} is not a proof level")
    report(problems, "attribute problems")


def test_event_types_sit_on_the_right_object(tree, prof):
    person = set(prof["events"]["person"]) | set(prof["events"]["custom"])
    family = set(prof["events"]["family"])
    problems = []
    for p in tree.people.values():
        for e in p.events + p.other_events:
            if e.type in family:
                problems.append(f"{p.id} family event {e.type} {e.id} on a person")
            elif e.type not in person:
                problems.append(f"{p.id} {e.type} {e.id} is not a profile event type")
    for f in tree.families.values():
        for e in f.events:
            if e.type not in family:
                problems.append(f"{f.id} person event {e.type} {e.id} on a family")
    report(problems, "event type problems")


def test_every_event_is_cited(tree):
    used = {e.handle for p in tree.people.values() for e in p.events + p.other_events}
    used |= {e.handle for f in tree.families.values() for e in f.events}
    report([e.id for h, e in tree.events.items() if h in used and not e.citations], "events with no citation")


def test_citation_pages_carry_no_grade_words(tree, prof):
    words = re.compile(prof["grade_words_in_page"])
    ns = tree.ns
    report([c.get("id") for c in tree.citations.values() if words.match(c.findtext("g:page", "", ns))],
           "citation pages starting with a grade word")


def test_tags_are_in_the_profile(tree, prof):
    report(sorted(set(tree.tags.values()) - set(prof["tags"])), "tags not in the profile")


def test_note_types_and_dates(tree, prof):
    dated = re.compile(prof["notes"]["date_prefix"])
    problems = []
    for kind, text, nid in tree.notes.values():
        if kind in prof["notes"]["dated"]:
            if not dated.match(text):
                problems.append(f"{nid} {kind} note doesn't start with its date")
        elif kind not in prof["notes"]["gramps"]:
            problems.append(f"{nid} note type {kind} not in the profile")
    report(problems, "note problems")


def test_no_orphan_citations(tree):
    """Removing events or merging people must not leave citations behind."""
    used = tree.referenced_citations()
    report(sorted(c.get("id") for h, c in tree.citations.items() if h not in used), "citations nothing refers to")
