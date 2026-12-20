# Loot Drops design

Decision record for `salmun-nister.loot-drops`. Kept in the repository so a
later session extends this rather than reopening it. Accepted scope, evidence and
remaining work are at the bottom.

## Identity and prior art

- **ID**: `salmun-nister.loot-drops`. Permanent once published.
- **Inspiration**: [nille/omarchy-steam-sniper](https://github.com/nille/omarchy-steam-sniper)
  (MIT, (c) 2026 nille). Single-store Steam giveaway watcher, installed on the
  development machine. No code from it is used here; see
  [Ownership and attribution](#ownership-and-attribution).
- **Prior-art search**: no marketplace plugin aggregates Steam, Epic and GOG.
  The nearest published plugins are single-purpose — Steam Sniper (Steam
  giveaways), `Unr3leas3d/omarchy-steam-recent` (local library, no network),
  `gigasolo/omarchy-fizzy` (polling and notification shape). A new build is
  justified. Every one of the installed plugins that both fetches and keeps
  state ships its own helper script — `yuters.flight-radar` in bash,
  `com.omastorm.radar` and `fred.tides` in bash, `omaproton-vpn` in Python — and
  none outsource to a shared plumbing library, which is the local convention
  followed here.
- **Distribution**: personal first, then published to `salmun-nister/omarchy-loot-drops`
  and submitted to the marketplace. Publication is not a prerequisite for
  building, and no submission is authorized by this record.

## Surface

- **Kind**: `bar-widget` only. One entry point, `BarWidget.qml`.
- **No `service` kind.** The bar widget is always loaded and owns the refresh
  timer, the fetch, the seen-id diff and the notification. A process-wide
  service would be a second owner of the same timer for no gain.
- **No `panel` kind.** The dropdown is a private `KeyboardPanel` sibling loaded
  on demand, which the kind-selection contract explicitly permits.

## Data sources

All three request-based stores were checked live on 9 October 2026, Epic's
catalog query again on 20 October 2026, and Amazon Luna on 19 October 2026. No
credentials, no accounts, no API keys, no login, no privileged operations.

| Store | Endpoint | Currently-free test | Live result |
| --- | --- | --- | --- |
| Steam | `store.steampowered.com/search/results/?maxprice=free&specials=1&infinite=1` | scrape `results_html`; `specials=1` already excludes free-to-play | 200, 2 games |
| Epic | `store.epicgames.com/graphql`, `searchStore` with `onSale: true` and `priceRange: "[0,0]"` | `promotions.promotionalOffers[].promotionalOffers[]` with `discountPercentage: 0` **and** `endDate > now` | 200, 3 free, including a developer giveaway |
| GOG | `sections.gog.com/v1/pages/2f?locale=en-US`, then `/sections/<sectionId>` when a `GIVEAWAY_SECTION` is present | `properties.product` with `endDate > now` (and `startDate <= now` when present); clicks open `www.gog.com/#giveaway` | 200, 0 giveaway sections (checked 6 Dec 2026); 200, 1 giveaway (*Circle Empires*, verified live 18 Dec 2026) |
| Amazon Luna | `luna.amazon.com/claims/home`, rendered signed out in a headless Chromium-based browser | cards inside `data-a-target="offer-list-FGWP_FULL"`, each wrapped in a `/claims/<slug>/dp/<id>` link | 200, 8 games, no login (verified live 20 Dec 2026) |

### Findings that change the implementation

- **Epic returns an empty `url` field.** Links are built as
  `https://store.epicgames.com/p/<catalogNs.mappings[0].pageSlug>`, falling back
  to `urlSlug` when `catalogNs.mappings` is empty.
- **Epic's free-games feed omits developer giveaways.** Its
  `freeGamesPromotions` feed and the `freegames` catalog category carry Epic's
  own weekly programme only; a 100%-off promotion set by a developer never
  appears there. The catalog query with `onSale: true` and `priceRange: "[0,0]"`
  returns those, and `onSale` keeps permanently free-to-play titles out.
- **Epic retains expired promotions.** Without an `endDate > now` check the panel
  shows dead offers.
- **GOG's storefront moved giveaways into `sections.gog.com`.** The old
  `www.gog.com/giveaway/api/get` path is unused by GOG's storefront bundle and
  returned 404 even after recent giveaways; `/giveaway/status` and
  `/giveaway/claim` require a signed-in bearer token. Public giveaway discovery
  is a two-step unauthenticated read on `sections.gog.com/v1/pages/2f`
  (checking for `sectionType === "GIVEAWAY_SECTION"`, skipping
  `isForPatronsOnly`, without filtering `isPersonalized` or `visibilityControl`)
  followed by `/v1/pages/2f/sections/<sectionId>`. With no giveaway running, the
  index returns `200` with no `GIVEAWAY_SECTION` (so HTTP 404 is now an error,
  not an empty store). Because `/game/<slug>` can still display a paid discount
  price during a homepage banner giveaway, GOG rows open `www.gog.com/#giveaway`
  (which also replaces the dead 404 `www.gog.com/giveaways` fallback).
- **Steam has no clean API.** `search/results/` returns JSON wrapping an HTML
  blob. The parse treats the embedded HTML as untrusted and sanitises before
  rendering; see [Security invariants](#security-invariants).
- **Amazon Luna requires a browser, not curl.** Its claims grid exists only
  after the page's scripts run. `POST luna.amazon.com/graphql` with the page's
  `csrf-token` and anonymous cookies answered once with an empty `primeOffers`
  and then returned HTTP 418 to every retry; `gaming.amazon.com/graphql` now
  answers 418/403. That is Amazon's WAF fingerprinting a non-browser client, so
  the render is the transport. Google Chrome and Chromium are Omarchy base
  packages, Brave, Brave Origin, Microsoft Edge, Vivaldi and Opera share the
  same headless flags, the render takes a few seconds, and the grid marker is
  absent from the pre-script shell, which is what makes "no grid" an error
  rather than an empty store.
- **Amazon's item ids are 50 characters** (`amzn1.pg.item.` plus a UUID), so the
  shared id cap is 64 rather than 40.

### Rejected: GOG catalogue endpoint

`catalog.gog.com/v1/catalog?price=between:0,0` was tested and rejected. It
returned 200 with 172 KB and **420 products over 9 pages**; of the 50 in page
one, **41 have "Demo" in the title**, and the remainder are `discount: null`
permanently-free titles. It answers "everything that costs nothing" — demos,
free-to-play, old DRM-free promotions — not "a giveaway is running now". It also
has no notion of an event, so diffing it would notify on slowly-churning
catalogue noise. Permanently-free and free-to-play listings are a different
feature from "notify me when a game goes free to keep" and are deferred.

## State ownership

- **Per widget instance**: in-memory game list, per-store status and last-success
  timestamp, selected row.
- **Durable, plugin-owned**: `seen.json` in
  `$XDG_STATE_HOME/salmun-nister.loot-drops`, written through the plugin's own
  `lib/seen-state` helper. Shape is
  `{primed, stores:{steam:{ids,acknowledged,reminded,primed},epic:{...},gog:{...},amazon:{...}}}`,
  keyed per store so toggling one store never disturbs another store's baseline.
  Measured worst case is 3,929 bytes against a 65,536-byte cap.
- **Durable user configuration**: inline in `shell.json` as booleans plus one
  string. The settings UI has no object or enum type for this; booleans are what
  it renders.

## Settings

`refreshMinutes` (integer, 30–720, default 90), `maxStoreNotifications`
(integer, 0–20, default 3), `hideSeen`, `endingSoonNotify`, `steamEnabled`,
`steamUseClient`, `epicEnabled`, `epicMobileAndroid`, `epicMobileIos`,
`epicHideAddOns`, `epicShowUpcoming`, `gogEnabled`, `amazonEnabled`,
`steamNotify`, `epicNotify`, `gogNotify`, `amazonNotify`, `country`.
`amazonEnabled` defaults to false: it is the one store whose fetch renders a
page in a browser, so it is opt-in. Its notify setting still defaults to true,
like the others, and only matters once the store is on. `hideSeen` defaults to
false and is a view filter, not a second baseline. `country` is shared by Steam
and Epic, including Epic's mobile feeds, which have no "let the store choose"
option and fall back to `US`. It replaced `steamCountry`, which is still read as
a fallback and copied into `country` on first load, so an upgrade keeps the
user's choice.

`maxStoreNotifications` caps one store's individual notifications: `1` always
bundles a store's batch, `0` removes the limit, and a bundled summary keeps only
the panel action. The two Epic mobile keys are sub-platform switches, not
stores: their games merge into the `epic` bucket and share its baseline.

The range is 30–720 with a 90-minute default, chosen so the slider has
headroom above the default rather than starting at its ceiling. The **stale
threshold is derived from the interval at 1.5x**, not a separate setting: it
needs no user tuning, and tying it to the interval keeps "stale" meaning the same
thing at any refresh rate. A fixed constant drifts out of proportion as soon as
the interval is changed, which is how it ended up meaning different things at
different settings.

## Settings page

Every setting is edited on one page inside the panel, opened from the gear in
the footer or with `,`; the list and the page share the panel, and `Esc` returns
to the list. Before it, each store header carried a watch switch and a
notification bell, and `e`/`n` targeted whichever store the pointer was over.
That worked while there were two controls per store, but it did not scale to
Epic's two mobile platforms and the notification cap, and the pointer-dependent
keyboard targeting had already produced one real bug. Grouping the controls by
store on their own page gives each one a label, keeps the list clean, and lets a
new setting be added without another header glyph.

A store switched off is now hidden from the list entirely rather than collapsing
to a faded header: the Settings page is where it is switched back on.

The page's two free-text values — a custom refresh or notification number, and
the store country code — are edited in `EntryField.qml`, which is drawn from key
events rather than being a Qt text input. Qt's editable inputs ask the clipboard
for its contents whenever another application changes it, focused or not, with
no size or time limit; a clipboard owner that keeps supplying data can stall the
shared shell that way. This field never reads it in the background. A paste is
the only read, and it runs out of process through `lib/capped-run` under a
two-second `timeout` with a 4096-byte cap; an oversized read is refused rather
than truncated. Copying writes the clipboard and never reads it. Editing logic
lives in `EntryEdit.js` so Node can test it, and
`tests/qml-surface.test.mjs` fails if runtime QML reintroduces a Qt text input
or reaches the clipboard outside that path.

Two rules make the short values usable. Focusing a field selects what it holds,
so typing replaces the value instead of appending to it — "90" becomes "45"
without a manual select — and the country code is normalised as it arrives:
`Model.countryInput` upper-cases it and keeps the two letters of ISO 3166-1
alpha-2, so a paste of " de " lands as "DE" and a stray digit never reaches the
setting. The country field is as wide as the dropdowns above it, so the
controls in the page share one column.

A field gives the keyboard back to the panel only when the user asked to leave
it (Enter, Tab, Escape). Losing the focus another way, including another
window taking the keyboard, ends the edit without moving the focus item. That
is what lets the clipboard picker work: Omarchy's history pastes by sending
Shift+Insert after it closes, so the field that was being edited has to still
hold the keyboard by then. Handing it back on a window deactivation is what
made that paste go nowhere.

A paste only lands when the read finished normally. `lib/capped-run` exits 1
without forwarding a byte when the paste is larger than the cap, and it
forwards whatever a timed-out producer managed to send while exiting with the
status of the producer, so a failed read can carry an empty or partial
string. The field leaves the value and the selection alone in both cases:
inserting that over a selected value would erase what the user had, and an
empty country would then be persisted. The harness drives the real process
callback with a stand-in producer for each failure, so this is checked
against the shipped code rather than assumed.

## Refresh

- Timer at `refreshMinutes`, default 90.
- Refresh on panel open when data is absent or stale (older than 1.5x the interval).
- Manual refresh on **middle click** of the bar mark. This is the plugin's only
  middle-click action by design.
- No resume-catch-up timer: at a 3-hour interval, the stale check on open covers
  a suspend longer than the interval.

## Diff and notification rules

- `primed: false` — the first successful fetch records IDs and stays silent.
- **Store off** — not fetched, not listed, no alerts.
- **Store on, bell off** — fetched and listed, no notifications.
- **Store or Epic mobile platform turned off then on** — priming is dropped while
  the recorded ids and seen marks are kept, so the next fetch re-records that
  source silently instead of replaying what appeared while it was off. For a
  mobile platform this re-primes the shared `epic` baseline, because the feeds
  share it.
- **One Epic feed failed** — the parts that answered are shown and an error
  names the missing feed, but the baseline is not moved. The failed feed keeps
  its recorded ids, so its games are not replayed as new when it returns.

## Ending soon

A game row carries a mark when its giveaway is within a day of ending, or has
already ended but is still listed. It reuses the unseen coin's slot in the left
gutter; when both apply the hourglass wins and the coin is withheld, but the game
stays unacknowledged underneath, so the bar dot and the click that clears it are
unchanged.

The window is `end - now <= 24h` with **no lower bound**. Dropping the lower bound
is the whole feature: an elapsed giveaway keeps its mark, and the mark clears only
when a refresh drops the game or moves its end date back beyond the window. So it
holds no state of its own — it is derived from the row's `endsAt` and the widget's
`nowMs`, which the always-on 30s tick already updates.

Only Epic and GOG publish an end date; Steam's search rows carry none, so a Steam
row never shows the mark. A missing or malformed date means no mark either, so
those rows read exactly as before.

- **Rejected: refetching the store the moment a mark lapses.** It is the only part
  of the feature with a failure mode, and it buys at most the gap between the
  lapse and the next poll: Epic and GOG already drop expired offers at parse time,
  so the row goes on the next refresh regardless.

## Panel layout

The hero and its rule are pinned above the list, and the footer — its rule, the
shortcut line and the controls — is pinned below it. The `ListView` is the space
between the two, so a long list scrolls without carrying the controls away. The
panel height is the sum of the three before the 620px clamp, which keeps a short
list looking exactly as it did when the footer was list content. Two edge fades,
drawn in the popup's own surface colour and fading to the same RGB at zero alpha,
appear only on a side with more content, each carrying a small chevron so the
hint survives a gap between rows; the scrollbar is deliberately auto-hidden, so
this pair is the persistent cue.

`hideSeen` is a view filter, not a second baseline: it reads the same
acknowledged set the coin markers use. Unseen games keep their store order, and a
per-store `N seen games hidden` row is appended last, so a store with nothing
unseen still says why its list is short. The hero and tooltip keep counting every
free game, so hiding never makes the head line disagree with the store, and the
bar icon's dimming follows whether an enabled store has any game rather than
whether the filter leaves rows. The cursor skips the summary row.

Store marks are drawn at the theme's 16px heading size. Steam, GOG and Amazon are
Nerd Font glyphs; Epic has no such glyph, so it uses a bundled monochrome
wordmark (Simple Icons, CC0) colorized to the theme with `MultiEffect`. Labels
and game titles share an indent derived from the mark size, so they stay aligned
when a theme changes the font scale. Epic's mobile rows append a platform glyph
after the title instead of adding a section or a second header.

The Settings page replaces the list inside the same panel and keeps the same
pinned footer and scrolling rules. It is taller than the list's 620px clamp and
scrolls on its own, so the page needs no separate window and no second surface
for themes to style. A switched-off store has no rows in the list at all.

## Failure states

Kept distinct per store, never collapsed into generic fallback:

| State | Meaning |
| --- | --- |
| `not-checked-yet` | no successful fetch yet |
| `no-giveaway-running` | GOG sections index answered 200 with no `GIVEAWAY_SECTION`; healthy and empty |
| `none-free` | fetched successfully, nothing currently free |
| `unreachable` | network failure or non-200 status |
| `invalid-response` | body did not parse or had an unexpected shape |
| `renderer-missing` | Amazon Luna is on but none of the supported Chromium-based browsers is installed |

A failed fetch **never** overwrites the last good list. The panel degrades to
stale-with-error rather than empty.

## External commands

`/usr/bin/python3` (interpreter for this plugin's own helpers; already an
Omarchy desktop dependency, pulled in by `uwsm`), `/usr/bin/timeout` and the
Chromium-family browser picked from `Model.RENDERER_CANDIDATES` (Google Chrome
or Chromium, both Omarchy base packages, plus Brave, Brave Origin, Microsoft
Edge, Vivaldi and Opera; Amazon Luna's renderer), `curl`,
`omarchy-notification-send`, `omarchy-shell`. The interpreter, `timeout` and the
browser are named absolutely rather than taken from `PATH`, so neither a version
manager nor a user-writable directory can substitute them. **No credentials. No
privilege. No `sudo`.**

`curl` is deliberately **not** pinned the way the interpreter is: it is resolved
through `PATH`. The transport it performs is a public, unauthenticated GET with
no privilege to protect, and leaving the name bare is what lets `demo/run`
substitute a shim. The tradeoff is taken knowingly — a reviewer boundary states
that a bare name and a user-writable shim are not a trusted executable identity —
and it buys the closed reader boundary below.

`demo/run` is a development harness, not part of the widget: it starts its own
isolated Quickshell against a temporary state directory and never stops or
reconfigures the running shell.

## Security invariants

These are properties of the plugin, not policy. Callers cannot bypass them.

1. Every URL the panel or a notification can open passes a per-store
   canonical-host allowlist before it reaches `Qt.openUrlExternally`:
   `store.steampowered.com`, `store.epicgames.com`, `www.gog.com`,
   `luna.amazon.com`. A notification action carries only the store and a
   scrubbed game id and calls back into the widget, which resolves the URL the
   same way `openGame` does, so no URL reaches the notification argv and there
   is no second, unvetted path.
2. Every title is stripped of `<`, `>`, C0/C1 and bidirectional controls and
   capped at 120 characters before reaching any sink. The notification server
   advertises body markup and body hyperlinks, and HTML decoding can revive a
   tag.
3. Fetch output is byte-capped before parsing, and seen-state is capped and
   shape-checked on read.
4. Leading dashes are stripped from notification titles, because the headline
   occupies an option position that is parsed before the positional argument.
5. The reader's endpoint set is **closed**. `sourceUrl` is exhaustive over the
   stores; no environment variable, file path or fixture hook can point a
   fetch anywhere else. The demo substitutes `curl` on `PATH` instead, entirely
   outside the widget.

Every feed is attacker-controlled if a store is compromised or the connection
is intercepted.

## Ownership and attribution

This plugin ships its own code. `lib/capped-run`, `lib/seen-state`,
`lib/headless-browser`, `Model.js` and `BarWidget.qml` were written for it,
informed by [Steam Sniper](https://github.com/nille/omarchy-steam-sniper), which
watches Steam alone. No third-party code is vendored, so there is no licence
obligation beyond this repository's own MIT licence. `CREDITS.md` records the lineage and
the rule for any code vendored later.

The file-plumbing primitives in `lib/seen-state` — descriptor-relative opens with
`O_NOFOLLOW`, checks by `fstat` on the descriptor just opened, an exclusive
`0600` staging file, replacement by rename — are a conventional way to write a
small private state file safely on Linux. They are implemented here
independently, and `tests/helpers` asserts the properties that make them safe
rather than the implementation.

### Omakit considered and declined

[omakit](https://github.com/mtolhuys/omakit)'s Run and Store blocks were
evaluated. `omakit inspect` measured the current tree at roughly 20% of
sampled review findings in "process lifecycle" (processes with no observable
deadline) and 19% in "unbounded buffering", and Run addresses both.

Declined, for reasons worth recording:

- **It is not dev-only tooling.** `omakit add` copies `Run.qml` and
  `run-supervisor.py` into the plugin's `omakit/` directory; they ship and run
  inside `omarchy-shell` at runtime. Adopting them takes on Maarten Tolhuijs's
  MIT notice, which reintroduces the vendored-code obligation this plugin
  deliberately dropped.
- **Store brings a support cliff.** It refuses a group-writable XDG base. A
  `~/.local/state` at mode 775 would silently stop the state file working, and
  most users would not diagnose that. Our own helper tightens the directory to
  `0700` and continues.
- **The marketplace submission is eventual, not urgent**, so the review
  clearance Run buys is not needed yet.
- **No installed plugin uses omakit**, so there is no local precedent to follow
  (`omakit inspect` over all 32 installed plugins reports no blocks).

The one finding Run would have addressed is instead handled directly: every
fetch carries a real deadline through `fetchDeadlineMs`, passed to
`curl --max-time`, and output is capped by `lib/capped-run`.

What remains is that `omakit inspect` still reports the deadline and buffering
classes, because a static scanner cannot see a deadline expressed in QML. That
is a recorded, accepted tradeoff for an eventual submission, not an oversight.
Making the argv a static per-store binding would let the scanner read the
commands, but it would not remove the finding, since the scanner still cannot
evaluate a QML timer. Not done.

### Watchdog considered and declined

A QML-side watchdog was written, verified in isolation, and then removed. The
reasoning is worth keeping, because it is not obvious and the failure mode was
silent.

`curl --max-time` already bounds the only thing that can hang: curl's own I/O.
A fetch that overruns exits non-zero, and the per-store `onExited` turns that
into an unreachable store. The watchdog was added to cover curl ignoring its own
timeout — and that is precisely the case it handled incorrectly.

Quickshell's `Process.kill()` signals only the direct child, so a child ignoring
SIGTERM survives as an orphan still holding the pipe. That was confirmed with a
stubborn child, which was still running after the kill. The fix was to signal the
process group by id instead, but the widget passed `Process.processId` — the pid
of `capped-run`, which Quickshell spawned into its *own* process group rather
than a new one. Its pid is therefore not a group id, and `killpg` targeted a
group that does not exist. The `ProcessLookupError` was caught and treated as
"already ended", so the kill was a silent no-op; worse, on a machine where such
a group did exist, it would have signalled an unrelated one, potentially
Quickshell's own.

Two lessons recorded so this is not repeated:

1. **The test verified the wrong thing.** `--kill-group` was tested directly
   against a child started with `start_new_session=True`, where pid == pgid and
   the code was correct. The widget never called it that way. A unit test proved
   a capability the wiring did not use, and was reported as if it proved the
   wiring. The lesson: for a boundary that crosses a process boundary, test the
   path the caller actually takes, not the helper in isolation.
2. **A kill that cannot fail loudly is worse than no kill.** The failure path
   looked exactly like success, so nothing surfaced the problem. If a teardown
   cannot be verified, removing it beats shipping it broken.

`capped-run` keeps `start_new_session=True` and its own `kill_group`, which are
correct where they matter: that process starts its own child, so pid == pgid, and
the group kill runs when the byte cap is exceeded. The cross-process variant was
the only broken part and is gone.

What is lost: an ability to kill curl if curl ignores its own timeout. That
ability never worked.

## Verification plan

- Parser unit tests against saved fixtures for every store's shape, including
  GOG's empty sections index and active `GIVEAWAY_SECTION` detail, Epic's
  expired-promotion case, and a real signed-out Amazon Luna claims page.
- Diff tests proving first-run silence, mute silence and re-enable silence.
- Helper behaviour tests: byte cap, FIFO and symlink refusal, private directory,
  atomic replacement under concurrent writers, and process-group teardown.
- A QML lint pass against the real Qt `qmllint`, which fails on any error or
  syntax warning.
- A live harness that loads the real widget into a real Quickshell instance
  against all four stores, asserting that the hero and the footer are pinned
  around the scrolling list.
- A manual demo (`./demo/run`) that renders the real panel against a committed
  fixture, so the ending-soon marker can be seen without waiting for a giveaway.

**GOG's active-giveaway path was verified live on 18 December 2026.** Both the
empty sections index (observed 6 December 2026 and during the initial 0.5.2
check) and an active `GIVEAWAY_SECTION` (*Circle Empires*, id `1625340469`) have
now been verified end-to-end on this desktop: the running widget detected the
giveaway via `sections.gog.com`, fired a desktop notification, opened
`https://www.gog.com/#giveaway` to the homepage giveaway banner where it was
redeemed, and rendered the GOG section in `./tests/harness/run`.

## Deferred

Upcoming and announced games outside Epic, cover images, permanently-free and
free-to-play catalogues, region selection beyond the shared `country`, and
Amazon's in-game content or Luna streaming catalogue.

## Progress

Accepted: ID, single `bar-widget` kind, four store sources plus Epic's Android
and iOS feeds, one in-panel Settings page instead of per-store header controls,
a 90-minute refresh with stale-on-open and middle-click manual refresh, silent
first run, and own-code helpers with a single linked credit line.

Completed evidence:

- Prior-art search across the marketplace and public repositories.
- All three endpoints verified live on 9 October 2026; GOG catalogue endpoint
  tested and rejected with counts.
- Repository scaffolded from the template, with the two-segment ID kept and the
  template's ID validator relaxed to accept it (verified: two-segment accepted,
  single-segment, `omarchy.*`, uppercase and trailing-dot still rejected).
- `Model.js` implemented: three parsers, host allowlist, title scrub, per-store
  seen-state diff. Three tests caught real defects during development — entity
  decoding happening after tag stripping, an empty Steam object being read as
  "no free games", and GOG accepting an id containing a space.
- `BarWidget.qml` implemented and lint-clean against the real Qt `qmllint`.
  Verified in a live Quickshell harness on 9 October 2026: Steam returned Pony
  Island and Fireside Feelings, Epic returned Out of Sight and TerraScape with
  correctly built links, and GOG's 404 was read as a healthy empty store. No
  errors on any store.
- Helpers written for this plugin (`lib/capped-run`, `lib/seen-state`) and tested:
  byte cap enforced at the boundary, planted FIFO and symlink refused without
  following, group-writable directory tightened to 0700, oversized payload
  refused with the old file left whole, concurrent writers leaving one whole
  payload and no temporary residue.
- The interpreter is pinned to `/usr/bin/python3`. A bare `python3` resolved
  through mise on this machine (3.15) against the system 3.14, which would have
  made the helpers run under a different Python on any other machine.
- A QML fetch watchdog was written, found to signal the wrong process group,
  and removed. See [Watchdog considered and declined](#watchdog-considered-and-declined);
  the deadline is now `curl --max-time` alone, which bounds the only thing that
  can hang.
- `./tests/run` (31 model tests plus the lint and helper suites) and
  `omarchy plugin validate` both pass.

- Panel redesign from the owner's on-device review: a switch and a clickable bell
  per store, written back through `bar.shell.updateEntryInline` as Omarchy's own
  Tray and Clock do; the mark changed from U+26A1 to U+F0726 because U+26A1 has
  Emoji_Presentation=Yes and so painted yellow in every theme instead of taking
  the palette colour; right-click and the Quit control removed; the panel body
  flattened to one row list so the cursor is a plain index, the highlight is a
  comparison rather than a linear scan, and the selected row scrolls itself into
  view when there are more games than fit.
- Qt 6.12 compatibility: the palette is now read as `Commons.Color`, because Qt
  6.12 adds a `Color` singleton to QtQuick that shadows the unqualified name.
  Not reproducible on this machine, which runs Qt 6.11.2; taken from the owner's
  Luna 0.2.2 fix on its merits.

- Panel fixes after on-device review: the Repeater was bound to a property that
  did not exist, so the panel rendered nothing while its data stayed correct; and
  `hasGames` counted header rows, which stopped the bar mark dimming. The harness
  now asserts the Repeater's instantiated row count against the model, so a
  binding that produces an empty panel fails the run. That check was verified by
  reintroducing the bug: it reports "built 0 rows from a model of 7".
- Panel copy and layout: the subtitle reads "N FREE GAMES FROM Steam, Epic, and
  GOG" using short store names, the freshness line moved to the bottom of the
  panel and centred, and the key hints were reduced to r/e/n/j-k. A store that is
  switched off now collapses to a faded header with its games dropped and its
  bell hidden, keeping only the switch.

- The panel was blank on the real bar for a second reason: the row list was a
  Column of Repeater delegates. A Repeater builds every delegate but positions
  none of them, so all seven rows sat at y = 0 and the Column reported an
  implicit height of zero. Replaced with a ListView, which lays out its rows and
  supplies positionViewAtIndex for the cursor. The harness now asserts the list's
  contentHeight against a per-row floor rather than trusting a row count; a count
  of seven was reported over a panel that drew nothing. Verified by reintroducing
  the defect: contentHeight drops from 184 to 18 and the harness fails naming the
  cause.

- Three fixes from on-device review. The bell had a hit box of a few pixels; it
  now fills a box the height of the row and highlights on hover like a game row
  does. The `e` and `n` keys acted on the wrong store, because the cursor index
  is a row index while the step is an offset in games, and nothing re-anchored
  the cursor when a toggle changed the row list; the keyboard now targets
  whichever store the cursor last landed on, and re-anchoring deliberately does
  not retarget it. The static shortcut line was replaced by a `?` beside Refresh
  now, and by the `?` key.
- A bar dot for games the user has not acknowledged, copying the
  notification-center badge's geometry and colour. "Seen" is recorded per store in
  `seen.json` as `acknowledged`, kept separate from the notification baseline
  because a game can have been announced and still not been looked at. It is
  persisted, so a shell restart does not light the dot for games already seen.
  Building it surfaced a bug where every refresh cleared the record, because the
  diff rebuilt each store's bucket without carrying the new field.

- Five more on-device fixes. The keyboard now targets whichever store the pointer
  is over, falling back to the keyboard cursor; before, it acted on whichever
  store came first, which is why e and n only ever toggled Steam. A rule separates
  the list from the controls, the help toggle moved to its own bottom-right row
  so Refresh now is full width again, games are indented under their store name,
  and each header carries its store mark. Steam and GOG use the real Material
  Design marks from Nerd Fonts 3.5.1 (U+F04D3 and U+F0BA1); the latter moves
  between Nerd Fonts releases, so the version is pinned and tested. Nerd Fonts
  ships no Epic mark, so Epic borrows its initial.

- Panel controls from on-device review. The bell is now a bordered `Button`, the
  same component the footer's Refresh and `?` use, so the three share one
  outline, hover fill and tooltip instead of the bell being a bare glyph in a
  hand-rolled hover box. Each of the four controls carries a hover tooltip (mute
  or unmute notifications; watch or stop watching a store; refresh now;
  shortcuts). Both section rules gained 8px of clearance from the store list; the
  top gap lives inside the pinned column so the hero stays flush above the list.
  The header row is now sized to the store switch rather than a flat 30px: the
  switch draws its hover ring outside its track, so it is taller than the old
  row and the first store's ring had its top clipped against the list.

- Enter and Space opened a game that had never been selected. `selectedIndex` is
  pinned to a game on every fetch so the cursor has somewhere to land, but no row
  is drawn as selected until the keyboard cursor is engaged with j/k or an
  arrow, so the activate keys fired against a hidden selection. They are now
  gated on the cursor being active, and the panel's shortcut hint lists enter
  with the rest.

- The first move key now lands on the edge of the list: j selects the first game,
  k the last. The first move only used to engage the cursor and leave the
  highlight wherever the last refresh had pinned it, so the first j skipped past
  the first game.

- Marketplace review found a GOG parse path that threw: `gogGame` assigned `url`
  without declaring it, so a giveaway with a valid id and title but no accepted
  slug raised a ReferenceError instead of returning a row, and since the
  exception escaped the fetch callback with a zero curl exit, GOG's busy flag
  never cleared and it stopped refreshing. `url` is now declared and defaults to
  "", which reaches the existing store-search fallback, and the fetch callback
  wraps parsing so any throw becomes a store error rather than a stuck store. The
  model tests now compile under "use strict" so an undeclared assignment fails
  the suite.

- Published in the Omarchy plugin marketplace as `salmun-nister.loot-drops`. The
  maintainer accepted the `remote-build` capability at the committed snapshot —
  the flagged path is the documented alternative git-clone install, not a build
  step — and the GOG parse fix above is part of that snapshot. The `v0.1.0`
  source release is cut from the same tag. Later commits are outside the verified
  snapshot until a full-SHA update is approved, so documentation-only changes are
  batched rather than pushed on their own.

- The mouse and keyboard shared one highlight poorly: a hovered row used the
  fainter hover fill while the keyboard cursor used the selection fill, so
  hovering while a row was keyboard-selected drew two different boxes at once,
  and the hover box was a visibly weaker highlight than j/k. Both now use the
  selection fill, and the highlight is owned by whichever input was used last:
  a hover claims it and dismisses the keyboard cursor (`cursorActive`), and a
  keyboard move claims it back, so only one row is ever highlighted. The pointer
  row is remembered as `pointerIndex`; the first j/k with the pointer on a game
  now steps from that game instead of jumping to the list edge, which is what
  makes shifting from mouse to keyboard continue where the pointer left off.
  Leaving the rows clears the highlight rather than restoring the keyboard's
  position, because the pointer already dismissed it.

- The bar dot cleared whenever the panel was opened, so it could not say which
  games were new and it cleared even if nothing had been looked at. Seen is now
  recorded per game rather than in bulk: each unacknowledged game carries a
  coins marker (U+EDE8, fa-coins in Nerd Fonts 3.5.1; private use like the bar
  icon, so it takes the theme colour) in the panel's left gutter, aligned with
  the store mark so the title
  never shifts, and opening the panel no longer acknowledges anything. A game is
  acknowledged when it is opened or its marker is clicked, and `s` toggles the
  highlighted game, so a mistake can be undone and the coin brought back; the
  bar dot stays lit until the last one is. The key is `s`, not `h`: the shell's
  shared key catcher claims h/l for horizontal movement, so h never reaches a
  panel's text-key handler.
  The dot is computed from enabled stores only, because a switched-off store's
  hidden rows could otherwise hold the dot on with no marker left to clear it.

- The **ending-soon marker**. A game whose giveaway closes within a day, or that
  has closed already but is still listed, wears `fa-hourglass-end` (U+F253, Nerd
  Fonts 3.5.1) in the unseen coin's slot, in `urgent`. When both apply the
  hourglass wins and the coin is withheld, but the game stays unacknowledged, so
  the bar dot and the click that clears it are unchanged. The window is
  `end - now <= 24h` **with no lower bound**, so an elapsed giveaway keeps its
  mark until a refresh drops the row or moves its date back out; the mark holds
  no state of its own. Only Epic and GOG publish an end date, so a Steam row
  never shows one, and an absent or malformed date means no mark. The marker
  marks seen only for an unseen game, so an already-seen game's hourglass
  launches instead of dead-ending.

- The **`demo/` harness** (`demo/run`, `demo/bin/curl`,
  `demo/fixtures/ending-soon.json`) renders the real panel against a committed
  fixture: two games end inside the day, two in a week. The widget is unmodified.
  The demo puts a `curl` shim first on `PATH`, and `lib/capped-run` resolves the
  widget's bare `curl` through it, so the shipped transport is what runs. The
  fixture's windows are shifted as a group so the furthest closes a week from
  now, keeping a genuine payload that never goes stale. `demo_preflight.py`
  passes, warning only about the two `mktemp` directories it deletes.
  **Rejected: a fixture override in the widget.** A first cut had `sourceUrl`
  read `LOOT_DROPS_FIXTURE_<STORE>` and fetch `file://`; that widened a closed
  reader boundary into a general local-file read. The demo substitutes the
  process instead, and the invariant above records why.

- Notifications gained buttons and moved to one per game, with a per-store cap.
  Omarchy 4.5's `omarchy-notification-send` accepts `--action <label> <program>
  [words...]`, where the first action is also the card click, and the shell
  groups cards by sender name (`app:loot-drops`). A single game's notification
  carries three actions — **View All** (first, so a card click still
  opens the panel), **Open Game Store**, and **Mark as seen** — and all three
  call the widget back over IPC (`omarchy-shell -q <id> open|openGame|markSeen`).
  The notification therefore carries only the store and a scrubbed game id: the
  widget validates the id, re-derives the allowlisted URL, and marks the game
  seen, so no URL or command rides in the argv. Both a single game and a bundle
  are titled `Loot Drop from <store>`; the subtitle carries the game name, with
  its platform glyph for a mobile game, or the joined names for a bundle.
  `maxStoreNotifications`
  (default 3) caps one store's individual notifications; `1` always bundles,
  `0` means no limit, and a bundled summary keeps only **View All**.
  The treasure-chest glyph stays the notification icon.

- **0.5.0 features and extraction**:
  - `CommandRunner.qml` synchronizes `Process.onExited` and
    `StdioCollector.onStreamFinished` (`waitForEnd: true`) so store fetches and
    `seen-state` loads never parse partial stdout. `EntryField.qml` applies the
    same two-event completion gate to its bounded `wl-paste` runner, adds a
    `cancelled()` signal for `Escape`, fixes `positionAt` scrolling, and consumes
    rejected printable characters so they do not leak to panel shortcuts.
  - `SettingsPage.qml` extracts the in-panel Settings `ListView` and adds an
    **Exit Settings** footer button. Settings updates apply to local `settings`
    immediately and flush on panel close (with a 5-second debounce safety net),
    removing the old per-store override maps.
  - `Model.httpResultAction` separates process exit status, HTTP status codes
    (without curl `-f`, so GOG `404` stays an empty store while `5xx` becomes a
    retryable error), and a missing renderer (`exit 127`). Failed stores retry with
    per-store exponential backoff.
  - Added `endingSoonNotify` (one-shot reminder notifications persisted in
    `seen.json` under `reminded`), `steamUseClient` (`steam://store/<id>` for
    digits-only Steam apps, plus bundle/package parsing), `epicHideAddOns`
    (`· DLC` tagging and filtering), `epicShowUpcoming` (via a second alias in
    Epic's existing GraphQL request), inline row countdowns, Amazon Luna
    redemption storefront badges inferred from claim slugs, `Shift+S` / footer
    mark-all-seen, `y` write-only URL copy, and IPC `list` / `markAllSeen`.
  - `lib/seen-state` refuses empty payloads so a crashed writer cannot wipe
    `seen.json`, and `BarWidget.qml` queues overlapping saves (`seenSavePending`).

- **Live GOG active-giveaway verification (18 December 2026)**: on Omarchy
  4.6.1-1 running 0.5.2, the widget detected GOG's live *Circle Empires*
  giveaway (id `1625340469`, `endsAt: 2026-12-21T16:00:59.000+02:00`) via
  `sections.gog.com`, fired a desktop notification whose click opened the
  giveaway section on `https://www.gog.com/#giveaway` for redemption, marked
  the game seen, and rendered the live GOG row in `./tests/harness/run`
  (`headers: steam, epic, gog, amazon`, 19 rows).
- **Amazon Luna renderer detection (20 December 2026)**: `lib/headless-browser`
  runs the first executable path from `Model.RENDERER_CANDIDATES` (Google
  Chrome, Chromium, Brave, Brave Origin, Microsoft Edge, Vivaldi, Opera).
  Omarchy 4.6.1-1 ships Google Chrome 159 in place of Chromium, so the old
  `/usr/bin/chromium` command failed with exit 127. Portable checks passed:
  `./tests/run` (107 model tests, QML lint, structure, helper checks). Live
  checks on the same machine: the helper rendered
  `luna.amazon.com/claims/home` in 4 seconds and parsed 8 games, and
  `./tests/harness/run` passed with the live widget (steam 2, epic 5, gog 1,
  amazon 8). Firefox has no `--dump-dom` flag and is not a candidate.

Remaining:

- Vertical-bar layout unobserved.
- A multi-game notification burst (several cards arriving together and stacking
  in the sender group) was not observed live; each game's argv and the shell's
  grouping rule are covered by tests and `Markup.regroup`, and single-card
  delivery was observed on 4.5 and 4.6.
- `omakit inspect` still reports the deadline and buffering classes, because a
  static scanner cannot see a deadline expressed in QML. Accepted for the
  listing; revisit if a reviewer flags it.
