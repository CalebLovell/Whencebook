"""Write examples/sample-family/: a made-up family in the format, for tests and demos.

Everyone in it is invented. It covers what the format and the website must handle: living people (Private), four lines
from the great-grandparents, immigrants with their proof grades, a brick wall in the colonial era, a doubtful link,
a link still to prove, an open end, life events written as dated sentences, proofs, a log, To Do notes, a changeset
and a history chapter.

    python tools/make_sample.py            # rewrites examples/sample-family (deterministic)
"""

import hashlib
import json
import shutil
from pathlib import Path
from xml.sax.saxutils import escape as _escape


def escape(text):
    """As Gramps writes text: &, <, > and the double quote."""
    return _escape(text, {'"': "&quot;"})


def quoteattr(text):
    return f'"{escape(text)}"'

OUT = Path(__file__).resolve().parent.parent / "examples" / "sample-family"
NS = "http://gramps-project.org/xml/1.7.2/"
CHANGE = "1767225600"  # 2026-01-01, fixed so the file is the same on every run
DAY = "2026-01-10"


class Sample:
    def __init__(self):
        self.n = {}
        self.tags, self.events, self.people, self.families = {}, [], {}, []
        self.citations, self.sources, self.places, self.objects, self.notes = [], {}, {}, [], []
        self.home = None

    def _id(self, prefix):
        self.n[prefix] = self.n.get(prefix, 0) + 1
        k = self.n[prefix]
        return f"_{prefix.lower()}{k:04}", f"{prefix}{k:04}"

    # ---- building blocks ----
    def tag(self, name, color):
        self.tags[name] = (self._id("T")[0], color)

    def place(self, *path):
        """Find or make a place by its hierarchy, top first: place(("USA","Country"), ("Ohio","State"), ...)."""
        parent = None
        for name, ptype, *coord in path:
            key = (name, parent)
            if key not in self.places:
                h, i = self._id("P")
                self.places[key] = dict(handle=h, id=i, name=name, type=ptype, parent=parent,
                                        coord=coord[0] if coord else None)
            parent = self.places[key]["handle"]
        return parent

    def source(self, title, author="", pubinfo=""):
        if title not in self.sources:
            h, i = self._id("S")
            self.sources[title] = dict(handle=h, id=i, title=title, author=author, pubinfo=pubinfo)
        return self.sources[title]["handle"]

    def cite(self, source, page, confidence):
        h, i = self._id("C")
        self.citations.append(dict(handle=h, id=i, source=self.source(source), page=page, confidence=confidence))
        return h

    def note(self, kind, text):
        h, i = self._id("N")
        self.notes.append(dict(handle=h, id=i, type=kind, text=text))
        return h

    def event(self, etype, date, place, desc, cites):
        h, i = self._id("E")
        self.events.append(dict(handle=h, id=i, type=etype, date=date, place=place, desc=desc, cites=cites))
        return h

    def media(self, src, mime, desc):
        h, i = self._id("O")
        self.objects.append(dict(handle=h, id=i, src=src, mime=mime, desc=desc))
        return h

    def person(self, first, surname, gender, private=False, home=False):
        h, i = self._id("I")
        self.people[h] = dict(handle=h, id=i, first=first, surname=surname, gender=gender, private=private,
                              events=[], objs=[], attrs=[], childof=[], parentin=[], notes=[], tags=[])
        if home:
            self.home = h
        return h

    def add(self, person, etype, date, place, desc, cites):
        e = self.event(etype, date, place, desc, cites)
        self.people[person]["events"].append((e, "Primary"))
        return e

    def grade(self, person, attr, value, cites=()):
        self.people[person]["attrs"].append((attr, value, list(cites)))

    def family(self, father, mother, children, marriage=None, rel=None):
        h, i = self._id("F")
        events = []
        if marriage:
            events.append(self.event("Marriage", *marriage))
        self.families.append(dict(handle=h, id=i, father=father, mother=mother, events=events,
                                  children=[(c, rel or ("Birth", "Birth")) for c in children]))
        for p in (father, mother):
            if p:
                self.people[p]["parentin"].append(h)
        for c in children:
            self.people[c]["childof"].append(h)
        return h

    def tagged(self, person, *names):
        self.people[person]["tags"].extend(names)

    def noted(self, person, kind, text):
        self.people[person]["notes"].append(self.note(kind, f"{DAY}: {text}"))

    # ---- XML ----
    def xml(self):
        o = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<!DOCTYPE database PUBLIC "-//Gramps//DTD Gramps XML 1.7.2//EN"',
             '"http://gramps-project.org/xml/1.7.2/grampsxml.dtd">',
             f'<database xmlns="{NS}">',
             '  <header>', '    <created date="2026-01-01" version="whencebook sample"/>',
             '    <researcher>', '    </researcher>', '    <mediapath>.</mediapath>', '  </header>', '  <tags>']
        for name, (h, color) in self.tags.items():
            o.append(f'    <tag handle="{h}" change="{CHANGE}" name={quoteattr(name)} color="{color}" priority="0"/>')
        o += ['  </tags>', '  <events>']
        for e in self.events:
            o.append(f'    <event handle="{e["handle"]}" change="{CHANGE}" id="{e["id"]}">')
            o.append(f'      <type>{escape(e["type"])}</type>')
            if e["date"]:
                d = e["date"]
                if d.startswith(("about ", "before ", "after ")):
                    kind, val = d.split(" ", 1)
                    o.append(f'      <dateval val="{val}" type="{kind}"/>')
                else:
                    o.append(f'      <dateval val="{d}"/>')
            if e["place"]:
                o.append(f'      <place hlink="{e["place"]}"/>')
            if e["desc"]:
                o.append(f'      <description>{escape(e["desc"])}</description>')
            o += [f'      <citationref hlink="{c}"/>' for c in e["cites"]]
            o.append('    </event>')
        o += ['  </events>', f'  <people home="{self.home}">']
        tag_h = {n: h for n, (h, _) in self.tags.items()}
        for p in self.people.values():
            priv = ' priv="1"' if p["private"] else ""
            o.append(f'    <person handle="{p["handle"]}" change="{CHANGE}" id="{p["id"]}"{priv}>')
            o.append(f'      <gender>{p["gender"]}</gender>')
            o.append('      <name type="Birth Name">')
            o.append(f'        <first>{escape(p["first"])}</first>')
            o.append(f'        <surname>{escape(p["surname"])}</surname>')
            o.append('      </name>')
            o += [f'      <eventref hlink="{e}" role="{r}"/>' for e, r in p["events"]]
            o += [f'      <objref hlink="{m}"/>' for m in p["objs"]]
            for attr, value, cites in p["attrs"]:
                if cites:
                    o.append(f'      <attribute type={quoteattr(attr)} value={quoteattr(value)}>')
                    o += [f'        <citationref hlink="{c}"/>' for c in cites]
                    o.append('      </attribute>')
                else:
                    o.append(f'      <attribute type={quoteattr(attr)} value={quoteattr(value)}/>')
            o += [f'      <childof hlink="{f}"/>' for f in p["childof"]]
            o += [f'      <parentin hlink="{f}"/>' for f in p["parentin"]]
            o += [f'      <noteref hlink="{n}"/>' for n in p["notes"]]
            o += [f'      <tagref hlink="{tag_h[t]}"/>' for t in p["tags"]]
            o.append('    </person>')
        o += ['  </people>', '  <families>']
        for f in self.families:
            o.append(f'    <family handle="{f["handle"]}" change="{CHANGE}" id="{f["id"]}">')
            o.append('      <rel type="Married"/>')
            if f["father"]:
                o.append(f'      <father hlink="{f["father"]}"/>')
            if f["mother"]:
                o.append(f'      <mother hlink="{f["mother"]}"/>')
            o += [f'      <eventref hlink="{e}" role="Family"/>' for e in f["events"]]
            for c, (frel, mrel) in f["children"]:
                rels = (f' mrel="{mrel}"' if mrel != "Birth" else "") + (f' frel="{frel}"' if frel != "Birth" else "")
                o.append(f'      <childref hlink="{c}"{rels}/>')
            o.append('    </family>')
        o += ['  </families>', '  <citations>']
        for c in self.citations:
            o.append(f'    <citation handle="{c["handle"]}" change="{CHANGE}" id="{c["id"]}">')
            o.append(f'      <page>{escape(c["page"])}</page>')
            o.append(f'      <confidence>{c["confidence"]}</confidence>')
            o.append(f'      <sourceref hlink="{c["source"]}"/>')
            o.append('    </citation>')
        o += ['  </citations>', '  <sources>']
        for s in self.sources.values():
            o.append(f'    <source handle="{s["handle"]}" change="{CHANGE}" id="{s["id"]}">')
            o.append(f'      <stitle>{escape(s["title"])}</stitle>')
            if s["author"]:
                o.append(f'      <sauthor>{escape(s["author"])}</sauthor>')
            if s["pubinfo"]:
                o.append(f'      <spubinfo>{escape(s["pubinfo"])}</spubinfo>')
            o.append('    </source>')
        o += ['  </sources>', '  <places>']
        by_handle = {p["handle"]: p for p in self.places.values()}

        def title(p):
            parts = []
            while p:
                parts.append(p["name"])
                p = by_handle.get(p["parent"])
            return ", ".join(parts)

        for p in self.places.values():
            o.append(f'    <placeobj handle="{p["handle"]}" change="{CHANGE}" id="{p["id"]}" type="{p["type"]}">')
            o.append(f'      <ptitle>{escape(title(p))}</ptitle>')
            o.append(f'      <pname value={quoteattr(p["name"])}/>')
            if p["coord"]:
                o.append(f'      <coord long="{p["coord"][1]}" lat="{p["coord"][0]}"/>')
            if p["parent"]:
                o.append(f'      <placeref hlink="{p["parent"]}"/>')
            o.append('    </placeobj>')
        o += ['  </places>', '  <objects>']
        for m in self.objects:
            o.append(f'    <object handle="{m["handle"]}" change="{CHANGE}" id="{m["id"]}">')
            slug = m["src"].rsplit("/", 1)[-1][:-3]
            check = hashlib.md5(PROOFS[slug].encode("utf-8")).hexdigest() if slug in PROOFS else ""
            check = f' checksum="{check}"' if check else ""
            o.append(f'      <file src={quoteattr(m["src"])} mime="{m["mime"]}"{check} description={quoteattr(m["desc"])}/>')
            o.append('    </object>')
        o += ['  </objects>', '  <notes>']
        for n in self.notes:
            o.append(f'    <note handle="{n["handle"]}" change="{CHANGE}" id="{n["id"]}" type={quoteattr(n["type"])}>')
            o.append(f'      <text>{escape(n["text"])}</text>')
            o.append('    </note>')
        o += ['  </notes>', '</database>', '']
        return "\n".join(o)


def build():
    s = Sample()
    for name, color in (("Immigrant", "#1E8449"), ("Brick wall", "#717D7E"), ("Life story", "#2E86C1"),
                        ("Review", "#E67E22"), ("Date conflict", "#C0392B")):
        s.tag(name, color)

    usa = ("USA", "Country", (39.8, -98.6))
    ohio = (*(usa,), ("Ohio", "State", (40.4, -82.8)))
    millbrook = s.place(*ohio, ("Albion County", "County", (40.1, -82.2)), ("Millbrook", "City", (40.12, -82.25)))
    ridgeway = s.place(*ohio, ("Albion County", "County"), ("Ridgeway", "City", (40.2, -82.1)))
    cedar = s.place(usa, ("Pennsylvania", "State", (40.9, -77.8)), ("Harlow County", "County", (40.5, -78.0)),
                    ("Cedar Ford", "City", (40.52, -78.05)))
    harlow = s.place(usa, ("Pennsylvania", "State"), ("Harlow County", "County"))
    colony = s.place(("Colony of Pennsylvania", "Country"), ("Harlow County", "County"))
    kestrel = s.place(("England", "Country", (52.4, -1.5)), ("Kestrel", "City", (50.4, -4.9)))
    larkspur = s.place(("Germany", "Country", (51.2, 10.4)), ("Larkspur", "City", (50.1, 8.7)))
    sweden = s.place(("Sweden", "Country", (60.1, 18.6)))
    norway = s.place(("Norway", "Country", (60.5, 8.5)))
    port = s.place(usa, ("New York", "State", (42.9, -75.5)), ("New York", "City", (40.71, -74.0)))

    old = "Earlier family trees"
    census = "United States Census, population schedules"
    deaths = "Albion County, Ohio, Death Register"
    pa = "Harlow County, Pennsylvania, Will Books"
    ships = "New York, Passenger Arrival Lists"
    church = "Millbrook Presbyterian Church Register"

    def c_old():
        return s.cite(old, "Carried over from an earlier family tree with no source.", 0)

    # ---- the living: Private ----
    nora = s.person("Nora", "Ashgrove", "F", private=True, home=True)
    s.add(nora, "Birth", "1990-05-14", millbrook, "", [s.cite(old, "Family knowledge.", 0)])
    daniel = s.person("Daniel", "Ashgrove", "M", private=True)
    s.add(daniel, "Birth", "1958-03-02", millbrook, "", [s.cite(old, "Family knowledge.", 0)])
    ruth = s.person("Ruth", "Penhallow", "F", private=True)
    s.add(ruth, "Birth", "1960-07-21", cedar, "", [s.cite(old, "Family knowledge.", 0)])
    laura = s.person("Laura", "Ashgrove", "F", private=True)
    s.add(laura, "Birth", "1962-11-09", millbrook, "", [s.cite(old, "Family knowledge.", 0)])
    s.family(daniel, ruth, [nora])

    # ---- grandparents ----
    def life(p, born, died, bplace, dplace, cite_b=None, cite_d=None):
        s.add(p, "Birth", born, bplace, "", [cite_b or c_old()])
        if died:
            s.add(p, "Death", died, dplace, "", [cite_d or c_old()])

    thomas = s.person("Thomas", "Ashgrove", "M")
    life(thomas, "1925-02-11", "1999-08-30", millbrook, millbrook)
    helen = s.person("Helen", "Tolliver", "F")
    life(helen, "1928-06-03", "2010-01-17", ridgeway, millbrook)
    s.family(thomas, helen, [daniel, laura])
    walter = s.person("Walter", "Penhallow", "M")
    life(walter, "1930-09-12", "2005-04-04", cedar, cedar)
    margaret = s.person("Margaret", "Quennell", "F")
    life(margaret, "1932-12-01", "2015-10-22", cedar, cedar)
    s.family(walter, margaret, [ruth])

    # ---- great-grandparents: the four lines ----
    def proven(p, statement, cite):
        s.grade(p, "Ancestor proof", "Proven", [cite])
        s.noted(p, "Proof statement", statement)

    def swept(p, searched):
        s.noted(p, "Research", f"searched {searched}.")
        s.tagged(p, "Life story")

    samuel = s.person("Samuel", "Ashgrove", "M")
    c = s.cite(census, "1930 census, Albion County, Ohio, Millbrook, ED 12, sheet 4A, household of Samuel Ashgrove, "
                       "son Thomas age 5; image read; accessed 2026-01-10.", 3)
    life(samuel, "1895-04-18", "1960-02-05", millbrook, millbrook, cite_d=s.cite(deaths, "Samuel Ashgrove, 5 Feb 1960.", 4))
    s.add(samuel, "Occupation", "1930", millbrook, "In 1930 he kept a hardware store on Main Street in Millbrook.", [c])
    proven(samuel, "Samuel is Thomas's father: the 1930 census names Thomas as his son, and Thomas's death record names him.", c)
    swept(samuel, "the 1900-1950 censuses, the death register, the church register")

    clara = s.person("Clara", "Brannock", "F")
    life(clara, "1898-10-02", "1970-03-12", ridgeway, millbrook)
    proven(clara, "Clara is Thomas's mother: the 1930 census lists her as Samuel's wife with Thomas their son.", c)
    swept(clara, "the 1900-1950 censuses and the death register")
    s.family(samuel, clara, [thomas],
             marriage=("1921-06-11", millbrook, "", [s.cite(church, "Marriage of Samuel Ashgrove and Clara Brannock, "
                                                                     "11 June 1921; image read.", 4)]))

    james = s.person("James", "Tolliver", "M")
    life(james, "1900-01-20", "1965-07-07", ridgeway, ridgeway)
    proven(james, "James is Helen's father: her birth record names him.", c_old())
    swept(james, "the 1900-1950 censuses")
    edith = s.person("Edith", "Kettering", "F")
    s.add(edith, "Birth", "1902-03-15", larkspur, "", [c_old()])
    s.add(edith, "Immigration", "1910-05-02", port,
          "In May 1910 she landed at New York with her mother, bound for Albion County.",
          [s.cite(ships, "Manifest of 2 May 1910, line 14, Edith Kettering age 8; image read.", 3)])
    s.add(edith, "Death", "1980-09-30", ridgeway, "", [c_old()])
    proven(edith, "Edith is Helen's mother: the 1930 census lists Helen as her daughter.", c)
    s.grade(edith, "Birthplace proof", "Probable", [c_old()])
    s.grade(edith, "Arrival proof", "Proven", [s.citations[-1]["handle"]])
    s.tagged(edith, "Immigrant")
    swept(edith, "the passenger lists, the 1910-1950 censuses, the naturalization index")
    s.family(james, edith, [helen])

    henry = s.person("Henry", "Penhallow", "M")
    life(henry, "1899-08-08", "1972-12-24", cedar, cedar)
    proven(henry, "Henry is Walter's father: Walter's death certificate names him.", c_old())
    swept(henry, "the 1900-1950 censuses and the will books")
    alice = s.person("Alice", "Wexley", "F")
    life(alice, "1903-02-27", "1985-06-30", cedar, cedar)
    proven(alice, "Alice is Walter's mother: Walter's death certificate names her.", c_old())
    swept(alice, "the 1910-1950 censuses")
    s.family(henry, alice, [walter])

    frederick = s.person("Frederick", "Quennell", "M")
    s.add(frederick, "Birth", "1897-07-01", kestrel, "", [c_old()])
    arr = s.cite(ships, "Frederick Quennell, age 8, arriving at New York, 3 April 1905; image read.", 3)
    s.add(frederick, "Immigration", "1905-04-03", port, "In April 1905 he came through New York with his parents.", [arr])
    s.add(frederick, "Death", "1950-01-15", cedar, "", [c_old()])
    proven(frederick, "Frederick is Margaret's father: the 1940 census names her as his daughter.", c)
    s.grade(frederick, "Birthplace proof", "Proven", [arr])
    s.grade(frederick, "Arrival proof", "Proven", [arr])
    s.tagged(frederick, "Immigrant")
    swept(frederick, "the passenger lists and the 1910-1950 censuses")
    s.media("research/proofs/quennell-arrival.md", "text/markdown", "When Frederick Quennell came to America")
    s.people[frederick]["objs"].append(s.objects[-1]["handle"])
    mary = s.person("Mary", "Lindqvist", "F")
    life(mary, "1901-04-04", "1977-08-19", cedar, cedar)
    proven(mary, "Mary is Margaret's mother: the 1940 census names her as Frederick's wife and Margaret's mother.", c)
    swept(mary, "the 1910-1950 censuses")
    s.family(frederick, mary, [margaret])

    # ---- above the great-grandparents ----
    john = s.person("John", "Ashgrove", "M")
    s.add(john, "Birth", "1865-09-09", kestrel, "", [c_old()])
    s.add(john, "Immigration", "1887", port, "In 1887 he crossed from England and settled in Albion County.",
          [s.cite(census, "1900 census, Albion County, Ohio: John Ashgrove, born England, immigrated 1887.", 3)])
    s.add(john, "Death", "1930-11-11", millbrook, "", [c_old()])
    s.grade(john, "Ancestor proof", "Probable", [c])
    s.grade(john, "Birthplace proof", "Probable", [c_old()])
    s.grade(john, "Arrival proof", "Possible", [c_old()])
    s.tagged(john, "Immigrant")
    s.noted(john, "Proof statement", "John is Samuel's father: the 1900 census household; no record states it.")
    s.noted(john, "To Do", "find John's naturalization papers in the Albion County court records (courthouse).")
    swept(john, "the 1900-1930 censuses and the death register")
    s.media("research/proofs/ashgrove-immigrant.md", "text/markdown", "John Ashgrove, the immigrant")
    s.people[john]["objs"].append(s.objects[-1]["handle"])

    sarah = s.person("Sarah", "Greaves", "F")
    life(sarah, "1868-01-30", "1941-05-05", cedar, millbrook)
    s.grade(sarah, "Ancestor proof", "Probable", [c])
    s.noted(sarah, "Proof statement", "Sarah is Samuel's mother: the 1900 census household.")
    swept(sarah, "the 1870-1940 censuses")
    s.family(john, sarah, [samuel])

    isaac = s.person("Isaac", "Greaves", "M")
    life(isaac, "1840-06-06", "1900-02-02", cedar, cedar)
    will = s.cite(pa, "Will of Isaac Greaves, Book 7 p. 112: \"to my daughter Sarah\"; image read.", 4)
    s.add(isaac, "Will", "1899-12-01", harlow, "In December 1899 he left his farm to his wife and named each child.",
          [will])
    s.grade(isaac, "Ancestor proof", "Proven", [will])
    s.noted(isaac, "Proof statement", "Isaac is Sarah's father: his will names her as his daughter.")
    swept(isaac, "the 1850-1900 censuses and the will books")
    s.family(isaac, None, [sarah])

    josiah = s.person("Josiah", "Greaves", "M")
    life(josiah, "about 1772", "1849", colony, cedar)
    s.grade(josiah, "Ancestor proof", "Probable", [s.cite(pa, "Estate of Josiah Greaves, 1849: heirs include son Isaac.", 2)])
    s.noted(josiah, "Proof statement", "Josiah is Isaac's father: the estate's heirs list, read in an abstract.")
    s.noted(josiah, "To Do", "read the estate file itself in the Harlow County orphans' court (courthouse).")
    s.tagged(josiah, "Brick wall")
    swept(josiah, "the 1790-1840 censuses, the tax lists and the will books")
    s.family(josiah, None, [isaac])

    peter = s.person("Peter", "Brannock", "M")
    life(peter, "1870", "1940", ridgeway, ridgeway)
    s.grade(peter, "Ancestor proof", "Possible", [c_old()])
    s.noted(peter, "Proof statement", "Peter as Clara's father rests on one family tree; no record found yet.")
    s.noted(peter, "To Do", "find Clara's 1898 birth in the Albion County probate court birth register (courthouse).")
    ann = s.person("Ann", "Fennimore", "F")
    life(ann, "1872", "1945", ridgeway, ridgeway)
    s.family(peter, ann, [clara])

    william = s.person("William", "Tolliver", "M")
    life(william, "1872", "1940", ridgeway, ridgeway)
    s.family(william, None, [james])

    robert = s.person("Robert", "Penhallow", "M")
    life(robert, "1870", "1935", cedar, cedar)
    jane = s.person("Jane", "Ellery", "F")
    life(jane, "1875", "1950", cedar, cedar)
    s.family(robert, jane, [henry])

    erik = s.person("Erik", "Lindqvist", "M")
    s.add(erik, "Birth", "1870-02-02", sweden, "", [c_old()])
    s.add(erik, "Death", "1931-03-03", cedar, "", [c_old()])
    s.grade(erik, "Ancestor proof", "Proven", [c])
    s.grade(erik, "Birthplace proof", "Probable", [c])
    s.grade(erik, "Arrival proof", "Probable", [c])
    s.noted(erik, "Proof statement", "Erik is Mary's father: the 1910 census names her as his daughter.")
    s.tagged(erik, "Immigrant")
    anna = s.person("Anna", "Halvorsen", "F")
    s.add(anna, "Birth", "1874-08-08", norway, "", [c_old()])
    s.add(anna, "Death", "1950-12-12", cedar, "", [c_old()])
    s.grade(anna, "Ancestor proof", "Proven", [c])
    s.grade(anna, "Birthplace proof", "Probable", [c])
    s.grade(anna, "Arrival proof", "Possible", [c_old()])
    s.noted(anna, "Proof statement", "Anna is Mary's mother: the 1910 census names her as Erik's wife and Mary's mother.")
    s.tagged(anna, "Immigrant")
    s.family(erik, anna, [mary])

    log = "research/log/2026-01-10-ashgrove.md"
    s.noted(samuel, "Research", f"the search is written up in {log}.")
    return s


PROOFS = {
    "ashgrove-immigrant": """# John Ashgrove [I0017], the immigrant

**Question:** was John Ashgrove [I0017], father of Samuel Ashgrove [I0009], born in England, and when did he come?

**Sources searched:** the 1900-1930 censuses; the Albion County death register; the New York passenger lists
1880-1890 (no match found under Ashgrove or Ashgrave).

**Evidence:** the 1900 census gives his birthplace as England and his immigration as 1887 (original, secondary
information). No passenger list found.

**Conclusion:** born in England, Probable; arrived 1887, Possible. A naturalization record would settle both.
""",
    "quennell-arrival": """# When Frederick Quennell [I0015] came to America

**Question:** when did Frederick Quennell [I0015] arrive?

**Evidence:** the New York passenger list of 3 April 1905 lists him, age 8, with his parents (image read).
It agrees with the 1910 census's immigration year.

**Conclusion:** arrived 3 April 1905, Proven.
""",
}

LOG = """# The Ashgrove line, 2026-01-10

**People:** Samuel Ashgrove [I0009], Clara Brannock [I0010], John Ashgrove [I0017], Sarah Greaves [I0018].

**Searched:** the 1900-1950 censuses for Albion County; the death register; the church register; the passenger lists.

**Changes:** life events for all four; John tagged Immigrant with his proof file; Clara's father left at Possible (one tree only).

**Decisions:** none. Open leads are To Do notes on the people.
"""

CHAPTER = """# How the Ashgroves came to Ohio

John Ashgrove crossed from England in 1887 and settled in Albion County, where he married
Sarah Greaves, whose family had farmed in Harlow County, Pennsylvania, since before the Revolution.

Their son Samuel kept a hardware store on Main Street in Millbrook.
"""

MANIFEST = {
    "_doc": "A made-up family for tests and demos. Everyone in it is invented.",
    "format": "1.0",
    "family": "Ashgrove",
    "home": {"name": "America", "countries": ["USA", "Colony of Pennsylvania"], "pack": "us"},
    "preferences": {},
    "not_living": {},
}

CHANGESET = {
    "batch": "2026-01-10-ashgrove",
    "log": "research/log/2026-01-10-ashgrove.md",
    "engine": "whencebook sample",
    "applied": "2026-01-10T12:00:00Z",
    "decisions": [],
    "ops": [{"op": "note", "id": "sample-1", "summary": "recorded as built by tools/make_sample.py"}],
}


def write():
    s = build()
    if OUT.exists():
        shutil.rmtree(OUT)
    files = {
        "family.json": json.dumps(MANIFEST, indent=2) + "\n",
        "tree/tree.gramps.xml": s.xml(),
        f"changes/{CHANGESET['batch']}.json": json.dumps(CHANGESET, indent=2) + "\n",
        "research/log/2026-01-10-ashgrove.md": LOG,
        "history/01-ashgrove.md": CHAPTER,
        "notes/NEXT-STEPS.md": "# Where the work stands\n\nThe Ashgrove line is written up. Next: the Tolliver line.\n",
        ".gitignore": ".work/\n",
    }
    files.update({f"research/proofs/{k}.md": v for k, v in PROOFS.items()})
    for rel, text in files.items():
        f = OUT / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding="utf-8", newline="\n")
    return s


if __name__ == "__main__":
    s = write()
    print(f"wrote {OUT}: {len(s.people)} people, {len(s.families)} families, {len(s.events)} events")
