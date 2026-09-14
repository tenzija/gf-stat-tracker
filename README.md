# Love Arcade

A single-page Next.js + TypeScript gift for **My Angel**. A pink pixel-art sticker scrapbook with Hello Kitty, My Melody, Cinnamoroll, and Kuromi, personal notes, and a celebration for every three positive stickers.

## Run locally

Requires **Node.js 24+** and npm.

```sh
npm ci
npm run setup
npm run dev
```

Open **http://localhost:3000**. Setup generates an owner password and salted scrypt hash; the password is saved in `data/owner-access.txt`. Click **Owner access** in the footer to sign in. Save the password in your password manager, then delete that text file. Setup preserves existing `.env.local` files.

The project has already been set up in this workspace. No default or publicly known password is shipped. `.env.local`, the initial password file, and the database are excluded from Git.

## The gift

- Her view includes a sticker collection with notes and filters, scores, milestone badges, four interactive character cheers, a surprise message, and your personal dedication.
- Owner mode adds a plus or minus sticker, chooses its character, and requires a short note. You can change her nickname and the love note, or download a JSON keepsake containing the whole board.
- The score is `positive stickers − minus stickers`. Every third **positive** sticker unlocks a celebration: 3, 6, 9, 12, 15, and so on. Minus stickers do not subtract positive progress or erase earned milestones.
- Each milestone can be replayed. Her device checks for new stickers every 15 seconds while the page is visible, and refreshes on focus. Newly received achievements celebrate once per browser; achievements remain stored on the server.
- Sound starts off. Both sound and motion have controls; system reduced-motion settings are respected. These preferences and the last seen celebration are the only browser-local state.
- The board starts empty. Decorative preview stickers are not presented as earned moments.
- The scrapbook loads the latest 60 entries initially, then up to 1,000 on request. All scores, milestones, and owner exports include the full history.

## Production hosting

This is a **real Next.js App Router app running on Node**, with SQLite storage through `better-sqlite3`. The driver uses the existing database file and schema; switching from Node's experimental `node:sqlite` API requires no data migration or reset. Deploy one instance on a persistent disk, or use the included Docker image and volume. It is not a static export and must not run on ephemeral serverless storage. A future multi-instance deployment should migrate storage and rate limiting to a shared database.

`better-sqlite3` includes a native binary. Run `npm ci` on the target operating system and Node version instead of copying `node_modules` between platforms. The Docker build installs its own Linux dependencies.

1. Set `APP_URL` in `.env.local` or your hosting environment to the exact public **HTTPS** origin. This controls trusted mutation origins and absolute social-card URLs.
2. Supply `OWNER_PASSWORD_HASH` from setup as a server-side secret. Never use a `NEXT_PUBLIC_` prefix. Changing the hash immediately invalidates all existing owner sessions.
3. Mount persistent storage at `DATABASE_PATH`. Keep it outside `public/`, and back it up. Use a SQLite-aware backup or stop the app before copying the database and its WAL files; the JSON keepsake is also useful for a readable export.
4. Run the build and production server, or `docker compose up --build -d`. The compose service binds to loopback; place an HTTPS reverse proxy in front of it.
5. Open the live link on both phones and verify login, sticker creation, and the third-plus celebration before gifting it.

```sh
npm run build
npm run start
```

The Docker build excludes credentials and data, runs as an unprivileged user, and includes a health check. Docker itself has not been exercised in this workspace. No website has been published or externally hosted as part of this local implementation.

Anyone with the deployed URL can view the scrapbook. Only the owner can mutate it. The page asks search engines not to index it; this is **not** viewer authentication. Deploy behind an access gate if the viewing link also needs to be private.

Login uses rate limits stored in SQLite, random server sessions stored as hashes, HttpOnly/SameSite=Strict cookies, secure cookies in production, and exact Origin validation. Sessions expire after seven days. The default login limit is shared by this single-owner app. Only enable `TRUST_PROXY=true` if your reverse proxy strips and overwrites `X-Forwarded-For`.

## Validation

```sh
npm run typecheck
npm run lint
npm run test
npm run build
```

After building, `npm run test:smoke` boots the compiled app on port 3100 with a separate database and checks the actual HTTP login, sticker, milestone, metadata, asset, export, and logout flows.

The automated suite uses an isolated in-memory database and covers authorization, origin validation, input bounds, rate limits, session expiry/revocation, duplicate-request safety, transactions, scoring, recurring milestones, and exports. It never writes sample entries into the gift's database.

Responsive breakpoints cover small phones through desktop; images have explicit dimensions and responsive sizes, fonts are served locally, and confetti loads only when needed. The application uses native dialog focus trapping, accessible form labels, keyboard focus outlines, and a skip link. Browser/device visual testing must still be completed because no browser connection was available during implementation.

## Artwork and sharing

The app ships its real picnic illustration, custom Open Graph/X sharing card, pixel-heart favicon, Apple icon, and web manifest. No stock placeholders or runtime image hotlinks. `public/og.png` is personalized for **My Angel**; if you change the nickname substantially, update the artwork too.

Artwork sources, generation prompts, and preparation notes are in [docs/ARTWORK.md](docs/ARTWORK.md). Character artwork belongs to Sanrio; this is a personal fan gift and is not affiliated with Sanrio. The repository's source-code license does not grant rights to third-party characters or artwork.

## Structure

```text
src/app/           Single-page app, metadata, error states, and API routes
src/components/    Sticker scrapbook, owner dialogs, and celebrations
src/lib/           Shared types, SQLite storage, authentication, request validation
public/            Local artwork, optimized characters, social card, and icons
scripts/           Credential setup and asset preparation
tests/             Isolated behavior and security tests
```
