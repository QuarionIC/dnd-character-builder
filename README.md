# D&D Character Builder

A free, unofficial character builder that runs entirely in the browser: https://quarionic.github.io/dnd-character-builder/

- Build characters with the 2014 or 2024 rules, level by level, with multiclassing, feats, spells, equipment, and custom content.
- Play from the sheet: actions, attack and damage rolls, spells and slots, limited uses, rests, conditions, inventory, companions.
- Export a filled PDF that includes the full text of the character's features and spells.
- Characters stay in your browser. Back them up as a file or send one as a link.

## Where the rules text comes from

Entries marked "Official SRD text" come from the System Reference Documents 5.1 and 5.2.1 (see [NOTICE.md](NOTICE.md)). Everything else is written in this project's own words: mechanics only, with the book it comes from. Entries marked "Not confirmed" could not be fully checked. If you own a book, use "Add my own text" on any entry. That text stays on your device and prints in your PDFs.

## Working on it

No build step is needed to host it. GitHub Pages serves the files as they are.

The live site is the `gh-pages` branch, a copy of `main`. To publish a change: `git push origin main main:gh-pages`.

| Folder | What it holds |
|---|---|
| `src-data/` | Rules data, in short text files. Edit here. |
| `build/build.mjs` | Checks `src-data/` and writes `data/*.json` |
| `build/release.mjs` | Stamps a new version so browsers refresh. Run it last. |
| `js/engine.js` | Turns a character into every number on the sheet |
| `js/ui/` | Screens |
| `js/pdf.js` | PDF export |

```sh
node build/build.mjs && node build/release.mjs   # after changing rules or code
node tests/unit.mjs                              # hand-worked characters
node tests/sweep.mjs                             # every class, subclass, species, background, and feat
node tests/items.mjs                             # every magic item: text, bonuses, armor, attacks
node tests/pdf.mjs                               # a PDF for every subclass (needs qpdf and poppler)
node tests/e2e.mjs                               # the real site in Chrome (needs Playwright)
node tests/serve.mjs 8080                        # run it locally
```

`tests/srd/check.py` compares every entry marked "Official SRD text" with two independent copies of the SRD, word by word (setup is in the file).
