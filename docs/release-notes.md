# Release notes

Store-facing "What's New" copy, kept next to the version numbers it describes.
Paste into App Store Connect, Play Console, and the Amazon Appstore console at
submission time.

Versions are kept in **lockstep across iOS and Android** — both ships are built
from the same `web/dist`, so the feature set is identical and the version
strings should say so too. Two files to change, both in `web/`:

- `android/app/build.gradle` → `versionCode` / `versionName`
- `ios/App/App.xcodeproj/project.pbxproj` → `CURRENT_PROJECT_VERSION` /
  `MARKETING_VERSION` (**two occurrences each** — Debug and Release)

---

## 1.4.3 · build 26 — How to play, and wide clips on tablets

**Status:** App Store 1.4.3 / build 26 is WAITING_FOR_REVIEW (review
submission e787faa8, sent 2026-12-15 through the App Store Connect API after
the owner played build 26 on an iPhone and an older iPad). It is released
automatically after approval. The App Store screenshots were refreshed for
this version because the empty discard pile now shows a bin. Google Play
1.4.3 / versionCode 26 was sent for review 2026-12-15 (the owner uploaded
`~/SpaceRace-releases/play/space-race-1.4.3-vc26-play.aab` in Play Console;
the tablet-only `wideclips` targeting ships inside the AAB, so nothing is set
in the console). Amazon Appstore 1.4.3 / versionCode 26 was submitted 2026-12-15 through
`amazon-submit.sh` (edit `…c3d095dc2a814e37b194244063ca1dc1`). iOS export note: API key 5DX942JPTZ can't use cloud-managed
distribution certificates, so `ios-release.sh --signed` fails at export.
Export under the owner's Xcode Apple ID session (no key auth arguments), then
upload with altool.

What's New (store copy):

> New to Space Race? Tips now walk first-time players through a round, pointing
> at the card or pile to touch next (replay them from Settings). Everyone starts
> with an Ignition in hand, so nobody waits at the start line. On tablets, the
> card cinematics now play in wide landscape. The discard pile looks discarded,
> and a new game always deals a fresh hand.

### What's New — Google Play and Amazon (paste-ready, under 500 chars)

```
New to Space Race? Tips now walk first-time players through a round, pointing at the card or pile to touch next. Everyone starts with an Ignition in hand, so nobody waits at the start line. On tablets, the card cinematics play in wide landscape. The discard pile looks discarded, and a new game always deals a fresh hand.
```

In this build:

- **How-to-play tips and Start with Ignition** (#263). The tips are on until a
  first round ends on the device. Start with Ignition is on by default.
- **Landscape hero clips on tablets** (#264, #265, #266). iPad gets them from
  the asset catalog. On Android, Play serves the `wideclips` asset pack to
  tablets only, and the Amazon APK carries them.
- **The discard pile reads as discarded** (#267): greyed cards under a bin. When
  nothing is playable, the hand stays bright with a faint bin on each card.
- **A new game always redraws the hand** (#268). Before this fix, a new hand the
  same size as the last one kept the old cards on screen until the first draw.
- **The printed-deck offer** (#262) is web only. The apps skip the outbound
  purchase link.

### Submission checklist

- [ ] Before you submit: check the App Thinning report (iPhone builds leave out
      WideClips), run a Play internal test on a phone and on a tablet, and try a
      Fire tablet.
- [x] iOS: attach build 26 to a 1.4.3 record, paste What's New, then submit.
- [x] Amazon: `./scripts/amazon-submit.sh` with
      `~/SpaceRace-releases/amazon/space-race-1.4.3-vc26-amazon.apk`.
- [x] Play: upload `~/SpaceRace-releases/play/space-race-1.4.3-vc26-play.aab`
      in Play Console, paste What's New, then send for review.

---

## 1.4.2 · build 25 — Made for iPhone Duo

**Status:** submitted 2026-11-02. App Store 1.4.2 / build 25 is
WAITING_FOR_REVIEW (review submission 9bcc003b, sent 2026-11-02 21:15 ET
after the owner played build 25 on a phone: "it felt great"). Amazon
Appstore 1.4.2 / versionCode 25 submitted the same evening through
`amazon-submit.sh` (edit `…01c5eec5b1e34f97803ede2058a2eec2`). Google Play
1.4.2 / versionCode 25 sent for review the same evening (the owner uploaded
`~/SpaceRace-releases/play/space-race-1.4.2-vc25-play.aab` in Play Console). Build 25 was cut 2026-11-02 from Xcode 27.2,
on top of build 24 (2026-11-01). The App Store Connect version carries iPhone
Duo screenshots (the set that earns the "optimized for iPhone Duo"
product-page badge). Apple's revised age-rating questionnaire now asks a
`socialMedia` question that blocks review submission until answered; it is
answered "no" on the app record. Build 25 adds what the owner found playing 24 on a
phone: the card takeover now dissolves in (the board blurs and dims while the
clip surfaces) instead of cutting to a dark sheet, and when nothing in your
hand can be played a cue above the hand says "Nothing to play, drag a card
to the discard pile". Builds 22 and 23
were TestFlight-only: 22 crashed on launch (an app built with the iOS 27 SDK
must use the UIScene life cycle; 23 added the SceneDelegate on Capacitor
8.5.2). Never ship 22.

What's New (store copy):

> Made for iPhone Duo. The table fills both of the Duo's screens: on the outer
> display your hand fans clear of the camera strip, and on the inner display
> and iPad the cards grow to fit the room. Both race tracks now run the full
> width on one shared scale, so you can see who's ahead at a glance. Card
> cinematics now dissolve in from the table instead of cutting to black, and
> the game tells you when your only move is a discard. Plus the under-the-hood
> changes the new iOS needs.

### What's New — Google Play and Amazon (paste-ready, 300 chars; Play caps at 500)

```
Both race tracks now run the full width on one shared scale, so you can see who's ahead at a glance. Card cinematics dissolve in from the table instead of cutting to black, and the game tells you when your only move is a discard. On tablets and unfolded foldables the cards grow to fit the room.
```

Under the hood: UIScene life cycle (build 23); overlays sized by their column
(PR #254); the hand fan centres in the safe box and re-reads the insets when
they arrive after first paint (the Duo reports its strip late); status, pile
and rival cards scale up on roomy portrait screens (Duo inner, iPads) and
trim on short ones (Duo outer, SE-class phones); the rival strip is two rows
so its track spans the table like yours; `ios-release.sh` refuses a
node_modules whose Capacitor does not match the pin (the 8.4.1 → 8.5.2
mismatch builds without SceneDelegateProxy). Android ships the same cut as
versionCode 25 to Google Play and the Amazon Appstore.

### Submission checklist

- [x] iOS: build 25 attached to the 1.4.2 record, What's New pasted, review
      submission created and submitted via the ASC API (2026-11-02).
- [x] Amazon: `npm run amazon:release` → `./scripts/amazon-submit.sh`
      (2026-11-02, APK 99 MB).
- [x] Play: AAB (`~/SpaceRace-releases/play/space-race-1.4.2-vc25-play.aab`,
      99 MB, upload key verified) uploaded by the owner in Play Console and
      sent for review (2026-11-02).

## 1.4.1 · build 21 — Polish on the space table

**Status:** cut 2026-09-25. Amazon has 1.4.0 (build 17) live since its
Sept 24 submission; iOS and Play jump from 1.3.0 straight to 1.4.1 (the
code tested on TestFlight as build 20). Paragraphs below are UNWRAPPED on
purpose: Amazon showed 1.4.0's hard-wrapped notes with mid-sentence breaks.

### What's New — App Store (paste-ready)

```
A WHOLE NEW LOOK. Race through deep space with the real printed cards: stars rush past as you fly, and a 200 jump sends you into hyperwarp. Drag a card to play it, flick it up, or tap it for a closer look.

NEW: DRAW TWO, PLAY TWO. Draw two cards and make two moves every turn. Mix the deck and the discard pile, fix a hazard and fly in the same turn, and watch out for mid-turn Slingshots. Turn it on in Settings.

ALSO NEW
• A victory screen worth winning for
• The card that gets you moving again glows in your hand
• A quick check before you throw away a card you could play
• Sound plays even with your ringer switch off
• Sharper 4K space backdrops
```

### What's New — Google Play (paste-ready)

```
A WHOLE NEW LOOK. Race through deep space with the real printed cards: stars rush past as you fly, and a 200 jump sends you into hyperwarp. Drag a card to play it, flick it up, or tap it for a closer look.

NEW: DRAW TWO, PLAY TWO. Draw two cards and make two moves every turn. Mix the deck and the discard pile, fix a hazard and fly in the same turn, and watch out for mid-turn Slingshots. Turn it on in Settings.

ALSO NEW
• A victory screen worth winning for
• The card that gets you moving again glows in your hand
• A quick check before you throw away a card you could play
• Sharper 4K space backdrops
```

### What's New — Amazon (already has 1.4.0's features)

```
Polish on the new space table:
• A victory screen worth winning for
• The card that gets you moving again glows in your hand
• A quick check before you throw away a card you could play
• Smoother card animations, and videos that are ready the moment you play
```

### Listing text approved 2026-09-25

App Store promotional text:

```
Race across deep space with the real printed cards. Dodge black holes and asteroids, fire your engines, and race a rival to 1,000 light-years. Free, offline, no ads.
```

---

## 1.4.0 · build 20 — The space table, and Draw Two, Play Two

**Status:** cut 2026-09-25 for all three stores (App Store, Google Play,
Amazon Appstore). Web has had both features since 2026-09-24/25 (PRs #227,
#228).

### What's New (paste-ready, ~450 chars — under every store's limit)

```
A WHOLE NEW LOOK. Race through deep space with the real printed cards: stars
rush past as you fly, and a 200 jump sends you into hyperwarp. Drag a card to
play it, flick it up, or tap it to take a closer look.

NEW: DRAW TWO, PLAY TWO. Draw two cards and make two moves every turn. Mix the
deck and the discard pile, fix a hazard and fly in the same turn, and watch out
for mid-turn Slingshots. Turn it on in Settings.

Also: sharper 4K space backdrops.
```

### Shipped in this build

- **The space table** (#227) — photographic nebula + live 3D starfield driven
  by distance plays; printed 5:7 card faces; spring physics for every card
  move (drag, flick, tap-to-read with Play/Discard); the blocking hazard is
  the loudest thing on screen and the card that frees you glows; compact
  rival strip; one icon menu. All rule modes, takeovers and the Slingshot
  cinematic unchanged. `?table=classic` keeps the old board on web.
- **Draw Two, Play Two** (`drawTwo`, #228) — two draws in any mix of deck and
  discard, then two actions; a Slingshot on the first action resolves and
  hands the turn back for the second. Off by default (Settings ▸ Gameplay).
- **4K backdrops** (#228) — Topaz 2x upscale of the nebula plates.
- **Race track** (#226) and the **printed card back** — new to every store in
  this build.

### Submission checklist

- [ ] iOS: `TEAM_ID=J39B2498YF ./scripts/ios-release.sh --upload` → attach
      build 17 to a 1.4.0 record, paste What's New, submit.
- [ ] Amazon: `npm run amazon:release` → `./scripts/amazon-submit.sh`.
- [ ] Play: `npm run android:release` → upload the AAB in Play Console
      (human file pick) → paste What's New → send for review.

---

## 1.3.0 · build 16 — Advanced play

**Status (re-verified 2026-08-28):**

- **App Store — live.** 1.3.0 / build 16 was approved and released on
  **2026-08-25**. ASC reports the version record `READY_FOR_SALE` /
  `READY_FOR_DISTRIBUTION`, and the public store is serving 1.3.0 with this
  release's What's New copy and all 8 screenshots + the app preview.
- **Amazon Appstore — live.** Submitted 2026-08-25, approved, and now serving
  **Version 1.3.0** (84.6 MB, Aces Up Labs, permissions listed as network
  sockets + vibration only — exactly what we shipped). The Submission API
  agrees indirectly: `GET /edits` returns `{}`, i.e. the `REVIEW` edit has
  closed.
- **Play — never shipped.** Not "behind on a version": there is no public Play
  listing at all, and every 👤 HUMAN step in `docs/android-roadmap.md`'s Phase 4
  (Play Console account, internal testing, listing, data safety, content rating,
  submit) is still open.

### Checking a store's live version without credentials

Both of these answer "what is the public store actually serving right now",
which is the question `GET /edits` and the ASC version record can't quite
answer on their own.

**App Store** — the iTunes lookup API, no auth:

    curl -s "https://itunes.apple.com/lookup?id=6788064058&country=us" \
      | python3 -c "import json,sys; r=json.load(sys.stdin)['results'][0]; \
                    print(r['version'], r['currentVersionReleaseDate'])"

**Amazon Appstore** — the public listing is
**[B0GXHBHD78](https://www.amazon.com/dp/B0GXHBHD78)**; *Technical details ▸
Version* is the live version. (Worth writing down, because it is genuinely hard
to find: searching the exact display title in **Apps & Games** returns *no
results*, and `amazon.com/gp/mas/dl/android?p=tech.spaceexplorer.spacerace`
404s. Searching the byline **Aces Up Labs** is what surfaces it. The Submission
API is no help here — it exposes only `/edits`, with no published-version
endpoint.)

> ℹ️ **The iOS jump was 1.2.0 → 1.3.0.** 1.2.1 was cut for the Amazon Appstore
> ship (`849ec85`) and went to web and Amazon only — it was never uploaded to
> App Store Connect. So the gallery fix below, though it landed back on
> 2026-08-06, reached iOS users for the first time in this release. Amazon
> jumped 1.2.1 → 1.3.0; Play jumped nowhere.

### What's New (paste-ready, ~490 chars — under every store's limit)

```
TWO NEW WAYS TO PLAY, closer to the classic game that inspired Space Race.
Turn either on — or both — in Settings ▸ Advanced play.

PRECISION APPROACH — Land on exactly 1,000 light-years. A jump that would
overshoot can't be played at all, so save your short hops for the touchdown.

NAVIGATOR'S LEDGER — Only distance cards move your ship. Safeties and
Slingshots bank points instead, tallied at the end of the round with bonuses
for a clean trip, a shutout, and more.

Also: opening the rules no longer ends your game in progress.
```

### Shipped in this build

- **Precision approach** (`exactFinish`) — exact-1000 finish; overshooting
  distance cards are illegal plays. Safeties are exempt and clamp to the line.
- **Navigator's ledger** (`ledgerScoring`) — safeties/Slingshots leave the
  track and bank points against the full Mille Bornes scoring table.
- **Gallery fix** — the rules/card reference became an overlay instead of a
  replacement view, so a game in progress survives a trip to it. Already live
  on web and Amazon since 1.2.1; **new to App Store users in 1.3.0.**
- Settings sheet sizing/scroll-containment fix (it grew past a phone viewport).
- **Mode-toggle fix** (#185) — flipping an Advanced-play toggle on an untouched
  deal re-deals so the new rules actually take effect. Without it the headline
  feature of this release silently does nothing on the most common path.

### Submission checklist

- [x] `cd web && npm run ios:archive` → uploaded to ASC **2026-08-25**. Build 16
      attached to the 1.3.0 record, What's New set, submitted for review —
      **approved and live on the App Store the same day.**
- [ ] `cd web && npm run android:release` → Play Console. Not started, and not
      startable: the Play Console app doesn't exist yet (roadmap Phase 4).
- [x] `cd web && npm run amazon:release` → APK built, verified, uploaded and
      **submitted 2026-08-25** (88.7 MB; `versionCode 16` / `1.3.0`,
      `appendUserAgent=SpaceRaceAmazon`, no `.so`, only INTERNET+VIBRATE) —
      **approved and live**, confirmed on the public listing 2026-08-28.
- [x] Paste the What's New block above — done for iOS and Amazon; still owed to Play
- [x] No new screenshots needed — the 8 existing shots (6 iPhone 6.5, 2 iPad
      12.9) carried over to the 1.3.0 record automatically and read COMPLETE,
      as did the app preview (confirmed on the live record 2026-08-28)

> **Amazon account gotcha (resolved 2026-08-25, will recur).** The Appstore
> console was signed in as **Fable Designer**, which has an empty App List and a
> standing *"Account Identity Verification Failed — you cannot upload apps"*
> banner. Space Race lives under the **Aces Up Labs** account. Check the avatar
> initials before touching anything: **AA** = Aces Up Labs (correct), **FD** =
> Fable Designer (wrong). Never create Space Race under Fable Designer to get
> unblocked — the child-directed listing must not share a byline with the
> adult-framed brand, and the business name cannot be edited afterward.

> **⚠️ "Ready to Submit" does not mean the binary is current.** Creating an
> upcoming version carries the *previous* APK forward, and the console reports
> "Ready to Submit" with all steps green while the card still reads the old
> `Version Code`. Submitting there would have shipped 1.2.1's binary under
> 1.3.0's release notes. **Always confirm the APK card's Version Code, and open
> *Manifest* to check Version Name, before submitting.**

> **The 88.7 MB APK cannot be uploaded by an agent through the browser** — the
> tooling caps file transfers at 10 MB and a single binary cannot be split, and
> Chrome is read-only to computer-use. A human must pick the file, *or* use the
> App Submission API (see below).

### Amazon App Submission API — `npm run amazon:submit`

`scripts/amazon-submit.sh` (= `npm run amazon:submit`) uploads the built APK and
release notes and commits the edit, so releases after 1.3.0 need no file picker.
It does **not** build — run `npm run amazon:release` first, since that is what
bakes in the Amazon store marker. Credentials live in `~/.zshrc` as
`AMAZON_CLIENT_ID` / `AMAZON_CLIENT_SECRET` (never in the repo, never
`VITE_`-prefixed — Vite inlines `VITE_*` into the client bundle).

    cd web && npm run amazon:release && ./scripts/amazon-submit.sh --dry-run
    ./scripts/amazon-submit.sh          # for real; --no-commit to stop short of submitting

**Works end to end against the live API.** It submitted 1.4.2 / 25 (2026-11-02)
and 1.4.3 / 26 (2026-12-15): create edit, `/large/` upload, `PUT` the listing,
commit. A `--dry-run` first is still worth it: it checks the credentials and that
no edit is already open in the Console.

The preflight encodes the lessons below: it refuses a Play-synced binary (UA
marker check), refuses an APK whose `versionCode` disagrees with `build.gradle`,
and refuses to write to an edit that is not `IN_PROGRESS` — a submitted release
still comes back from `GET /edits` with status `REVIEW`, so "an edit exists" is
not "an edit you may write to".

- Base: `https://developer.amazon.com/api/appstore/v1/applications/{appId}`,
  appId `amzn1.devportal.mobileapp.aada012b80d5411993843b3aa386b91a`
- Token: `POST https://api.amazon.com/auth/o2/token`,
  `grant_type=client_credentials`, `scope=appstore::apps:readwrite`, 1 h TTL
- Flow: create edit → `POST /edits/{id}/apks/large/upload` (use **`/large/`** for
  our ~85 MB binary) → `PUT /listings/en-US` → `POST /edits/{id}/commit`
- Every `PUT`/`DELETE` needs `If-Match: {ETag}` from a prior `GET`
- Only **one open edit per app**, and edits sync both ways with the Console — so
  do not mix API and Console work on the same release
- No AAB support (we ship an APK to Amazon, so this is moot). Content rating,
  pricing and availability still require the Console
- **Console navigation:** the docs say *Tools & Services ▸ API Access*; it is
  actually under **My Settings ▸ Enterprise Security Features ▸ API Access**

### iOS signing — read before the next release

The July path (Xcode's signed-in Apple ID → **Cloud Managed Apple Distribution**
cert) broke: the session expired silently, and `xcodebuild` failed the *export*
with `Cloud signing permission error / No signing certificate "iOS Distribution"
found`. The archive step succeeded, which makes this look like a build problem
when it is an auth problem.

- **An ASC API key cannot rescue this.** `scripts/ios-release.sh` now passes
  `-authenticationKeyPath/-ID/-IssuerID` when `ASC_API_KEY_ID` is set, which does
  get the *archive* past a dead session — but cloud-managed certs are reachable
  only through an Apple ID, so the export still needs Xcode to be signed in.
- **Fix:** Xcode ▸ Settings ▸ Accounts, sign in to the account owning team
  `J39B2498YF`. No local distribution private key exists on this machine (the
  only one in the keychain is an expired 2018 cert), so cloud signing is the
  path unless someone mints a real Apple Distribution cert + profile.
- A stale `archer@google.com` entry in Xcode logs
  `missing Xcode-Token` on every build. Harmless noise; delete it to stop the
  confusion.

---

## Earlier

- **1.2.1 · build 15** (2026-08-06) — Amazon Appstore ship: analytics-free
  child-directed build, plus the gallery fix. **Web + Amazon only; never
  submitted to the App Store.**
- **1.2.0 · build 14** (2026-07-27) — Tractor Beam ≤50 cap tag. Was the live
  App Store version until 1.3.0 replaced it on 2026-08-25.
