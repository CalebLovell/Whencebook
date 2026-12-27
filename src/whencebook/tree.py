"""Read a Whencebook tree (Gramps XML, SPEC.md) into plain Python objects, and work out its lines.

Read-only and Gramps-free: any tool or test shares this one reading of the tree.

    from whencebook import DataRepo
    tree = DataRepo.find().tree()
    for gen, person in tree.walk("I0001"): ...
"""

import gzip
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

from .profile import profile

NOT_BLOOD = set(profile()["child_relations"]["not_blood"])


@dataclass
class Event:
    handle: str
    id: str
    type: str
    date: str  # ISO-ish start of the date, "" if none
    place: str  # place handle, "" if none
    description: str
    citations: list


@dataclass
class Person:
    handle: str
    id: str
    name: str
    private: bool
    tags: list
    attributes: dict
    notes: list  # (type, text, note handle)
    events: list  # primary-role Event objects
    other_events: list  # events where the person has another role
    media: list  # media file paths (relative to the repo root)
    childof: list  # family handles, main first
    parentin: list  # family handles

    @property
    def grade(self):
        return self.attributes.get("Ancestor proof", "-")

    def first(self, *types):
        return next((e for e in self.events if e.type in types), None)

    def notes_of(self, kind):
        return [n for n in self.notes if n[0] == kind]


@dataclass
class Family:
    handle: str
    id: str
    father: str
    mother: str
    children: list  # (child handle, frel, mrel)
    events: list


@dataclass
class Place:
    handle: str
    id: str
    name: str
    type: str
    parent: str  # handle of the enclosing place, "" at the top


@dataclass
class Tree:
    people: dict
    families: dict
    events: dict
    places: dict
    notes: dict  # handle -> (type, text, id)
    citations: dict  # handle -> element
    tags: dict  # handle -> name
    home: str  # handle of the Home Person
    xml: ET.Element = field(repr=False)
    ns: dict = field(repr=False)
    by_id: dict = field(default_factory=dict)

    end_stops = ("Immigrant",)  # a line's walk stops above these (a Brick wall has no parents to walk to)

    def __post_init__(self):
        self.by_id = {p.id: p for p in self.people.values()}

    # ---- relations ----
    def parents(self, p):
        """Main parents by blood links (the first family the person is a child of)."""
        if not p.childof:
            return []
        fam = self.families[p.childof[0]]
        ref = next((c for c in fam.children if c[0] == p.handle), None)
        out = []
        for h, rel in ((fam.father, ref[1] if ref else "Birth"), (fam.mother, ref[2] if ref else "Birth")):
            if h and (rel or "Birth") not in NOT_BLOOD:
                out.append(self.people[h])
        return out

    def children(self, p):
        return [self.people[c[0]] for f in p.parentin for c in self.families[f].children]

    def country(self, place_handle):
        """Name of the top-level place enclosing a place, or "" if none."""
        seen = set()
        while place_handle and place_handle in self.places and place_handle not in seen:
            seen.add(place_handle)
            pl = self.places[place_handle]
            if not pl.parent:
                return pl.name
            place_handle = pl.parent
        return ""

    def birth_country(self, p):
        b = p.first("Birth", "Baptism", "Christening")
        return self.country(b.place) if b and b.place else ""

    # ---- lines ----
    def walk(self, head_id):
        """[(generation, person)] up from a line's head by main blood parents, each person once, stopping at an
        Immigrant: the people of one line (SPEC.md, "Lines")."""
        out, seen, gen, level = [], set(), [self.by_id[head_id]], 0
        while gen:
            nxt = []
            for p in sorted({p.handle: p for p in gen}.values(), key=lambda p: p.id):
                if p.handle in seen:
                    continue
                seen.add(p.handle)
                out.append((level, p))
                if not set(self.end_stops) & set(p.tags):
                    nxt.extend(self.parents(p))
            gen, level = nxt, level + 1
        return out

    def _link(self, fam, child, role):
        ref = next((c for c in fam.children if c[0] == child), None)
        return (ref[1] if role == "father" else ref[2]) if ref else "Birth"

    def _blood_parents(self, p):
        """Blood parents, from the first family where the person is someone's blood child."""
        for fh in p.childof:
            fam = self.families[fh]
            ups = [self.people[h] for h, role in ((fam.father, "father"), (fam.mother, "mother"))
                   if h and self._link(fam, p.handle, role) not in NOT_BLOOD]
            if ups:
                return ups
        return []

    def line_heads(self):
        """The people each line starts at, worked out as the website does (SPEC.md, "Lines"):
        the Home Person's parents' parents' parents by blood; for a parent with more than one set of
        parents (adopted), the parents of each set; plus any step- or adoptive parent of a grandparent. Where
        nobody is known above a grandparent, or above a parent, the line starts at them: the oldest known person."""
        home = self.people.get(self.home)
        if home is None or not home.childof:
            return []
        fam = self.families[home.childof[0]]
        heads, seen = [], set()

        def add(p):
            if p.handle not in seen:
                seen.add(p.handle)
                heads.append(p)

        def roots_above(grandparents):
            for gp in grandparents:
                for up in self._blood_parents(gp) or [gp]:
                    add(up)
                for fh in gp.childof:
                    f = self.families[fh]
                    for h, role in ((f.father, "father"), (f.mother, "mother")):
                        if h and self._link(f, gp.handle, role) in NOT_BLOOD:
                            add(self.people[h])

        for h in (fam.father, fam.mother):
            if not h:
                continue
            parent = self.people[h]
            couples = [self.families[fh] for fh in parent.childof]
            known = [[self.people[x] for x in (f.father, f.mother) if x] for f in couples]
            if not any(known):
                add(parent)
            for grandparents in known:
                roots_above(grandparents)
        return heads

    def lines(self):
        """{head id: [(generation, person)]} for every line."""
        return {h.id: self.walk(h.id) for h in self.line_heads()}

    def direct_ancestors(self):
        """Every person on any line, each once."""
        out = {}
        for rows in self.lines().values():
            for _, p in rows:
                out.setdefault(p.handle, p)
        return list(out.values())

    def referenced_citations(self):
        """Handles of every citation something in the tree points at."""
        refs = set()
        for el in self.xml.iter():
            if el.tag.endswith("citationref"):
                refs.add(el.get("hlink"))
        return refs


def _date(el, ns):
    for tag in ("dateval", "daterange", "datespan", "datestr"):
        d = el.find(f"g:{tag}", ns)
        if d is not None:
            return d.get("val") or d.get("start") or ""
    return ""


def load(path):
    """Read a Gramps XML export (gzipped or plain)."""
    return parse(Path(path).read_bytes())


def parse(raw):
    """The same, from the file's bytes."""
    root = ET.fromstring(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
    ns = {"g": root.tag[1:].split("}")[0]}
    q = lambda el, p: el.findall(p, ns)

    tags = {t.get("handle"): t.get("name") for t in q(root, "g:tags/g:tag")}
    notes = {n.get("handle"): (n.get("type"), n.findtext("g:text", "", ns) or "", n.get("id"))
             for n in q(root, "g:notes/g:note")}
    media = {m.get("handle"): m.find("g:file", ns).get("src") for m in q(root, "g:objects/g:object")}
    events = {}
    for e in q(root, "g:events/g:event"):
        pl = e.find("g:place", ns)
        events[e.get("handle")] = Event(e.get("handle"), e.get("id"), e.findtext("g:type", "", ns), _date(e, ns),
                                        pl.get("hlink") if pl is not None else "",
                                        e.findtext("g:description", "", ns) or "",
                                        [c.get("hlink") for c in q(e, "g:citationref")])
    places = {}
    for p in q(root, "g:places/g:placeobj"):
        ref = p.find("g:placeref", ns)
        nm = p.find("g:pname", ns)
        places[p.get("handle")] = Place(p.get("handle"), p.get("id"), nm.get("value") if nm is not None else "",
                                        p.get("type", ""), ref.get("hlink") if ref is not None else "")
    families = {}
    for f in q(root, "g:families/g:family"):
        fa, mo = f.find("g:father", ns), f.find("g:mother", ns)
        families[f.get("handle")] = Family(
            f.get("handle"), f.get("id"), fa.get("hlink") if fa is not None else "",
            mo.get("hlink") if mo is not None else "",
            [(c.get("hlink"), c.get("frel") or "Birth", c.get("mrel") or "Birth") for c in q(f, "g:childref")],
            [events[r.get("hlink")] for r in q(f, "g:eventref") if r.get("hlink") in events])
    people = {}
    for p in q(root, "g:people/g:person"):
        n = p.find("g:name", ns)
        name = f"{n.findtext('g:first', '', ns)} {n.findtext('g:surname', '', ns)}".strip() if n is not None else "?"
        refs = q(p, "g:eventref")
        people[p.get("handle")] = Person(
            p.get("handle"), p.get("id"), name, p.get("priv") == "1",
            [tags[t.get("hlink")] for t in q(p, "g:tagref")],
            {a.get("type"): a.get("value") for a in q(p, "g:attribute")},
            [(notes[r.get("hlink")][0], notes[r.get("hlink")][1], r.get("hlink"))
             for r in q(p, "g:noteref") if r.get("hlink") in notes],
            [events[r.get("hlink")] for r in refs if r.get("role", "Primary") == "Primary" and r.get("hlink") in events],
            [events[r.get("hlink")] for r in refs if r.get("role", "Primary") != "Primary" and r.get("hlink") in events],
            [media[o.get("hlink")] for o in q(p, "g:objref") if o.get("hlink") in media],
            [c.get("hlink") for c in q(p, "g:childof")],
            [c.get("hlink") for c in q(p, "g:parentin")])
    citations = {c.get("handle"): c for c in q(root, "g:citations/g:citation")}
    home = root.find("g:people", ns).get("home", "")
    return Tree(people, families, events, places, notes, citations, tags, home, root, ns)
