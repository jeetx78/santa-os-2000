# Playtest Checklist — Creator Copy v2.3

## Start-up and first-run guide
- [ ] `START_PLAYTEST.bat` installs dependencies and runs validation.
- [ ] `npm run dev` starts without runtime errors.
- [ ] The player guide appears on the first v2.3 launch.
- [ ] The guide explains the objective, NandiSearch, opening sources, collecting photos, filling tree cards, three-at-a-time verification and the final dossier.
- [ ] “Start with a search” opens NandiSearch with the suggested first query.
- [ ] Help → How to play reopens the guide at any time.
- [ ] Closing the guide marks it as seen for later launches.

## Family tree and layout
- [ ] All 36 positions are visible from the beginning.
- [ ] Founder and spouse appear on the same horizontal row.
- [ ] Each Generation II person and spouse/spouses appear in the same horizontal row.
- [ ] Each Generation III child and spouse appear in the same horizontal row.
- [ ] Generation IV children appear beneath their parent pair.
- [ ] The four family branches are visually separated and readable.
- [ ] Empty cards all use the same neutral appearance and generic label.
- [ ] No special text, border, internal slot number or photo-picker label singles out the concealed position.
- [ ] Mouse-wheel zoom works.
- [ ] Dragging empty canvas pans the tree.
- [ ] Fit Tree resets pan and zoom.
- [ ] Full Screen opens and Escape exits.
- [ ] Clicking an empty photo frame opens Photos.
- [ ] Name and occupation fields are dropdowns, not free-text fields.

## Occupation rules
- [ ] Savitri's “Philanthropist” option is available from the beginning.
- [ ] Devendra's “President” option is available from the beginning.
- [ ] Rajendra's current occupation is “Industrialist”; his past Presidency remains evidenced in the archive.
- [ ] Occupations for living people represent their current profession/position.
- [ ] Deceased family members use their prominent historical position.
- [ ] The concealed person's occupation stays hidden until the professional source is opened.

## Search and research
- [ ] Search returns one text-only best match, not a list of results.
- [ ] Reordered/similar queries return the same result deterministically.
- [ ] Search results contain only a concise relevant passage, not unrelated extra information.
- [ ] Records without family-tree evidence do not appear in NandiSearch.
- [ ] A search result does not unlock a name; opening the source does.
- [ ] Opening the source saves it to Evidence.
- [ ] Opening a source unlocks only names explicitly printed in that source.
- [ ] Opened books appear in Public Library.
- [ ] Opened periodicals appear in Periodicals.
- [ ] Marked passages are added to Text when the source opens.
- [ ] Manually highlighted passages can be added to Text.

## Photo collection
- [ ] Portraits appear inside the relevant opened sources.
- [ ] Search results do not display image previews.
- [ ] Clicking a source portrait adds only that portrait to Photos.
- [ ] A “Photo saved to Photos” notification appears after collection.
- [ ] All 36 portrait assets can be collected from their mapped source documents.
- [ ] A collected portrait can be placed into a tree slot.
- [ ] An uncollected portrait cannot be selected from a tree slot.
- [ ] A photo already used in another unverified slot is reassigned, not duplicated.

## Misc collection
- [ ] Misc items can be collected from their source documents.
- [ ] Misc folder displays full textual transcriptions, not photos.
- [ ] Each Misc record shows its date, reference, source title and research relevance.

## Verification and saving
- [ ] One or two correct complete identities produce no correctness feedback.
- [ ] Three correct complete identities trigger one milestone.
- [ ] The three newly verified cards turn yellow together.
- [ ] Verified cards cannot be edited or cleared.
- [ ] Refresh preserves discoveries, collected items, placements and verified locks.
- [ ] v2.3 starts with a fresh save namespace; v2.2 save data is not imported.
- [ ] Complete all twelve three-person verification milestones and final succession dossier.

## Portrait quality note
All 36 are draft generated portraits. Check family resemblance, age fit and image crops during playtesting; do not consider them final canonical assets until reviewed.
