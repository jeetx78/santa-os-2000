# QA Report — The Monsoon Ledger Playtest v2.3

## Changes

1. Reorganized the family tree into four clearly separated branches with stable generation labels.
2. Kept spouse/partner cards on the same horizontal row for the founders, Generation II, and Generation III.
3. Removed visible internal slot IDs, the “unidentified descendant” label, special border treatment, and explanatory caption from the concealed family position.
4. Made the photo picker refer only to a generic family position, not its internal slot number.
5. Added an automatic first-run guide, a reusable Help → How to play entry, and a guided first NandiSearch query.
6. Added a fresh v2.3 save namespace so previously completed v2.2 placements are not carried into the revised tree.

## Automated results

`npm run check:playtest` — PASS

- 36 canonical identities / 36 positions.
- 149 unique player-facing archive records.
- 21 biological parent-child links, 14 marriages and two divorces.
- S36 public label, relationship metadata and player UI do not single out the concealed person.
- No internal S36 slot number appears in the photo-picker UI.
- First-run tutorial and Help entry exist.
- TypeScript/TSX syntax transpilation: 10 source files, zero syntax diagnostics.
- Twelve milestone simulations: all passed.
- Verification and succession API route tests: all passed.

## Not verified

A full Next.js production build and browser-based visual/human playthrough were not completed in this environment. Dependency installation timed out while contacting the npm registry. Please run `npm install`, `npm run check:playtest` and `npm run build` locally.

## Known playtest note

All portraits remain generated draft assets. The tree layout and tutorial changes do not approve them as final photographic identities.
