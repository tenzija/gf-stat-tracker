# Love Arcade

A single-page Next.js + TypeScript gift for **My Sarica Bubamarica**. A pink pixel-art sticker scrapbook with Hello Kitty, My Melody, Cinnamoroll, and Kuromi, personal notes, and a celebration for every three positive stickers.

## Fresh gift deployment

The gift's initial nickname and dedication, page metadata, installed-app name, and generated sharing card use `GIFT_NAME` and `GIFT_DEDICATION`, with defaults in `src/lib/gift.ts`. Set these before building. Owner mode can still edit the board's nickname and dedication; those edits do not change deployment metadata until you update its environment and redeploy.

To start a separate gift using the cluster connection in your existing `.env.local`:

```sh
npm run setup:fresh -- --project sarica-bubamarica
```

This creates new production and development databases with zero scores and no memories, photos, letters, wishes, progress, sessions, or invitations. It preserves the original database and backs up `.env.local` to `data/fresh-start/sarica-bubamarica/previous.env.local`. Local development switches to the new development database. The new password is in `data/fresh-start/sarica-bubamarica/owner-access.txt`; save it in your password manager. Repeating the command reuses the same setup and credentials without resetting progress. It refuses unrelated occupied databases.

If you will configure MongoDB during deployment, prepare the files without connecting:

```sh
npm run setup:fresh -- --project sarica-bubamarica --prepare-only
```

This generates the same password and separate database names, and switches local configuration to the new development database. It does **not** create or verify either database. An incomplete connection string is left blank in the production environment file; fill `MONGODB_URI` with the complete new Atlas URI in Vercel. Your local URI template remains in `.env.local` for editing. The app initializes the empty database and its indexes on its first successful connection; no migration or reset command is needed after deploying. Preparation can be repeated without rotating the password. The connecting setup command deliberately refuses an already-used database without its setup marker.

After setup succeeds, create a **new** Vercel project in your personal account, using the Next.js preset and Node.js **24.x**. Import the variables from the private `data/fresh-start/sarica-bubamarica/.env.production` file into its **Production** environment. If entering values individually, omit the surrounding quotation marks. Set `APP_URL` to the actual production origin, then deploy from your Git repository or with `vercel --prod`. Environment changes require a redeployment. The `.vercelignore` file excludes local credentials, backups, and test data from CLI deployment uploads. Configure a separate database and matching origin before enabling Preview deployments; do not reuse production credentials there.

If the previous Atlas cluster was deleted, create a new **Free** cluster and a database user first, then replace only `MONGODB_URI` in `.env.local` with its complete connection string before running fresh setup. Do not load sample data. The setup command picks up the updated connection string, including when resuming an earlier failed attempt. Allow your local machine and Vercel to connect through Atlas Network Access. See [Atlas's Free cluster guide](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/) and [Vercel connection guidance](https://www.mongodb.com/docs/atlas/reference/partner-integrations/vercel/).

Open the new site's **Owner access** in the footer and sign in with the new password. Generate a fresh private invitation for her from Owner mode. The old site's invitation links and sessions do not grant access to the new database. No previous deployment is modified or deleted by fresh setup.

## Run locally

Requires **Node.js 24.x** and npm. The package engine pins this major version so Vercel uses the same runtime family as local validation.

```sh
npm ci
npm run setup
npm run db:check
npm run dev
```

Open **http://localhost:3000**. Setup generates an owner password and salted scrypt hash; the password is saved in `data/owner-access.txt`. Click **Owner access** in the footer to sign in. Save the password in your password manager, then delete that text file. Setup preserves existing `.env.local` files.

Set `MONGODB_URI` in `.env.local` to the complete Atlas connection string before checking the connection or running the app. Fresh setup selects separate database names automatically; retain them. For a standalone installation, choose your own `MONGODB_DB` (the default is `love_arcade`). `npm run db:check` authenticates, pings the database, and checks transaction support without writing data. Credentials are never included in client bundles.

The owner password is separate from your MongoDB database-user password. No default or publicly known owner password is shipped. `.env.local`, the initial password file, legacy databases, and test-server downloads are excluded from Git.

## The gift

- Her view includes a sticker collection with notes and filters, scores, milestone badges, four interactive character cheers, a surprise message, and your personal dedication.
- Owner mode adds a plus or minus sticker, chooses its character, and requires a short note. You can change her nickname and the love note, or download a JSON keepsake containing the whole board.
- The score is `positive stickers − minus stickers`. Every third **positive** sticker unlocks a celebration: 3, 6, 9, 12, 15, and so on. Minus stickers do not subtract positive progress or erase earned milestones.
- Each milestone can be replayed. Her device checks for new stickers every 15 seconds while the page is visible, and refreshes on focus. Newly received achievements celebrate once per browser; achievements remain stored on the server.
- Sound starts off. Both sound and motion have controls; system reduced-motion settings are respected. Preferences and the last seen celebration are saved on each device. Her invitation now synchronizes letter read bookmarks and activity reads through MongoDB; visitors retain local letter bookmarks. Actual memories, letters, photos, and conversations are stored in MongoDB.
- The board starts empty. Decorative preview stickers are not presented as earned moments.
- The scrapbook loads the latest 60 entries initially, then up to 1,000 on request. All scores, milestones, and owner exports include the full history.

## Letters, replies, and photo memories

No new environment variables or external storage service are needed. Deploy this update using the existing MongoDB and owner settings. New collections and indexes are created automatically, and existing stickers and milestones are preserved. The bedroom, companion, and wish jar use these same settings too.

1. **Write a love letter:** unlock Owner mode, scroll to **Your little letterbox**, and choose **Write a letter**. Add an “Open when…” title, choose a character, and write up to 4,000 characters. **Seal with love** publishes it immediately. Open a letter and select **Edit letter** to change or remove it. The letterbox holds up to 100 letters; her invitation synchronizes opened status across devices, while visitor bookmarks remain local.
2. **Invite her:** open **Personalize → Her own little key → Create a fresh invitation**, confirm, and privately send her the generated link. Opening it unlocks reactions, replies, decorating, daily hellos, and the private wish jar on that browser without your owner password. The token travels in the URL fragment, is immediately removed from the address bar, and is stored in an HttpOnly cookie; only its hash is stored in MongoDB. The invitation lasts up to a year. Creating another link, revoking access, or changing the owner password invalidates previous invitations/devices. She can use **Lock my personal access** on a shared device.
3. **React and chat:** she opens a sticker, picks a reaction, or writes a reply of up to 500 characters. Tapping the selected reaction removes it. You can reply in Owner mode. She can remove her own replies; you can remove either person's replies. Each moment supports up to 100 replies. Conversations refresh while open and never change scores or milestones.
4. **Add a photo:** select an optional JPG, PNG, or WebP image when adding a sticker. For older stickers, open the moment in Owner mode and choose **Add a photo** or **Change photo**. Save the change; removing/replacing a photo never removes its sticker or changes the score. The **Photo memories** filter shows photos among the currently loaded stickers; use **More little moments** to include older entries.
5. **Keep a backup:** the JSON keepsake export includes full letters, reactions, replies, room customization/equipment/ambience, daily hello progress, private wishes, private repair histories, and synchronized read bookmarks (format version 5). Photo bytes are separate: use **Download photo** in each moment, and enable Atlas backups for the full database.

The board, letters, published photos, reaction summaries, and bedroom remain readable by anyone with the board URL. Reply text, wishes, and repair reflections require owner or invitation access. An invitation permits reactions, replies, decorating, daily hellos, wish creation/editing, and repair reflections; it never grants permission to award stickers, edit letters/settings, upload photos, export the board, plan/fulfill wishes, or acknowledge repairs.

Photos are prepared in the browser and validated/re-encoded on the server. Input files can be up to 20 MB in the picker; uploads are capped at 3 MB, resized to at most 1,600 pixels on the longest side, and stored as WebP (at most 1.5 MB per photo). EXIF/location data is removed. HEIC and animated formats are not supported; export those as a still JPG first. Unattached uploads are owner-only and expire after 24 hours; attached images are retained. Replacing/removing an attached image deletes the old file. Photo storage counts toward your Atlas storage allowance.

## Her pixel bedroom, companion, and wish jar

Open **Her world** in the navigation, or scroll to **Your cozy little corner**. There are no additional environment variables, paid services, migrations, or asset uploads to configure. Existing invitations automatically unlock these features. The new `rooms` and `wishes` MongoDB collections are created when first used; existing sticker history stays intact.

1. **Enter your bedroom:** a real Three.js voxel diorama with orbit/zoom controls, a bed, desk, gaming chair, PC, pixel screens, window, shelf, rug, plant, and pouf. Choose **Decorate my room**, adjust colors and wall decorations, then **Save my room**. Changes preview immediately; saving persists across devices. Closing with unsaved changes offers a discard prompt. If another device saves first, reload the saved room rather than overwriting it.
2. **Build her gaming setup:** the Gaming setup tab upgrades from a cozy single monitor to dual screens, a streaming mic/ring light, and a triple-screen studio. Locked items show the required milestone count. A milestone is **three positive stickers**; minus stickers never remove these unlocks.
3. **Make her avatar:** customize skin tone, hair color/style, outfit color, and a bow or gamer headphones. This human avatar is separate from her companion.
4. **Meet her companion:** pick a voxel Hello Kitty, My Melody, Cinnamoroll, or Kuromi, give it a name, and choose an accessory/color. **Play with…** triggers a happy dance and pixel heart, with a kind little message. The companion never loses happiness or punishes time away.
5. **Arrange the room:** expand **Arrange your room**, choose an item (or tap it in the scene), then tap an empty floor spot or use the direction/rotation buttons. Furniture stays within the room and solid pieces cannot overlap. **Reset furniture layout** restores the starting arrangement as an unsaved preview.
6. **Collect a daily hello:** one shared hello per calendar day, checked by the server in **Europe/Belgrade**. Three total visit days unlock a flower; seven unlock a star accessory. Any days count, with no streak to lose. Owner mode can also collect a hello. Daily gifts never change sticker scores or sparkle milestones.
7. **Make a wish:** she opens **Your wish jar**, writes up to 280 characters, and chooses Time together, A little treat, or A big dream. She can edit/remove her own waiting wishes. In Owner mode, **Pick a wish** selects a random waiting wish to consider; **Open wish** lets you add a note, **Make a plan**, or mark **It came true**. Picking does not change its status automatically. The jar holds 100 wishes including fulfilled ones; remove an old wish to make space. Only the two authenticated roles can see wish text. Wishes never appear in public board or room responses.

| Sparkle milestones | New room treasures                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| 0                  | Complete starter bedroom, rose/lilac palettes, all four companions, all avatar hair/skin choices, basic bow |
| 1                  | Dual monitors, Cloud nine palette, companion headphones                                                     |
| 2                  | Matcha fairy palette, cloud wall art                                                                        |
| 3                  | Streaming setup, Peach sunrise palette                                                                      |
| 4                  | Star wall art                                                                                               |
| 5                  | Companion crown                                                                                             |
| 6                  | Triple-screen celestial studio                                                                              |
| 8                  | Moonlight wall decorations                                                                                  |

The 3D code loads only when opening the bedroom. Geometry is batched by material, rendering pauses offscreen/in background tabs, and GPU resources are released on close. Mobile touch controls, keyboard decoration controls, reduced motion, and the app's motion setting are supported. If WebGL2 is unavailable or a context is lost, a simple fallback keeps all customization and save controls usable. The room renders procedurally with no external model/CDN requests. Public visitors can look around but cannot save, claim gifts, or see wishes.

## Her living bedroom and personal welcome

The welcome card is now the front door to her world. **Step into your room** opens Explore mode. On mobile, the bottom navigation opens Home, Room, Memories, or Wishes without scrolling through the whole scrapbook.

1. **Explore the room:** tap the voxel mailbox for her next unread letter, the wall picture for the photo gallery, the tiny shelf jar for wishes, the wall cabinet or equipped treasure for her collection, and the PC for gaming setup customization. All destinations have labeled buttons alongside the scene, including in the WebGL fallback. Returning from a letter, gallery or jar opened in the bedroom returns to Explore mode. Browser/phone Back closes the top dialog; unsaved room changes still require a decision.
2. **Choose the light:** Auto follows Belgrade's day (morning 07:00–17:00, sunset 17:00–21:00, night 21:00–07:00, including daylight-saving changes). Morning, Sunset and Night can also be selected directly. Choose **Save my room** to sync the setting across devices. Existing rooms default to Auto without resetting their layout or progress.
3. **Enjoy a little company:** the companion takes a short safe walk near its saved position in Explore mode, settles on a cushion at night, and carries an envelope when she has an unread letter. Walking pauses while decorating, with reduced motion, or while the app's animations are off. It never changes the saved furniture layout. Objects remain accessible through the labeled controls.
4. **See what's waiting:** invitation holders get a private **Today, just for you** card for unread letters, plus stickers, milestones, planned/fulfilled wishes, owner replies and acknowledged repairs. Open **See all my updates** to browse twelve at a time or mark individual updates read. Existing history is eligible when first using this feature. Read state belongs to the role and syncs across her invited devices; editing a letter makes its new version unread. Reading through the letterbox also updates its bookmark. Activity cards are marked read when opened from the welcome/inbox, or explicitly marked read; pending Owner tasks cannot be dismissed this way. Updates refresh on focus, visibility changes and every 30 seconds while visible.
5. **Revisit a real memory:** when there are older positive photo stickers, a daily throwback offers one actual photo moment. It is selected consistently for that day from the eligible collection. **Memories** opens a gallery of all published photo stickers, paged in groups of 24, including photos older than the scrapbook's first 60 entries. It has the same public visibility as published photos on the board; unattached uploads are never listed.
6. **Use the Owner inbox:** sign in and choose **Owner inbox** in the toolbar or welcome card. Her waiting wishes and submitted repair reflections stay there until planned/fulfilled or acknowledged; her replies can be opened or marked read. Each card leads directly to the relevant wish or sticker, including older stickers. Inbox text and read markers are never sent to unauthenticated visitors.

The `activity_reads` collection stores versioned read receipts, not invitation credentials. The feed is derived from existing records, so resolved/deleted items are not left behind as stale tasks. New indexes are initialized automatically. The update uses the existing environment variables and invitation links; no manual migration or new external service is required.

## Sparkle treasures and little repair quests

Every **Your sparkle journey** tier unlocks one exact, permanent collectible at three more positive stickers. The journey shows its name, rarity, and destination; replay a milestone and choose **See my treasure**, or use **Open my treasure collection**. All existing positive progress counts automatically. There is no claim deadline, random drop chance, or currency to spend.

| Journey tiers | Positive stickers | Rarity    |
| ------------- | ----------------- | --------- |
| 1–3           | 3–9               | Sweet     |
| 4–7           | 12–21             | Rare      |
| 8–11          | 24–33             | Epic      |
| 12–19         | 36–57             | Legendary |
| 20–39         | 60–117            | Mythic    |
| 40+           | 120+              | Celestial |

The first twenty tiers alternate ten room models and ten companion models: strawberry lanterns, gardens, moon music boxes, fountains, hologram hearts, castles, crystal trees, star portals, galaxy globes and palaces; capes, star spectacles, fairy/butterfly/seraph wings, tiaras, star orbits, halos and an angel aura. Higher rarity adds finer gold details, crystals, floating gems and constellations. Later tiers continue with numbered, engraved color editions of these models; rarity never resets between editions. Each tier has its own stable reward, with no finite end to the collection within supported integer limits.

In the bedroom, open **Treasure collection**, choose an earned item, then **Save my room**. One tier collectible can be equipped for the room and one for the companion. Companion treasures layer with ordinary accessories. Room collectibles have a movable **Treasure stand** under **Arrange your room**. You can remove/swap equipped items without losing ownership. The server checks the earned tier, destination slot, and furniture placement on every save; existing saved rooms are upgraded automatically without resetting their customization.

Minus stickers now offer an **optional private repair quest**:

1. She opens **Do-overs → a minus sticker**, chooses a heart-to-heart, thoughtful gesture, or fresh approach, then shares a reflection (up to 600 characters), a next step (up to 280), or both through her invitation. She can update it while it is awaiting acknowledgement. There is no deadline.
2. In Owner mode, open that sticker, read her reflection, add a kind note, and choose **Acknowledge & mend**. Only the owner can acknowledge, and only after she has submitted a reflection or plan. The completed story is kept as an immutable private keepsake. Drafts have close protection; concurrent edits ask you to reload rather than overwrite another device.
3. The first acknowledged repair unlocks a **mended-heart shelf ornament and companion charm** in Treasure collection. Equip either or both and save. The heart has little gold seams. More repairs keep more private stories, but do not create rarer items or a competing score.

Original minus stickers, notes, scores, positive progress, and earned treasures are preserved. Repair text and acknowledgement notes are never added to public board or room responses. The number of mended stories is only included in authenticated room responses and owner exports; equipped ornaments remain visible with the public bedroom. Existing invitations work unchanged. No new environment variables or manual database migration are required; the `repairs` collection/index is created automatically. Replica-set transactions and revision checks prevent duplicate submissions/acknowledgements and duplicate mended counts.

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

The Docker build excludes credentials and data, runs as an unprivileged user, and includes a health check. Compose reads the MongoDB credentials from `.env.local`; no local database volume is needed. Builds do not contact MongoDB. Docker itself has not been exercised in this workspace.

Both `mongodb+srv://` and standard `mongodb://` Atlas URIs are supported. If Node reports `querySrv ECONNREFUSED` while Windows DNS succeeds, use Atlas's equivalent standard connection string with all seed hosts, TLS, the replica-set name, and authentication database. Do not disable TLS to resolve a DNS error. Keep credentials out of committed files and shell command history.

Anyone with the deployed URL can view the scrapbook. Only the owner can award stickers or manage its content; invitation holders can react, reply, decorate, collect daily hellos, and add private wishes. Only the owner plans or fulfills wishes. The page asks search engines not to index it; this is **not** viewer authentication. Deploy behind an access gate if the viewing link also needs to be private.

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

`npm run test:browser` additionally runs headless Playwright checks for owner login, letter creation/reading/editing, real photo uploads, invitations, reactions, replies, persistence, and revocation at desktop, 390px, and 320px mobile widths. It also checks a rendered WebGL room, saved avatar/companion/setup, furniture movement, daily gifts, private wish planning/fulfillment, unsaved-change protection, and saving without WebGL. Treasure checks render all twenty models and higher-tier editions, replay reward reveals, save equipment across devices, and exercise private repair submission, acknowledgement and mended-heart equipment. High-tier fixtures are inserted only into the harness's disposable loopback database. It checks horizontal overflow and browser errors and saves screenshots in ignored `test-results/screenshots`. On Windows it uses installed Microsoft Edge; on other systems install Chromium first with `npx playwright install chromium`. Living-world checks cover saved day/night ambience, room-to-letter navigation, synchronized letter reads, the Owner inbox, photo gallery, actual 3D mailbox picking, mobile Back navigation and dirty-draft protection. These tests also use the disposable test database, never your live board.

Tests start a real, isolated MongoDB replica set bound to loopback and override any inherited MongoDB credentials. They never use your Atlas cluster. The first run downloads a MongoDB server binary into ignored `test-results/mongodb-binaries`; later runs reuse it. Replica-set data is temporary and removed when the test server stops.

The suite covers authorization, origin validation, input bounds, concurrent rate limits, expiry/revocation, duplicate-request safety, rollback, concurrent milestone awards, letter management, private invitation permissions, concurrent replies, image decoding/EXIF removal, photo replacement, exports, safe/idempotent SQLite imports, room permissions/unlocks/layout validation, concurrent room saves and daily gifts, timezone boundaries, private wish roles, and jar limits.

Responsive breakpoints cover small phones through desktop; images have explicit dimensions, fonts are served locally, and confetti loads only when needed. The application uses native dialog focus trapping, accessible form labels, keyboard focus outlines, and a skip link. The keepsake update has been tested in headless Edge at desktop and mobile viewport sizes; a final check on your actual phones, especially iOS/Safari, is still useful.

## Artwork and sharing

The app ships its real picnic illustration, custom Open Graph/X sharing card, pixel-heart favicon, Apple icon, and web manifest. No stock placeholders or runtime image hotlinks. `/og.png` is generated at build time from `GIFT_NAME`, local fonts, and the four character portraits. Changing the gift name and rebuilding updates the sharing card automatically, without contacting MongoDB.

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
