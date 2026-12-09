# Scrabbai

React + TypeScript, Tailwind CSS 4, and a Node.js/Express server backed by Neon PostgreSQL. The login and game setup screens follow the supplied visual references. All layout, component styling, responsive states, and board artwork use Tailwind utilities; fonts are bundled locally.

## Run

Requires Node.js 22.12+ (or a supported newer release).

```sh
npm install
npm run db:migrate
npm run dev
```

Open http://localhost:3000. In Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`. The current database migration has already been applied.

The `userinfo` table initially has no accounts. Click **Create an account** to make a player account. Registration signs you in and opens `/play`; subsequent logins use your **username**, not an email address. Click your avatar to log out. Do not enter plaintext passwords directly in the database: the app only accepts bcrypt hashes.

## Features

- Login/registration against the existing `public.userinfo` table: `"UID"`, `first_name`, `middle_name`, `last_name`, `username`, `password`, `roles`.
- Bcrypt password hashing, case-insensitive unique usernames, parameterized queries, and a server-assigned `player` role for new accounts. Client-provided roles are ignored.
- PostgreSQL-backed HTTP-only, SameSite=Lax sessions. Login regenerates the session ID, logout invalidates it, and session identity is checked against the database.
- A normal browser-session cookie with an eight-hour idle server expiry, or a 30-day cookie when Remember me is selected.
- Origin/header checks on authentication mutations and a per-process IP limit of 15 login/registration attempts per 15 minutes. A shared limiter is needed before running multiple app instances.
- Server and client guards for `/play`. Anonymous visits redirect to `/login`.
- Reference-matched game setup: player count, turn timer, private-game toggle, live summary, account menu, and device-local preferences.

## Admin users

Administrators land on `/admin/users` after login. The Tailwind page follows the supplied admin reference: fixed sidebar, administrator header, live user count, searchable user table, role/status filters, eight-user pagination, editing, deletion confirmation, and sign out. It uses usernames because the supplied database has no email field. Existing registration dates remain **Not recorded**; new registrations receive a timestamp.

Admin access requires `roles = 'admin'` (the legacy `administrator` spelling is also accepted). Regular registration always creates Players. The server checks the current database role for both the page and every admin API request. To explicitly grant the initial administrator from a trusted local terminal:

```sh
npm run admin:grant -- <username>
```

This grants access, records an audit event, and invalidates that account's existing sessions. Log in again afterward. It is never run automatically, and regular users cannot grant themselves admin access through the website.

Editing supports names, username, role, and Active/Suspended status. Suspension, role changes, and deletion invalidate the affected user's sessions. The current administrator cannot delete/suspend/demote their own account, and mutations preserve an active administrator. Delete is a soft delete: the account disappears from lists and cannot log in, while its database row remains recoverable. Usernames remain reserved after deletion. Passwords and password hashes are never returned by admin APIs. Administrative changes are recorded in `scrabbai_admin_audit`.

`002_admin_users.sql` adds status, registration timestamps, deletion timestamps, and the audit table. The admin sidebar contains **Users** and **Dictionary**.

## Dictionary and Excel import

Open `/admin/dictionary` to manage English and Filipino dictionary entries. The Tailwind screen follows the dictionary reference: live word count, search, language/status filters, A–Z sorting, eight-word pagination, letter counts, add/edit forms, and confirmed deletion. Words are normalized to uppercase Unicode NFC, contain 1–32 letters, and are unique within a language. The same spelling may exist in both languages. Definitions are optional and limited to 20,000 characters. Deletion retains the row for recovery and removes it from normal lists and eligibility checks. `isPlayableWord()` excludes inactive/deleted words; the match API applies the same active/non-deleted checks to every formed word.

Click **Import Excel file**, then **Download Excel template** for an example workbook. Replace the sample rows on the first worksheet with your data:

| Column | Required | Values |
| --- | --- | --- |
| Word | Yes | One word per row, letters only |
| Language | No | English or Filipino; blank uses the dialog default |
| Status | No | Active or Inactive; blank uses the dialog default |
| Definition | No | Optional meaning |

Headers go in row 1, are case-insensitive, and may be in any column order. Only the first worksheet is processed. Blank rows are ignored. Uploads must be `.xlsx`, at most 4 MB, with at most 5,000 data rows and 32 columns. Save older `.xls` files as `.xlsx` first. Formulas, hyperlinks, numbers, and date cells are rejected; use plain text. Archive expansion is bounded to 24 MB and 256 ZIP entries before parsing. The parser is the current SheetJS distribution from its official CDN; keep the pinned URL in `package.json` rather than replacing it with the older npm-registry `xlsx` package.

**Preview file** checks the workbook, shows new-word and duplicate counts, samples the first eight new words, and reports invalid row numbers (first 50). It does not change dictionary entries. All invalid rows must be fixed before confirmation. **Import words** resubmits the same file/defaults with a content hash, repeats validation and authorization, and inserts in one transaction. Duplicates in the workbook and database are skipped; existing definitions/statuses are preserved. Concurrent additions between preview and confirmation are also skipped. A completed import reports the actual inserted/skipped counts.

`003_dictionary.sql` creates `dictionary_words` and `scrabbai_dictionary_audit`. All dictionary APIs, the template, and uploads require an active administrator session. Mutations require same-origin request checks and repeat role checks inside the transaction. Uploads are held in memory, not saved to disk. Import requests are limited per process to 30 per 15 minutes.

## Game setup and join codes

`/play` offers English and Filipino, with the selected language saved in device preferences and reflected in the game summary. Enabling Private game displays a server-generated six-character code containing both letters and numbers. Copy it, click **Create game**, then share it. The reserved code becomes joinable only after creation; a draft code expires after one hour.

Other signed-in players enter the code under **Have a game code?** to join. **Create game** opens `/play/lobby/:code`, with the board, letter rack, room code, and current players. The host counts toward the selected limit of 2, 3, or 4 players. Joining locks the room row and checks capacity in the same transaction, so concurrent requests cannot add a fifth player. Rejoining the same room does not consume another seat. Members can leave, and the host can close the room. Created rooms expire after 24 hours.

`005_game_lobbies.sql` adds persistent rooms and membership tables. APIs require active authenticated users; mutations use the existing same-origin checks. Only members can read room details. A member who leaves can rejoin before the match starts if a seat remains.

## Playing a match

The host clicks **Start match** after at least two players have joined. Starting closes admission to new players. With three or four players, the server randomly draws the first player and rotates the seating order to that player; subsequent turns follow the same round robin. Two-player matches retain their existing first seat. Each player receives seven tiles from a shared 100-tile bag; only their own rack is sent to their browser. The Filipino bag replaces Q and X with two Ñ tiles worth eight points. Both bags include two zero-point blanks.

Players may place and check private drafts throughout an active match, including while waiting for their turn. Drafts never enter the stored board, scores, recent moves, or another player's response. Valid words have green outlines; unregistered words have red outlines; incomplete/checking placements use amber. Turn changes preserve drafts. If a real move occupies a draft square, only that conflicting draft tile returns to the rack; the remaining draft is checked against the updated board. **Play word** and **Pass** still require the caller's turn on the server. A prominent card above **Your tiles** announces the personal turn or draft mode. **Pass** sits under the mobile timer and beside the desktop turn heading.

On joining a lobby, each player receives one unique random color from `#ffea24`, `#9734ff`, `#30f8ff`, and `#ff3aa9`. Assignments are stored in the room's match JSON and shared with all players. Accepted tiles keep cream faces and dark green letters, with a bold three-pixel outline and soft glow in the placing player's color. They retain their original ownership when a later word crosses or extends them. Player avatars and the rack's color dot identify the assignment. Board labels/tooltips name the owner. Private drafts retain their green/red validation outlines. A player who leaves during play retains their tile color for the rest of the match. Existing rooms upgrade the old palette to the corresponding brighter colors on their next sync, preserving ownership, without a schema migration.

Select a rack tile and an empty square, or drag the tile onto the board. Pending tiles can be dragged to another empty square or back to the rack with a mouse, touch, or pen, without using **Recall**. A moved blank keeps its chosen letter. Tapping a pending tile returns it; **Recall** returns all pending tiles. Committed tiles remain fixed. The first word must cover the center. Subsequent moves must connect to the board, fill any gaps, and occupy one row or column. After a 400 ms pause in placement, a member-only API checks every formed word against active, non-deleted entries in the room's English or Filipino dictionary. Missing words produce red pending-tile outlines before submission. Incomplete placement geometry shows a hint instead of a dictionary rejection. Changed placements cancel obsolete requests and ignore old responses. **Play word** repeats authoritative validation; rejected moves keep the rack and board unchanged.

The board follows the latest supplied Scrabble reference: A–O columns, 1–15 rows, eight triple-word squares, seventeen double-word squares (including the starred center), twelve triple-letter squares, and twenty-four double-letter squares. The existing pastel styling is retained. Letter and word bonuses apply only to newly placed tiles, including cross words; using seven tiles adds 50 points. New tiles land with a small drop/bounce and smoke effect; reduced-motion preferences disable these effects.

Accepted moves refill the rack, update scores, and pass the turn. Word meanings appear only in a floating, dismissible popup that closes automatically after twelve seconds. The server extracts a short first meaning from the Neon definition, capped at 170 characters and 30 words; original dictionary definitions remain unchanged. Multiple words use previous/next controls instead of scrolling. Selecting a recent played word reopens the same compact popup without auto-dismissal. Entries without definitions show an explicit fallback.

- **Shuffle** randomizes the rack without changing its tiles. Tiles hop in an arc from their previous slots to their new slots.
- Drag a rack tile onto the left/right half of another tile to insert it before/after that tile. Drop on the rack background to move it to the end. Mouse, touch, and pen are supported; **Alt + Left / Right** moves a focused tile one position. Reordering works while waiting for a turn, stays local through game syncs and recalls, and keeps newly drawn tiles. **Shuffle** resets the personal order to its new result. Pending board tiles can be dropped directly into a chosen rack position.
- **Pass** advances to the next player. A timed-out turn passes automatically.

An accepted **Play word** replays the drop-and-smoke landing for the submitted tiles. Invalid moves leave those tiles in place with red outlines until the placement is edited. The turn clock blinks red and white at ten seconds or less. Reduced-motion mode disables hopping/dropping and uses a steady red timer warning.

Each new personal turn triggers a short synthesized chime and a vibration pattern where the browser/device supports them. Audio unlocks after interacting with the game page, and alerts do not repeat on routine syncs. The header speaker button mutes both sound and vibration; that preference is saved locally. Browser autoplay restrictions, silent settings, and unsupported vibration APIs may prevent an alert.

On phones, the full 15-column board scales to the available width, including tile letters and point values. A compact turn/timer bar stays above it, with the seven-tile rack and move controls below. **Players & moves** and **Game chat** expand the additional panels when needed; desktop keeps its side panel. The setup preview uses a centered, evenly aligned PLAY illustration.

Use the moon/sun button to switch between light and dark mode on login, registration, setup, gameplay, and admin pages. The choice is saved on the device and synchronized between tabs. Until a choice is saved, the app follows the system theme. A small startup script applies the theme before the page renders. Panels, inputs, tables, dialogs, chat, and board premium squares have dark palettes; rack/draft tiles retain cream faces and committed tiles retain their player color. Theme selection does not change the account or game state.

The shared page footer displays **Developed by Gerald Funtanar** on login, registration, setup, gameplay, administration, and session loading/error screens.

Two consecutive passes per player end the match. Emptying a rack when the bag is empty also ends it. Remaining rack points are deducted; a player who goes out receives the other players' remaining points. Leaving during play forfeits the seat and returns those tiles to the bag. With fewer than two players left, the remaining player wins. Any current member can select **End game** and confirm to close the room for everyone. The initiating player returns to `/play` immediately; other players return on their next sync, normally within two seconds. Closed or expired room links also return to game setup.

`006_match_state.sql` persists the board, bag, racks, scores, turn, and recent moves in Neon. Room-row locks serialize actions; versions reject stale moves and request IDs prevent duplicate plays/passes. Browser updates sync every two seconds, with server-controlled turn timing. Games survive page refreshes and server restarts until the room expires.

When a match finishes, a trophy dialog shows server-calculated final scores and winners. Only winning players see **You won!**; joint winners see **You tied for first!**. **View final board**, Escape, or the close button dismisses the dialog; **Final scores** above the rack reopens it. **Back to home** opens game setup while preserving the finished room. **Play again** opens a fresh lobby with the same language, capacity, timer, and access setting; the first click becomes host and other original room members join that shared lobby when they click. Concurrent clicks and retries reuse the lobby. The finished board, scores, and color assignments remain intact; new rooms draw new colors. New membership, capacity, authentication, and same-origin checks still apply.

**Game chat** appears in the right panel only while a match is playing. Current room members can send messages with Enter or the send button (Shift + Enter adds a line). Chat uses the existing two-second game sync, shows author names and timestamps, and scrolls to new messages unless the player is reading earlier ones. Messages are plain text, limited to 500 characters and 30 sends per player per minute. Retried sends use the same request ID to avoid duplicates.

Chat is kept separately from the saved match and dictionary. Nothing from the conversation is written to Neon or browser storage. Local development uses Node process memory. On Vercel, a regional Runtime Cache shares temporary chat across function instances; keys are isolated by project, environment, and deployment, and expire with the room. All functions run in Singapore, near the existing Neon database. Room-row locks serialize message writes without saving conversation contents in Postgres. The latest 100 messages are retained per room. Ending/closing a room or finishing a match clears its conversation; a server restart (local) or new deployment (Vercel) starts fresh chat. Waiting rooms, outsiders, and players who have left cannot access the chat. Cache eviction may also clear temporary chat.

Google sign-in, guest play, and password recovery remain unavailable. Players must access the same running app/server; the local development server currently binds to loopback.

## Local large-workbook imports

The browser keeps its 4 MB / 5,000-row limits. For a reviewed local workbook inside this project, the CLI supports up to 32 MB, 250,000 rows, and 128 MB of expanded ZIP data. It uses the same word validation and preserves full definitions up to 20,000 characters (`004_dictionary_definition_length.sql`).

```sh
npm run dictionary:import-local -- public/scrabbai-webster-english-dictionary.xlsx
npm run dictionary:import-local -- public/scrabbai-webster-english-dictionary.xlsx --apply --skip-invalid --actor gelatz
npm run dictionary:import-local -- public/scrabbai-filipino-tagalog-dictionary.xlsx --language Filipino --apply --skip-invalid --actor gelatz
```

The first command is a dry run. Choose `--language Filipino` for Tagalog workbooks (`--language Tagalog` is an alias); English remains the default. The CLI rejects a workbook containing words in another language instead of changing their labels. Applying requires an active administrator username; `--skip-invalid` explicitly skips nonconforming source rows and records each rejected row in a JSON report under `outputs/dictionary-imports/`. Original workbook contents are unchanged. Words with spaces, punctuation, numbers, or more than 32 letters are rejected, rather than having characters removed. New rows are inserted atomically, existing dictionary entries are preserved, staged source coverage and stored definitions are verified before commit, and a source SHA-256 plus counts are audited. Reports include the target branch, dictionary language, imported/existing counts, and rejection reasons. This is a trusted local CLI operation; it does not raise web-upload limits.

## Vercel deployment

The GitHub repository is `gelatz/scrabbai`; the Vercel project is `scrabbai` in `gelatzs-projects`. Vercel builds the React frontend with Vite and serves `dist` through its CDN. `api/index.mjs` exports the compiled Express app without starting a listener. API requests and protected game/admin routes are rewritten to that function. The function bundles `dist/index.html` for the existing session-protected SPA responses. Node 26 and the Singapore region are pinned in the deployment configuration. Local `npm run dev` and `npm start` remain available.

Set `DATABASE_URL`, `SESSION_SECRET`, `SESSION_COOKIE_SECURE=true`, and `NEON_BRANCH=production` as production environment variables in Vercel. Keep credentials out of Git and client-side variable prefixes. The direct migration URL is only needed locally. Vercel proxy headers are trusted for HTTPS session cookies and same-origin checks. No migrations run during deployment; apply reviewed migrations separately with the local migration command.

Web Excel uploads are limited to 4 MB to fit within Vercel's request-body limit. The local bulk import command retains its 32 MB limit. Raw workbooks, import reports, generated assets, local credentials, and `.vercel` metadata are excluded from Git/deployment uploads. The already imported dictionaries remain in Neon.

The initial release is staged with `vercel deploy --prod --skip-domain`, verified, then promoted using `vercel promote`. Git pushes to `main` deploy future production releases once the GitHub repository connection is enabled. Preview credentials are separate from production and are not provisioned automatically.

## Database and configuration

Linked project: `curly-brook-86206159`, organization `org-super-tree-33214250`, branch `production`. `neon.ts` declares the project services; `.neon` keeps the local branch link. Managed Neon Auth is not enabled: this application uses the provided `userinfo` structure.

The server reads existing process variables first, then `.env.local`, then `.env`. Secrets and the local project link are gitignored. Never use a `VITE_` prefix for database credentials or session secrets.

- `DATABASE_URL`: pooled application connection.
- `DATABASE_URL_UNPOOLED`: direct migration connection.
- `SESSION_SECRET`: random secret of at least 32 characters. Already generated in the local ignored environment file; keep it stable across restarts and consistent across instances.
- `PORT`: defaults to 3000; the server binds to loopback.
- `SESSION_COOKIE_SECURE=true`: use with HTTPS. `NODE_ENV=production` also enables Secure cookies. Local `npm start` works over HTTP when `NODE_ENV` is unset.
- `APP_ORIGIN`: optional canonical origin for POST origin checks.
- `TRUST_PROXY=1`: enable only behind one trusted reverse proxy.
- `SCRABBAI_ENV_FILE`: optional explicit environment file, used for isolated tests instead of loading the normal local environment.

`server/db.ts` provides the shared PostgreSQL pool and enforces certificate verification. Migrations in `migrations/` run transactionally with an advisory lock and a recorded version. `001_auth.sql` adds the UID sequence, username uniqueness, and `scrabbai_sessions`; it preserves your existing `userinfo` columns. `scrabbai_migrations` records applied versions. No application schema changes run automatically at server startup.

```sh
npm run db:check
npm run db:migrate
npm run build
npm start
```

`db:check` runs read-only `SELECT 1`. Restart the server after changing environment variables. `neon env pull` refreshes the linked branch's Neon variables; preserve your local `SESSION_SECRET` when refreshing configuration. On another machine, link the same Neon project and supply a fresh local environment before running the app.

## Authentication tests

The integration suite uses a temporary Neon branch named `scrabbai-auth-verification`, which is configured to expire automatically. It refuses to run against `production`. A separate ignored `.env.auth-test.local` holds that branch's credentials. It creates a synthetic account and removes it after the checks.

```powershell
$env:SCRABBAI_ENV_FILE = '.env.auth-test.local'
npm.cmd run db:migrate
npm.cmd run test:auth
npm.cmd run test:admin
npm.cmd run test:dictionary
npm.cmd run test:games
npm.cmd run test:match
Remove-Item Env:SCRABBAI_ENV_FILE
```

Tests cover authentication/session behavior, administrator user management, dictionary CRUD/imports, game codes and concurrent room capacity, private racks, shuffle/rotation, placement geometry, premium scoring, blanks, dictionary definitions, rejected moves, turn progression, duplicate/concurrent actions, and timer expiry. If the temporary branch has expired, create a fresh isolated branch and pull its credentials into the test file; never point tests at production.
