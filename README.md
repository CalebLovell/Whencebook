<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/wordmark-dark.svg" />
    <img src=".github/assets/wordmark-light.svg" alt="Whencebook" width="340" />
  </picture>
</h1>

*A private website for your family tree, with a source on every fact.*

Try it on [a made-up family](#try-it-on-the-made-up-family) in a few minutes

[![Reads: Gramps XML 1.7.2](https://img.shields.io/badge/Reads-Gramps%20XML%201.7.2-2F7D55)](https://gramps-project.org)
[![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](web)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](web)
[![Python: 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](#what-you-need)
[![License: GPL v3](https://img.shields.io/badge/License-GPL%20v3-5B6470)](LICENSE)

[**Pages**](#pages) ·
[**How it works**](#how-it-works) ·
[**Quick start**](#quick-start) ·
[**The data**](#the-data) ·
[**Full spec**](SPEC.md) ·
[**Report a bug**](https://github.com/CalebLovell/Whencebook/issues)

<br />

<img src=".github/assets/screenshots/home.jpg" alt="The home page for a made-up family: 19 ancestors in 8 lines, traced back to 5 immigrants, with where and when they came" />

<br />
<br />

Whencebook shows where each line of a family came from, when they crossed, and how sure you can be
of every step. It reads a [Gramps](https://gramps-project.org) family tree and runs on your own computer.

</div>

> [!NOTE]
> The family in these pictures is invented, and so is every example in this repo.

## Pages

<table>
  <tr>
    <td><img src=".github/assets/screenshots/map.jpg" alt="Map: the crossings from Europe to America, one color for each family" /></td>
    <td><img src=".github/assets/screenshots/fan.jpg" alt="Family tree as a fan, darker where the link to the parents is surer" /></td>
  </tr>
  <tr>
    <td><img src=".github/assets/screenshots/person.jpg" alt="One ancestor's page: his story, his life at a glance and his family" /></td>
    <td><img src=".github/assets/screenshots/proof.jpg" alt="A written proof: the question, what was searched, the evidence and the conclusion" /></td>
  </tr>
  <tr>
    <td><img src=".github/assets/screenshots/pedigree.jpg" alt="Family tree as a pedigree, one line under another" /></td>
    <td><img src=".github/assets/screenshots/people.jpg" alt="People: a card for every ancestor, grouped by line" /></td>
  </tr>
</table>

- **Home**: who the family is, where they came from and when.
- **Family tree**: a pedigree, a fan, an outline, or everyone descended from one person.
- **People**: a page for each ancestor, with their story, their family and their sources.
- **Map**: the crossings, the moves, the homes and the graves.
- **Timeline**: what happened to the family, a century at a time.
- **Family history**: chapters you've written, with maps and pictures.
- **Documents**: saved records and photos, each beside its transcript.
- **How sure we are**: which links are proven and which are not.
- **Research**: every written proof and search log.

## How it works

```mermaid
flowchart LR
    G["<b>Gramps</b><br/>or any tool that<br/>writes its format"]
    D["<b>your family's folder</b><br/>the tree, proofs,<br/>records and stories"]
    W["<b>the website</b><br/>on your own computer"]
    C["<b>the checks</b>"]
    G -- "tree" --> D
    D --> W
    D --> C
```

- **One folder holds everything about a family.** The tree is a Gramps file and the rest is Markdown and
  pictures, so you can open it all without this project.
- **The website only reads it.** Change the tree and reload the page.
- **Lines are worked out for you.** Starting from the person the tree is about, it finds each
  great-grandparent and follows their line back to the ancestor who immigrated.
- **The checks read the same folder** and list what's missing, such as a fact with no source or a living
  person who isn't marked private.

### How sure is sure

Every link to a parent can carry one of four grades. The charts are colored by them, and the written case
is one click away.

| Grade | What it means |
| --- | --- |
| **Proven** | Records show it, and nothing conflicts |
| **Probable** | The records point to it, but none says so outright |
| **Possible** | It fits the dates and places, but the evidence is thin |
| **Unproven** | Claimed, with no evidence yet |

### Living people

Anyone marked Private in Gramps appears on the charts, but has no page and can't be searched for. The
website has no login, so keep it on your own computer.

> [!WARNING]
> Your family's folder names living people. If you put it on GitHub, make that repo private.

## What you need

| Part | What it's for |
| --- | --- |
| [Node](https://nodejs.org) 22.13 or newer | the website |
| [Python](https://www.python.org) 3.11 or newer | starting and checking a folder of your own |
| [Gramps 6.0](https://gramps-project.org) | keeping your own tree |

All three are free. To look at the made-up family you need only Node.

## Quick start

### Try it on the made-up family

```bash
git clone https://github.com/CalebLovell/Whencebook.git
cd Whencebook/web
npm install
npm start
```

Then open http://localhost:3100. Press Ctrl+C to stop it.

### Show your own family

1. Put your tree in Gramps. If it's on Ancestry or in another program, export it there as a GEDCOM file
   and import that.
2. In Gramps, mark living people as Private and set the Home Person: the one whose ancestors you want to see.
3. Export it with **Family Trees > Export**, as Gramps XML.
4. From the `Whencebook` folder, make a folder for the family:

   ```bash
   python3 -m venv .venv && source .venv/bin/activate
   pip install -e .
   whencebook-new ../my-family ~/my-tree.gramps --family "Surname"
   ```

   On Windows, use `python -m venv .venv` and `.venv\Scripts\activate` for the first line.
5. Start the website on it:

   ```bash
   cd web
   npm start -- ../../my-family
   ```

A plain tree shows its people, charts and dates straight away. The grades, crossings and proofs appear as
you add them, in the way [the spec](SPEC.md) describes.

## The data

```
my-family/
├── family.json              the family's settings
├── tree/tree.gramps.xml     the tree
├── research/
│   ├── proofs/              the written case for each question
│   └── log/                 what was searched, and what was found or not
├── history/                 the family's story, in chapters
├── media/                   photos and saved records
├── changes/                 each change made to the tree
├── notes/                   where the work stands
└── private/                 anything that names living people
```

See [a complete example](examples/sample-family).

| Rule | Why |
| --- | --- |
| Every event has a source, with how far to trust it | you can check any fact |
| A parent link is graded | a guess never looks like a fact |
| Living people are private, and named only in the tree, `private/`, `changes/` and `archive/` | the rest can be shared with relatives |
| An immigrant is tagged, and so is a dead end | you can see why a line stops |

[SPEC.md](SPEC.md) has all of them.

### Check a folder

```bash
whencebook-check ../my-family
```

It lists every problem it finds. A tree fresh from another program will have plenty, and the website works
all the same.

### Read one from Python

```python
from whencebook import DataRepo

tree = DataRepo.find("examples/sample-family").tree()

for head in tree.line_heads():
    print(head.name)
    for generation, person in tree.walk(head.id):
        print("  " * generation, person.name, person.grade)
```

## What's in this repo

| Path | What it holds |
| --- | --- |
| [`web/`](web) | the website: React, TanStack Start and Tailwind |
| [`SPEC.md`](SPEC.md) | the data format in full |
| [`src/whencebook/`](src/whencebook) | the Python reader, the checks and the template for a new folder |
| [`examples/sample-family/`](examples/sample-family) | the made-up family |
| [`tools/make_sample.py`](tools/make_sample.py) | the script that writes the made-up family |
| [`tests/`](tests) | tests for the format |

## Contributing

- `python -m pytest` tests the format. In `web/`, `npm test` and `npm run check` cover the website.
- Please keep real people's data out of issues and pull requests.

Found a mistake or have an idea? [Open an issue](https://github.com/CalebLovell/Whencebook/issues).

## License and credits

- **License:** [GNU General Public License v3](LICENSE) or later. You can use it, change it and share it. If
  you share a changed version, share its source under the same licence.
- **The tree format** is [Gramps](https://gramps-project.org) XML, by the Gramps project. This project isn't
  affiliated with or endorsed by it.
- **Maps** use [Natural Earth](https://www.naturalearthdata.com) and US Census Bureau shapes, through
  [world-atlas](https://github.com/topojson/world-atlas) and [us-atlas](https://github.com/topojson/us-atlas).
