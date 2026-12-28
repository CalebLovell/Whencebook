# Whencebook

A website for one family's tree, run on the family's own computer, and the data format it reads.

- `web/`: the website (React 19, TanStack Start, Tailwind 4). It only reads a family's folder, never writes to it
- `SPEC.md` and `src/whencebook/`: the data format, its Python reader, the checks and the template for a new folder
- `examples/sample-family/`: the made-up family, written by `tools/make_sample.py`. Edit the script, not the files

## Commands

In `web/`:

- `npm start`: the website on the made-up family, at http://localhost:3100. `npm start -- <folder>` for another
- `npm run check`: format, lint and type check. Run after every change
- `npm test`: unit tests. `npm run test:e2e`: browser tests, on the made-up family. Safari's and Firefox's engines
  run monthly (`ALL_BROWSERS=true`)
- `npm run screenshots`: retake the README's screenshots. `npm run social-image`: redraw the picture for shared links

From the root, after `pip install -e .`: `python -m pytest` tests the format.

## Rules

- Real people's data never goes in this repo, its issues or its screenshots. Use the made-up family
- Living people are marked private in the tree. They may be on the charts and the home page, but have no page and
  can't be searched for. `web/e2e/living-people.spec.ts` checks this
- The website never contacts another server: no analytics, error reporting, web fonts or map tiles
- Keep unit tests few. Test what people see and do in `web/e2e/`

## Versions

- Commit messages follow Conventional Commits. On `main`, `feat` and `fix` make a GitHub release of the project
- The format has its own version, in `src/whencebook/profile.py`, `profile.json` and the title of `SPEC.md`.
  Change it only when the format changes, as SPEC.md's "Versions" says
