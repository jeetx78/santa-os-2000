# Santa OS — Northstar upgrade

## Installation (the existing event stays intact)
1. Stop Next.js (Ctrl+C).
2. In the existing SantaOS directory, run the supplied Python updater with `--check` and `--apply`. It checks original file signatures, recognizes the previously corrected REST filters, and backs up changed files outside the project before writing. It will stop instead of overwriting independently edited source. It does not change .env.local, your API keys, package versions, event ID or database.
3. In Supabase SQL Editor, open and run the entire generated `supabase/migrations/20261218_santaos_upgrade.sql`. It adds fields and functions without deleting existing content. Run before restarting Santa OS. Do not rerun the original bootstrap script or create a new event.
4. If the 15 Connections questions were not inserted earlier, open `supabase/migrations/20261218_connections_questions.sql`, replace YOUR_EVENT_UUID once with SANTA_EVENT_ID from .env.local, and run. Previously inserted matching questions will be skipped.
5. Put your authorized MP3 files in public/music. The complete filename mapping is in public/music/README.md. The software does not contain audio recordings. A track that cannot play shows an error; use Next or Play.
6. Run `node scripts/test-santa-upgrade.mjs`, `npm run check:playtest`, then `npm run build` and `npm run dev`. If dependencies are not installed on your computer, `npm install` first.

## Participant experience
- Welcome and login explain both assignments and the Monsoon Ledger requirement.
- Mission Tracker opens relevant apps, automatically detects profile/preferences/wishlist/Connections, successful case completion and assigned roast submission, and lets users manually mark physical tasks.
- Gift recipient and private wishlist are withheld by the server until the assignments are published AND the Ledger solution is authenticated (or an organiser override is set). A public wishlist stays public for everyone; viewing it does not reveal who gifts whom.
- Roast targets appear at publication without requiring puzzle completion.
- Profile > Account Properties: current password is required to change a password or rotate the code. Store the new code privately; previous code cannot be recovered. Code rotation does not change the password.
- Connections: save picks, then admin may reveal majority, choose a tie winner, or reopen via Not revealed. Closed votes cannot be changed using the API. Votes are stored in Supabase and correct picks are scored.
- Game saves are keyed to the signed-in account on this device; old unscoped saves are left untouched rather than assigned to the wrong user. Players may start a fresh research file. The actual completion record is synchronized via Supabase. Old solo game progress and in-progress saves aren't cloud-synced.
- Radio Monsoon starts when supported by the browser; click Play if blocked. Music can be set to zero; settings persist. Vienna is used only at the ending; The Night We Met only in the letter. The station shuffles normal tracks and continues to the next track when one ends. A missing recording does not get silently downloaded.
- The letter appears as THE_LAST_MESSAGE.txt when searching Aaditri (case insensitive) in NandiSearch; open to read the original text. The letter has no Northstar reward or achievement. It is a discoverable page, not truly private: anyone with access to the arcade/source can find it.

## Admin Console → Game & Security
- View actual Ledger completion and Northstar progress.
- Grant/remove a gift reveal override; publication is still required.
- Replace a lost access code or generate a temporary password for an activated participant. Share it privately, and have the participant change it immediately via Profile. The current implementation does not force a password change or guarantee invalidation of already-issued access tokens.
- Enable/disable Northstar, set its final reward and edit Organiser's Files text and up to eight private memory photos. Removing an archive photo removes it from the visible archive but does not purge the underlying Supabase object.

## Secret testing (organiser only — do not share this list)
This optional side-game never blocks the gift assignment. Seven fragments:
- Recycle Bin: click five times and recover from the fake blue screen.
- Welcome sticker: click the Secret Santa seal.
- Yearbook: click the memories footer.
- Arcade: search NORTHSTAR and recover the transmission.
- Radio: click the station name five times.
- Organiser Files: enter SOLSTICE (the archive transmission gives the clue).
- Final transmission: enter POLARIS (organiser's folder gives the clue).
The first found fragment unlocks the otherwise hidden Northstar desktop app. The achievement list shows only found fragments, and all seven unlock the organiser's reward. Fragment claims have server-side membership checks, not anti-cheat proof of clicks; this is a casual Easter egg hunt.

## Live test before involving friends
- Use four dummy accounts so each can select three other people. Keep an admin session and participants in separate browser profiles.
- Test add and delete, participant activation, changed password, rotated code, temporary password, and old credential rejection.
- Submit private preferences, wishlists and votes. Publish assignments. Verify that a locked player receives no gift recipient ID or private wishlist in /api/state; roast assignment should be available.
- Solve the game using the proper placements and candidate, confirm Vienna starts and mission completes, then check the unlocked recipient. Test with a different account to verify the unlock belongs to the solver.
- Test a manual override and removal before game completion. Test revealing the majority and tie via admin, and confirm participants cannot change closed answers.
- Find Northstar fragments, check account progress and reward. Test an authorised photo and hidden archive visibility.
- Verify the normal radio and reserved songs, volume 0, refresh persistence, missing files and mobile layout.
- Do not invite real participants until those tests pass.

The targeted verifier and mocked state privacy tests passed in the workspace. A full
Next.js production build, browser layout, SQL execution and live-account flows are
not verified here. The existing game's evidence-open IDs are supplied by the client
and cannot prove that documents were genuinely read, but the unlock requires the complete
correct tree and final candidate rather than a client-set completion flag. Do not share
the server answer key.
