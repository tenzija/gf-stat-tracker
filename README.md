# Love Arcade

A single-page Next.js + TypeScript gift for **My Angel**. A pink pixel-art sticker scrapbook with Hello Kitty, My Melody, Cinnamoroll, and Kuromi, personal notes, and a celebration for every three positive stickers.

## Run locally

Requires **Node.js 24+** and npm.

```sh
npm ci
npm run setup
npm run db:check
npm run dev
```

Open **http://localhost:3000**. Setup generates an owner password and salted scrypt hash; the password is saved in `data/owner-access.txt`. Click **Owner access** in the footer to sign in. Save the password in your password manager, then delete that text file. Setup preserves existing `.env.local` files.

Set `MONGODB_URI` in `.env.local` to the complete Atlas connection string and `MONGODB_DB=love_arcade` before checking the connection or running the app. `npm run db:check` authenticates, pings the database, and checks transaction support without writing data. Use the same server-only environment variables on your host. Credentials are never included in client bundles.

The owner password is separate from your MongoDB database-user password. No default or publicly known owner password is shipped. `.env.local`, the initial password file, legacy databases, and test-server downloads are excluded from Git.

## The gift

- Her view includes a sticker collection with notes and filters, scores, milestone badges, four interactive character cheers, a surprise message, and your personal dedication.
- Owner mode adds a plus or minus sticker, chooses its character, and requires a short note. You can change her nickname and the love note, or download a JSON keepsake containing the whole board.
- The score is `positive stickers − minus stickers`. Every third **positive** sticker unlocks a celebration: 3, 6, 9, 12, 15, and so on. Minus stickers do not subtract positive progress or erase earned milestones.
- Each milestone can be replayed. Her device checks for new stickers every 15 seconds while the page is visible, and refreshes on focus. Newly received achievements celebrate once per browser; achievements remain stored on the server.
- Sound starts off. Both sound and motion have controls; system reduced-motion settings are respected. These preferences and the last seen celebration are the only browser-local state.
- The board starts empty. Decorative preview stickers are not presented as earned moments.
- The scrapbook loads the latest 60 entries initially, then up to 1,000 on request. All scores, milestones, and owner exports include the full history.

## Production hosting

This is a **Next.js App Router app running on Node**, using the official MongoDB driver. Atlas stores the board, stickers, milestones, owner sessions, and login/write limits. The running app needs no SQLite binary or persistent local volume. Use a transaction-capable replica set or sharded cluster; Atlas supports this configuration. A standalone local `mongod` is insufficient.

The server reuses a bounded connection pool across requests and hot reloads. Sticker writes update the counters, record, and earned milestone in one transaction; concurrent awards and duplicate retries cannot double-count a sticker or skip a milestone. Reads use a consistent snapshot. Sessions and rate-limit records have TTL indexes; expiration is also enforced explicitly, without waiting for TTL cleanup. Connection failures return a controlled error rather than silently switching databases or returning an empty board.

1. Set `APP_URL` in `.env.local` or your hosting environment to the exact public **HTTPS** origin. This controls trusted mutation origins and absolute social-card URLs.
2. Supply `OWNER_PASSWORD_HASH` from setup as a server-side secret. Never use a `NEXT_PUBLIC_` prefix. Changing the hash immediately invalidates all existing owner sessions.
3. Supply `MONGODB_URI` and `MONGODB_DB`. Give the Atlas database user read/write access to this app's database, including index creation, and allow your server's outbound IP in Atlas Network Access. Enable backups in Atlas according to your plan; owner JSON exports provide an additional readable keepsake.
4. Run the build and production server, or `docker compose up --build -d`. The compose service binds to loopback; place an HTTPS reverse proxy in front of it.
5. Open the live link on both phones and verify login, sticker creation, and the third-plus celebration before gifting it.

```sh
npm run build
npm run start
```

Before running `npm run start`, stop `npm run dev` (or an earlier production server) with **Ctrl+C** in its terminal. Both use port 3000, so running them together produces `EADDRINUSE: address already in use :::3000`. The build can succeed while the development server is still running.

If you intentionally need both servers, use `npm run start -- --port 3001` and open `http://localhost:3001`. Set `APP_URL` to that exact origin for local production testing so owner actions pass origin validation; restore your public HTTPS origin before deploying.

Local production builds use Next.js's default output for `npm run start`. The Dockerfile sets `BUILD_STANDALONE=true` during its build to generate the standalone server used by the container.

The Docker build excludes credentials and data, runs as an unprivileged user, and includes a health check. Compose reads the MongoDB credentials from `.env.local`; no local database volume is needed. Builds do not contact MongoDB. Docker itself has not been exercised in this workspace. No website has been published as part of the local implementation.

Both `mongodb+srv://` and standard `mongodb://` Atlas URIs are supported. If Node reports `querySrv ECONNREFUSED` while Windows DNS succeeds, use Atlas's equivalent standard connection string with all seed hosts, TLS, the replica-set name, and authentication database. Do not disable TLS to resolve a DNS error. Keep credentials out of committed files and shell command history.

Anyone with the deployed URL can view the scrapbook. Only the owner can mutate it. The page asks search engines not to index it; this is **not** viewer authentication. Deploy behind an access gate if the viewing link also needs to be private.

Login uses rate limits stored atomically in MongoDB, random server sessions stored as hashes, HttpOnly/SameSite=Strict cookies, secure cookies in production, and exact Origin validation. Sessions expire after seven days. The default login limit is shared by this single-owner app. Only enable `TRUST_PROXY=true` if your reverse proxy strips and overwrites `X-Forwarded-For`.

## Import an existing SQLite board

Run `npm run migrate:sqlite` once after configuring MongoDB. It reads `SQLITE_IMPORT_PATH` (default `./data/love-arcade.sqlite`) in read-only mode, validates the history, and imports the nickname, dedication, stickers, dates, IDs, and milestones in one transaction. The source file is preserved. Repeating an identical import is a no-op; a different or occupied MongoDB board is never overwritten. Keep the SQLite file until you have verified the imported board.

The importer requires development dependencies (`npm ci`, not `npm ci --omit=dev`). `better-sqlite3` is retained only for this migration tool and its tests; it is not used by the running app. Existing SQLite sessions are not transferred: sign in again using the same owner password.

## Validation

```sh
npm run typecheck
npm run lint
npm run test
npm run build
```

After building, `npm run test:smoke` boots the compiled app on port 3100 with its own local MongoDB replica set and checks the actual HTTP login, sticker, milestone, metadata, asset, export, and logout flows.

Tests start a real, isolated MongoDB replica set bound to loopback and override any inherited MongoDB credentials. They never use your Atlas cluster. The first run downloads a MongoDB server binary into ignored `test-results/mongodb-binaries`; later runs reuse it. Replica-set data is temporary and removed when the test server stops.

The suite covers authorization, origin validation, input bounds, concurrent rate limits, expiry/revocation, duplicate-request safety, rollback, concurrent milestone awards, exports, and safe/idempotent SQLite imports.

Responsive breakpoints cover small phones through desktop; images have explicit dimensions and responsive sizes, fonts are served locally, and confetti loads only when needed. The application uses native dialog focus trapping, accessible form labels, keyboard focus outlines, and a skip link. Browser/device visual testing must still be completed because no browser connection was available during implementation.

## Artwork and sharing

The app ships its real picnic illustration, custom Open Graph/X sharing card, pixel-heart favicon, Apple icon, and web manifest. No stock placeholders or runtime image hotlinks. `public/og.png` is personalized for **My Angel**; if you change the nickname substantially, update the artwork too.

Artwork sources, generation prompts, and preparation notes are in [docs/ARTWORK.md](docs/ARTWORK.md). Character artwork belongs to Sanrio; this is a personal fan gift and is not affiliated with Sanrio. The repository's source-code license does not grant rights to third-party characters or artwork.

## Structure

```text
src/app/           Single-page app, metadata, error states, and API routes
src/components/    Sticker scrapbook, owner dialogs, and celebrations
src/lib/           Shared types, MongoDB storage, authentication, request validation
public/            Local artwork, optimized characters, social card, and icons
scripts/           Credential setup, connection check, SQLite importer, and assets
tests/             Isolated behavior and security tests
```
