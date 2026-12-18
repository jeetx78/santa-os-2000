# THE MONSOON LEDGER — Playtest Build v2.3

A desktop-first genealogy research game set in Nandipur. Reconstruct the 36-person Vardhan family tree by searching a fictional archive, opening source records, collecting portraits and selecting names, occupations and photographs for the visible family positions.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

**Windows:** double-click `START_PLAYTEST.bat`.

**Manual start:**

```bash
npm install
npm run check:playtest
npm run dev
```

Open <http://localhost:3000> in Chrome or Edge. No API keys or paid external services are required.

To create and run a production build locally:

```bash
npm run build
npm start
```

The v2.3 source passed canonical validation, TypeScript/TSX syntax transpilation, all twelve milestone simulations and direct server-route tests in the packaging environment. A full Next.js production build could not be run here because the npm registry was unreachable; run `npm run build` on your machine after `npm install` before treating this package as a production release.

## How to play

A first-run guide opens automatically. It explains the objective, research flow, photo collection, family-tree controls and three-at-a-time verification. Reopen it at any time from **Help → How to play** in the computer menu.

1. Open **NandiSearch** and search for a person, institution, publication or family event.
2. NandiSearch returns one deterministic, text-only best match. Records without family-tree evidence are not shown as search results.
3. Open the source. Names explicitly printed in the source become available in the Family Directory and name dropdown.
4. Occupation choices are available from the beginning for the 35 publicly known people. They represent a living person's current profession/position; for a deceased person they represent the person's prominent historical role. P036's occupation remains hidden until the identity is discovered.
5. Within an opened source, click an individual portrait to save it to **Photos**. The original source remains intact, the portrait is added to the folder, and a save notification appears.
6. Click an empty photo space on the tree to choose from collected portraits. Select the person's name and occupation from the dropdowns.
7. Miscellaneous archival items can be collected from sources. The **Misc** folder stores detailed text transcriptions, references and research significance only; it does not display them as photos.
8. Three complete correct identities trigger a single milestone. All three turn yellow together and become permanently locked. The process repeats across twelve milestones.
9. After 36/36 identities are verified, open the **Succession Dossier**. The Trust requires nine specific archive records to be opened. Then select the person described by Devendra's sealed memorandum and submit the candidate for server-side authentication.
10. The ending confirms the founder-designated successor and records the distinction between Trust authentication and the Board's later formal appointment.

The complete family tree is visible from the beginning, arranged in four clearly separated family branches. Each person and spouse appears on the same horizontal row; children are placed below their parents. Empty positions use identical neutral cards, with no special marker for the concealed identity. Use the mouse wheel or toolbar buttons to zoom, drag the empty canvas to move around, and use **Fit Tree** or **Full Screen** for an unobstructed view. Press Escape to exit full screen or close the photo picker.

## Applications

- **Family Tree** — 36 visible positions in four branches, partner pairs on the same horizontal row, neutral empty cards, name and occupation dropdowns, photo picker, zoom, pan and full screen.
- **Family Directory** — names discovered in opened sources; current or prominent historical occupations are displayed alongside known people.
- **NandiSearch** — one deterministic text result per query, limited to records relevant to reconstructing the family tree.
- **Evidence** — opened sources remain available for later comparison.
- **Periodicals** — opened magazine and journal issues are indexed here.
- **Public Library** — opened books remain available here.
- **Photos** — only individually clicked/extracted portraits appear here.
- **Text** — marked passages are collected when a source opens; selected passages can also be saved manually.
- **Misc** — collected certificates, register annotations, custody notes and other text-first archival records, shown in full detail.
- **Notebook** — autosaved research notes.

## Canonical and portrait scope

- 36 canonical people and 36 visible tree slots.
- 21 biological parent-child links, 14 marriages and two divorces.
- 149 player-facing archive records.
- 36 individual portrait asset files, embedded in their relevant opened sources and mapped to all 36 server-side photo answers.
- P036 accepts both the individual professional portrait (`PH-ARCH-036`) and the contextual family-photo extraction (`PH-VF-0907-CHILD`).
- The portraits remain provisional generated artwork and should receive creator review before public release.

## Save data

Progress is saved locally in IndexedDB, with a localStorage fallback. The Start menu includes **Clear saved progress…** for a fresh test run. v2.3 intentionally starts a fresh save namespace so a completed v2.2 tree cannot carry over the previously filled concealed position; the older save remains untouched under its earlier key.

## Validation and build status

Run:

```bash
npm run validate:canon
npm run test:milestones
npm run test:api
```

The first checks the canonical register and archive integrity. The milestone simulation tests all twelve triplets. The API test exercises the actual server route handlers, including incomplete-family rejection, missing-evidence rejection, incorrect candidate rejection and successful P036 authentication.

## Security note

The canonical answer map is imported only by server-side verification routes, not by client tree modules. The final successor is returned only after all 36 slots are verified and all required evidence records have been opened. This remains a private playtest package: archive text and source unlock metadata are static client data; a public release should move archive delivery and discovery metadata behind server endpoints, use server-managed save/verification state, and audit the production bundle for spoiler leakage.

Do not distribute the creator-only folder or source package as a spoiler-safe player release.

## Dependency installation

The launcher repairs incomplete dependency installations automatically. For errors such as `Cannot find module '@alloc/quick-lru'`, see [TROUBLESHOOTING-DEPENDENCIES.md](TROUBLESHOOTING-DEPENDENCIES.md).
