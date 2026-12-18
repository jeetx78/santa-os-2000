# Santa OS 2000 — North Pole Network

A retro-computer Secret Santa website built with Next.js 15. It wraps the event features in a Windows-era desktop and includes **The Monsoon Ledger** as a standalone Arcade application.

## Included features

- Retro desktop, Start menu, taskbar, draggable-style app windows and responsive mobile layout.
- Supabase Auth for organiser and participants. The organiser creates participant invites; each participant activates their invite code by creating a password on first login.
- Three ranked gift preferences per participant. Preferences are visible to that participant and the organiser only. The organiser reviews them and chooses the final one-to-one gift assignments.
- A separate one-to-one roast target. The gift recipient and roast target are released only when the organiser publishes a complete set of assignments.
- Wishlists with photos, descriptions, priority, budget hints and product links. A participant controls whether their wishlist is public; a released assigned Santa can view a private wishlist.
- Santa Mail with anonymous incoming notes and roasts. The recipient sees an anonymous sender label; the organiser review panel shows sender/recipient details.
- Mission tracker, Connections game and organiser-controlled answer reveal.
- Profile editor, participant directory and tiled digital yearbook / photo wall.
- The Monsoon Ledger at `/arcade/monsoon-ledger`, launched inside the Arcade window. The supplied game's own save system remains separate from the Secret Santa event database.
- Organiser control panel for participants, invite codes, preferences, assignments, wishlists, mail, event settings, Connections answers and mission progress.

## Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project

## Connect Supabase

The application now has a Supabase-backed server API. It is **not connected to your Supabase project until you complete the setup below**. No Supabase credentials are included in this ZIP.

### 1. Create the Supabase project and schema

Create a project in Supabase. Open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and run it.

The schema creates the event, participant, invite, three-name preference, assignment, wishlist, message, Connections and mission tables. It enables RLS and revokes direct table access from the browser roles. The application reads and writes through the Next.js server API, which checks the signed-in Supabase user against the event's organiser or participant record before returning data.

The schema can also upgrade the earlier starter schema included in the first prototype. If that older schema was already applied, the update backfills synthetic login email values for existing participant invite records and disables the old direct-client helper RPCs.

### 2. Create the organiser account

In Supabase, go to **Authentication → Users → Add user**. Create the organiser account using the email address and password that will be used on the Santa OS login screen. Confirm the account (or mark its email as confirmed) in the dashboard.

### 3. Create the event record

Open `supabase/bootstrap-event.sql` and replace `REPLACE-WITH-ORGANISER-EMAIL` with the organiser's Supabase Auth email. Run the first SELECT statement and copy the returned `organiser_auth_user_id`.

Replace the all-zero UUID in the INSERT statement with that user ID, then run the INSERT. Copy the returned event UUID; this becomes `SANTA_EVENT_ID`.

The starter dates are December 18–31, 2026 (14 calendar days). The organiser can edit the dates, exchange date and gift budget in the Admin Console after sign-in.

### 4. Add local environment variables

Copy `.env.example` to `.env.local` in the project root. In Supabase, open **Project Settings → API** and use the **legacy `anon` key** and **legacy `service_role` JWT** for this version of the server helper.

Fill in:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_LEGACY_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_LEGACY_SERVICE_ROLE_JWT
SANTA_EVENT_ID=YOUR_EVENT_UUID
NEXT_PUBLIC_SANTA_BACKEND=supabase
```

**Keep `SUPABASE_SERVICE_ROLE_KEY` private.** It must remain in `.env.local` or a server-side deployment environment variable. Never rename it with a `NEXT_PUBLIC_` prefix, put it in frontend code, commit `.env.local`, or share it in screenshots or chat. The ZIP contains only placeholders.

The service helper uses the legacy service-role JWT as a bearer token. Do not paste a newer `sb_secret_...` API secret into this variable; use the legacy service-role JWT for this build.

### 5. Install and run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

Sign in with the organiser email/password created in Supabase Auth. The organiser will initially see an empty event. Use **Admin Console → Participants** to add the group.

For each participant, Santa OS generates a high-entropy access code. The code is displayed once in the organiser's invite panel—copy and send it privately to that participant. The participant enters the code, creates a password, confirms it, and is then linked to a Supabase Auth account. Subsequent sign-ins use the same access code plus that password.

### 6. Configure a deployed environment

For Vercel or another Node hosting platform, add the same four server environment variables (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SANTA_EVENT_ID`) and the public backend selector `NEXT_PUBLIC_SANTA_BACKEND=supabase` to the project's server environment. Redeploy after changing environment variables. Never expose the service-role value to a client bundle.

## Privacy and authorisation behaviour

- The organiser role is determined by the `admin_user_id` relationship in the event row, not by a client-side flag or user-editable metadata.
- Participant identity is determined by the authenticated Supabase user ID linked to their participant row.
- The three gift preferences are returned only to their owner and the organiser.
- Gift and roast assignments are withheld from participants until the organiser publishes a complete, unique, non-self assignment for every participant.
- A participant can see their own wishlist, public wishlists, and their assigned recipient's private wishlist after assignments are published.
- Incoming messages are returned with an anonymous sender label. Only the organiser's moderation view receives real sender identities.
- Photo files are stored in the private `santa-media` Storage bucket. The server returns signed URLs only after applying the same visibility rules as the corresponding profile or wishlist.
- Login attempts are rate-limited in Postgres (10 attempts per identity in a 15-minute window).
- Browser roles have no direct table or Storage access; all event data operations pass through the Next.js API. Open sessions refresh shared event state on window focus and every 30 seconds while visible.

This is a sensible starting security boundary for a small private event, not a substitute for a production security review. Before inviting real participants, test with separate organiser and participant accounts, confirm private wishlists and unreleased assignments are hidden, and review Supabase Auth settings and hosting logs. The current browser client stores its Supabase access/refresh session in local storage; use a strict Content Security Policy and avoid adding untrusted scripts to reduce XSS exposure.

## Local demo mode

Without `NEXT_PUBLIC_SANTA_BACKEND=supabase`, the app opens in local demo mode. Demo data remains in that browser only and does not sync to Supabase. Demo login is intended for preview, not for a real event.

- Participant: `SANTA-01` (first login asks you to create a password)
- Other demo participants: `SANTA-02` through `SANTA-20`
- Organiser: `ADMIN-DEMO`

Use a private/incognito window or clear the site's local storage to reset a local demo. Do not reuse demo access codes for the live event.

## The Monsoon Ledger integration

The game source you provided is preserved in this project:

- Main game page: `src/app/arcade/monsoon-ledger/page.tsx`
- Original computer stylesheet: `src/app/arcade/monsoon-ledger/ledger.css`
- Game state, data, components and persistence: `src/store`, `src/data`, `src/components`, `src/lib`
- Verification routes: `src/app/api/verify` and `src/app/api/resolve-succession`
- Game archive and portraits: `public/archive` and `public/evidence`

Open `/arcade/monsoon-ledger` directly or launch the Arcade application from the desktop. The embedded game retains its own local save system and is not written to the Santa OS event tables.

## Validation and production build

```bash
npm run check:playtest
npm run build
npm start
```

`npm run check:playtest` runs the supplied game's canon, syntax, milestone and API route checks. A complete Next.js production build and live Supabase connection test must be run after `npm install` and after the project credentials and event have been configured.

## Troubleshooting

- **“Supabase is not configured”** — check that `.env.local` exists at the project root and all five environment values are present, then restart `npm run dev`.
- **“No Secret Santa event is linked”** — make sure the event insert ran successfully and `SANTA_EVENT_ID` is the returned event UUID.
- **“This invite is missing its login email”** — rerun the current `supabase/schema.sql` migration. It backfills the synthetic login addresses.
- **“Login protection function is missing”** — run the current `supabase/schema.sql` in the Supabase SQL Editor.
- **Photo upload fails** — verify the private `santa-media` bucket exists (the schema creates it) and the server service-role JWT is correct.
- **Participant sees no assignment** — the organiser must complete all gift and roast assignments and publish them from the Admin Console.
