# The Whencebook data format, version 1.0

A family's research data, in a shape any tool can rely on: one family tree with every fact cited, the written proofs and research logs behind it, and a manifest with the family's own settings. A data repo is "in the format" when it passes the conformance tests at the version its manifest declares:

    python -m whencebook.conformance <data repo>

The tree is **Gramps XML** (version 1.7.2), the format of the open-source Gramps program, which keeps everything genealogy needs and maps onto GEDCOM. This spec is a **profile** of it: which of Gramps's types and fields are used, and what they mean. The profile is also machine-readable, `src/whencebook/profile.json`; when the two differ, the profile is right and this page is fixed.

The rule: **Gramps's own built-in types first** (they map onto GEDCOM). A fact with no built-in type is still recorded, never dropped, under one of the few custom types listed here.

## Layout

```
family.json                the manifest (below)
tree/tree.gramps.xml       the tree: Gramps XML, plain (not gzipped), the master copy
research/proofs/<slug>.md  written proofs, each a Media object in the tree
research/log/<slug>.md     research logs, named in Research notes by their path (other files may sit beside them)
history/                   the written family history: chapters (*.md), visuals/<chapter>.json, images/
changes/<batch>.json       every change applied to the tree, one changeset per batch
notes/                     free text about where the work stands
docs/                      anything else written about the research
private/                   files that may name living people (nothing else may)
archive/                   records kept that no tool reads
.work/                     scratch space for tools (never committed)
```

Media files may sit anywhere inside the repo; a Media object's path is relative to the repo root (the tree's `mediapath` header is ignored by readers). New repos put them under `media/`. Files the data repo's `.gitignore` keeps out of git stay on one computer and are never shown or exported.

**Shown folders.** `research/proofs`, `research/log`, `history`, `notes` and `docs` are what readers show and what may be shared with relatives: they never name a living person (tested). `private/`, `changes/` and `archive/` may.

## The manifest, `family.json`

What a tool needs to know about one family that the tree cannot say. Its schema is `schemas/manifest.schema.json`.

| Key | Meaning |
|---|---|
| `format` | the format version this repo is in |
| `family` | a display name (a surname) |
| `home.name` | the home country as the story names it ("America") |
| `home.countries` | top-level place names that count as home. Someone born under one is born at home; a line's immigrant is the last ancestor born under none |
| `home.pack` | which country's extras the website uses, such as the colony flags (`us`) |
| `preferences` | how the website shows this family: `plain_parent_labels` puts no birth or adoptive label on parents and families; `show_recent_census` shows census pages less than ninety years old, still naming no living person |
| `not_living` | a name a living person shares with someone in the records, with why it may appear in shown folders |

A tool that needs settings of its own keeps them in an object under a key of its own, and other tools ignore it.

The tree's own Home Person is the Home Person; the manifest does not repeat it.

## Lines

Worked out from the tree, never tagged:
- **Direct ancestors:** walk up from the Home Person through each person's main parent family (their first), by blood links only (child relation Birth), and stop above anyone tagged Immigrant.
- **Line heads:** the Home Person's great-grandparents by blood; for a parent with more than one parent family (adopted), the parents of each of those families' couples; plus any step- or adoptive parent of a grandparent. Where nobody is known above a grandparent (or above a parent), the line starts at them, the oldest known person; once their parents are found, it starts at the parents.
- **A line** is everyone reached walking up from one head. **Families** group the lines by the child-link types (Birth, Adopted, Stepchild).

## People and names

- **Name:** given names in First name, surname in Surname, Jr./Sr./III in Suffix, **titles in Title** (Rev., Dr., Capt., Col., Lt., Sir, Lady), never in First name. A nickname goes in Nick; other names (a married name, a name as written on a gravestone, a spelling in a record) are extra names with the type Gramps gives (Birth Name, Married Name, Also Known As), each cited.
- **Gender:** M, F or unknown.
- **Living people** are marked Private. Readers may draw them as boxes on charts but give them no page, and exporters leave them out.
- **Home Person** (Gramps's own setting) is the one the tree is about; direct ancestors, lines and families are worked out from it, never tagged (section "Lines").

## Events

One event per fact, with a date (a range or "about" when that is all there is), a place from the place hierarchy, a description and at least one citation. The person's role is Primary; a family event (marriage) belongs to the family, not to either spouse.

**Descriptions** are dated sentences about the person, written for relatives ("In 1850 he was farming 120 acres beside the river"). No source names, no certainty words, no "the tree". Readers write the life story from them.

### Built-in types used

| Type | For | GEDCOM |
|---|---|---|
| Birth, Baptism, Christening | birth; a church record of it | BIRT, BAPM, CHR |
| Death, Burial, Cremation | death; the grave | DEAT, BURI, CREM |
| Marriage, Marriage Banns, Marriage License, Marriage Contract, Marriage Settlement, Engagement, Divorce, Divorce Filing, Annulment | **family events**: a marriage bond goes under Marriage License | MARR, MARB, MARL, MARC, MARS, ENGA, DIV, DIVF, ANUL |
| Census | a census entry, every schedule (population, slave, agricultural, mortality), one event per enumeration | CENS |
| Residence | living somewhere at a date, from any record (a tax list showing residence, a deed "of" a county, a directory) | RESI |
| Occupation | work, a trade, a business, a profession | OCCU |
| Education, Graduation, Degree | schooling | EDUC, GRAD |
| Religion, Ordination, Confirmation, First Communion | church membership and office | RELI, ORDN, CONF, FCOM |
| Military Service | each enlistment, campaign, draft registration or pension | _MILT (Gramps) |
| Elected | public office, elected or appointed (justice, sheriff, burgess, constable, road overseer, commissioner, delegate) | EVEN Elected |
| Property | land or other property bought, sold, granted, surveyed or taxed; people held in slavery when a record counts them as property | PROP |
| Will, Probate | the will; the estate after death (administration, inventory, division, guardianship of the estate's heirs) | WILL, PROB |
| Immigration, Emigration, Naturalization | the crossing that changed the country someone lived in; citizenship | IMMI, EMIG, NATU |
| Retirement, Medical Information, Cause Of Death, Nobility Title, Number of Marriages | as named | RETI, EVEN |
| Adopted | an adoption | ADOP |

**Two records of one birth or death that disagree:** both are Birth (or Death) events, the preferred one first in the person's event list; the other's citation says which record gives it.

### Custom types (no built-in type fits)

| Type | For |
|---|---|
| Court | lawsuits, court minutes, indictments, jury service, court-appointed guardianship, powers of attorney recorded in court |
| Tax list | a tax list that shows neither residence nor property |
| Arrival, Departure | a journey that did not change the country someone lived in (a missionary's voyage out, a furlough home); the description says from where and to where |

Any other type is a mistake to be fixed (the conformance tests report it). A new custom type is a new minor version of the format.

## Sources and citations

Each source is a record set, book or database (Gramps Source), and each use of it is a Citation with:

- **Page:** what was used, in Evidence Explained style on one line: the item (who, what, when, where), the volume and page or image, the URL, the date accessed, and what was read: the image, an index, a machine transcript or an abstract. The Page says what the record says, not how good it is: no "STRONG", "WEAK" and so on.
- **Confidence** (Gramps's field, which GEDCOM exports as QUAY), set by what kind of source it is, following the Genealogical Proof Standard's classes (original/derivative/authored source; primary/secondary information):

| Confidence | GEDCOM QUAY | Use for |
|---|---|---|
| Very High | 3 | an original record with primary information that states the fact directly (a will naming the child, a marriage register entry, a death certificate's date) |
| High | 2 | an image of an original record (census page, deed, court minute) read on FamilySearch, Ancestry or an archive's site; an original with secondary information (a death certificate's birth date) |
| Normal | (none) | an index, abstract or transcript of a record, a machine transcript included, even when an unread image sits beside it; a compiled history or genealogy that cites its sources |
| Low | 1 | an online family tree (FamilySearch Family Tree, Ancestry member trees, WikiTree), a Find a Grave memorial's text, a compiled work with no sources |
| Very Low | 0 | a family story; a date or fact carried over from an earlier tree with no source; a name-and-date match only |

**Every event has at least one citation.** A fact found only in an earlier tree is still recorded, cited to the source *Earlier family trees* at Very Low ("carried over with no source"), until a record is found. That is how the page shows which facts still need a record. A fact a living relative told the researcher is cited to *Told by the family*, also at Very Low, so what was told stays apart from what was found; the page says when it was told, never by whom.

## Attributes (on a person)

| Attribute | Values | Meaning |
|---|---|---|
| Ancestor proof | Proven, Probable, Possible, Unproven | how sure the research is that this person is the parent of their child in the direct line: *Proven*, records show it and nothing conflicts; *Probable*, the records point to it but none says so outright; *Possible*, it fits, but the evidence is thin; *Unproven*, claimed with no evidence yet |
| Birthplace proof | same | for an immigrant: born abroad where the tree says |
| Arrival proof | same | for an immigrant: arrived when the tree says |

Each carries the citations that decide it. Bookkeeping attributes from imports (`_UID`, `Merged Gramps ID`, `Ancestry tree ID`) are kept and ignored by readers.

## Tags

| Tag | Meaning |
|---|---|
| Immigrant | the line ends here: the last ancestor born abroad (or probably so). Carries `Birthplace proof` and `Arrival proof`; their child on the line was born at home (both tested) |
| Brick wall | the line ends here: parents not found after a full search. Comes off when parents are added (tested) |
| Life story | this direct ancestor's life has been researched, not only their place in the line |
| Review | an open question needs looking at (always with a To Do note) |
| Date conflict | two records disagree about a date |

## Notes

The note's Gramps type says what it is; its text starts with the date (`2026-12-08: ...`).

| Type | Meaning |
|---|---|
| Research | what was searched and found, including searches that found nothing |
| Proof statement | the short written case for a grade |
| Proof | the summary of a full proof file, pointing to it |
| Settled | a question that was open and is now answered |
| To Do | **the one list of what is left**: one open lead per note, saying what record to look at and where; when it is done, the note's type becomes Research (or Settled) and its text gets the date and the result |

## Media

- Photos and documents: Media objects with a description. A photo is linked from the people in it. A scan of a record is linked from the citations it shows, so a reader can open it beside the facts that rest on it. It is linked only to citations whose entry is on that page.
- New scans are filed by kind in `media/documents/<kind>/`: `census`, `probate`, `land`, `marriages`, `vital`, `military`, `church`, `newspapers` or `books`. Scans that may show living people go in `private/`.
- What a scan says goes in a Transcript note on its Media object, in the original spelling, with `[unclear]` where the words can't be read. A guessed word stays in brackets there and is not used as a fact. A Summary note says in two or three plain sentences what it says, for a reader who won't read the old wording. Where the image came from (its address), its rights and how it was matched go in a Media Note. A scan saved for a family's own research is not thereby free to publish.
- **Written proofs:** each `research/proofs/<topic>.md` is a Media object (mime type text/markdown) linked from the people it is about. Inside a proof, `[I0123]` names a person by Gramps ID. Research logs (`research/log/*.md`) are named in Research notes by their path.

## Families and child links

A family has a father and mother (either may be missing), its events (marriage) and its children. Each child link has a relation to each parent: Birth, Adopted, Stepchild, Foster. A person's first parent family is their main one. Lines and families are worked out from these links.

## Places

A hierarchy (Country > State > County > City or Town, with Gramps place types), coordinates where known. A place is the place as it was then when that is known (Bute County, North Carolina), inside the modern hierarchy.

## Changesets

Every change to the tree is applied by a tool and recorded as `changes/<batch>.json`, named `YYYY-MM-DD-<slug>`. The envelope (`schemas/changeset.schema.json`) is fixed: `batch`, `log` (the research log), `engine` (the tool that applied it), `applied`, `decisions` (the logged decisions that allow its destructive operations), `keys` (the people it added, by the key its operations used, with the Gramps ID each got) and `ops`. Each operation's fields are for the tool that applied it to define. A tree edited by hand in Gramps is recorded the same way, as a changeset whose single operation says so.

## Versions

Semantic versions. A new custom event type, attribute, tag or note type, or a new manifest key, is a **minor** version: old data stays valid. Renaming or removing one, or changing the layout, is a **major** version and comes with a migration. Code written for version X.Y reads any X.Z with Z <= Y.
