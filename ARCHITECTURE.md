# Architecture

`BarWidget.qml` is the single entry point. It owns the bar mark, the panel, the
refresh timer, the fetch processes and the seen-state file. `Model.js` holds the
parsing, allowlisting, diffing and notification copy. The split is deliberate:
everything that can be tested without a desktop lives in `Model.js`, and the
widget owns only transport, persistence and rendering.

There is no `service` kind. The bar widget is always loaded, so it already
outlives any panel the user opens; a process-wide singleton would be a second
owner of the same timer for nothing. Add one only if the widget can be disabled
while notifications must continue, and document the shutdown path when you do.

## Files

| File | Role |
| --- | --- |
| `BarWidget.qml` | Entry point. Transport, persistence, panel rendering, lifecycle. |
| `CommandRunner.qml` | Synchronized `Process` + `StdioCollector` wrapper emitting `finished(exitCode, output)` only after both process exit and stdout flush. |
| `SettingsPage.qml` | Extracted in-panel Settings `ListView` with store/general controls and pinned Exit Settings footer. |
| `StoreMark.qml` | Shared store logo glyph / colorized Epic SVG mark used by list and Settings headings. |
| `ScrollEdgeFades.qml` | Shared top and bottom scroll edge fade + chevron overlay for scrolling lists. |
| `EntryField.qml` | Single-line Settings input drawn from key events, so no Qt text input reads the clipboard. |
| `EntryEdit.js` | Pure text-editing and clipboard-cleanup functions for `EntryField.qml`. No I/O. |
| `Model.js` | Pure functions: parse, allowlist, diff, notify, copy. No I/O. |
| `lib/capped-run` | Byte cap on a child's stdout, killing its process group when the cap is exceeded. |
| `lib/seen-state` | Private, atomic, no-follow read/write of `seen.json` (refusing empty or oversized payloads). |
| `lib/headless-browser` | Runs the first installed Chromium-family browser from fixed absolute paths; exits 127 when none is found. |
| `tests/` | Portable checks, plus a live harness. |
| `demo/` | Renders the real widget against a committed fixture, via a `curl` shim on `PATH`. Not part of the widget. |

## State

One durable file, `~/.local/state/salmun-nister.loot-drops/seen.json`,
written through `lib/seen-state`. It holds three records per store: `ids`, the
notification baseline of games already announced; `acknowledged`, the games the
user has marked seen (which the bar dot and row markers track); and `reminded`,
the games that have already fired a one-shot ending-soon reminder.

```json
{ "primed": true, "stores": { "steam": { "ids": ["405640"], "acknowledged": [], "reminded": [], "primed": true } } }
```

Everything else is per-instance and in memory: the game list, each store's error,
retry schedule and timestamp, and the cursor. Settings live inline in `shell.json`
as widget settings, edited from the in-panel Settings page or the Omarchy settings
UI, not in this file; edits update local state immediately and flush on panel
close (with a 5-second debounce safety net).

The Amazon Luna render keeps its anonymous browser profile at
`~/.local/state/salmun-nister.loot-drops/browser-profile`. It is a cache, not
state: removing it only makes the next render slower, and it holds no account.

Baselines are per store so disabling one store cannot disturb another. A store
with no baseline records silently; switching a store or an Epic mobile platform
back on drops that store's priming flag (`unprimeStore`), so its next fetch
re-records silently rather than announcing what it missed.

## Fetching

`curl` per enabled store, plus one headless browser render for Amazon Luna, each
in its own `CommandRunner`, so a slow or hanging store cannot delay the others
and one failure cannot mask the rest. Output is capped by `lib/capped-run`
before anything is parsed, and `Model.httpResultAction` separates process exit
codes, HTTP status codes, and a missing renderer (`exit 127`).
Failed stores schedule per-store exponential backoff retries with jitter while
preserving their last good game list.

Steam has no clean giveaway API, so its infinite-scroll search endpoint is read
and the HTML rows parsed for single-app, bundle, and package entries. Epic's
site feed only carries Epic's own weekly free-games programme, so a
developer-run 100%-off promotion never appeared there; Epic is asked through the
store's catalog GraphQL instead, filtered to offers currently on sale in the
zero-price band, then to zero-discount windows whose `endDate` is still in the
future, because Epic keeps expired promotions in the array. A second alias in
the same GraphQL request queries Epic's `freegames` pool for upcoming offers
(`epicShowUpcoming`) with no extra round trip. GOG's public giveaway banner
lives in `sections.gog.com/v1/pages/2f?locale=en-US`: an empty storefront
answers `200` with no `GIVEAWAY_SECTION` (one request), and when one is live a
second GET reads `sections.gog.com/v1/pages/2f/sections/<sectionId>?locale=en-US`
for `properties.product` and `properties.endDate`. Clicks open GOG's homepage
claim banner (`https://www.gog.com/#giveaway`), because the `/game/<slug>` page
can still show a paid discount price while a banner giveaway is running.

Epic's mobile programme is separate from PC and has no web GraphQL presence:
`platform=android` and `platform=ios` on the platform discover feed are each
one GET. The two feeds are merged into the `epic` bucket with the `epic`
baseline, each row tagged with its platform so `openGame` follows the same
allowlist path as PC. A fetch whose mobile part fails is displayed but does not
move the baseline, so a returning feed does not replay its list as new.

Amazon Luna has no endpoint a script may read: its claims grid exists only after
the page's scripts run, and its GraphQL rejects clients without a browser's TLS
fingerprint (a `curl` POST is answered with a bot block). So the widget renders
the signed-out claims page with `lib/headless-browser --headless --dump-dom`,
which picks the first executable path from `Model.RENDERER_CANDIDATES`
(Google Chrome, Chromium, Brave, Brave Origin, Microsoft Edge, Vivaldi or
Opera) and execs it under `lib/capped-run` and `timeout`, which supplies the
deadline `curl` gives itself. Firefox and other engines have no `--dump-dom` flag
and are not candidates. The profile lives inside the state directory and holds
only what any signed-out visitor's session holds; no account, cookie or token
from the user's browser is read. A page without the grid is an error, not an
empty store. Redemption storefront badges (`GOG`, `Epic`, `Amazon`, etc.) are
inferred locally from the claim URL slug with no extra requests.

## Trust boundary

Every network value is treated as untrusted, because it is attacker-controlled
if a store is compromised or the connection is intercepted. Two rules hold
everywhere, and both are enforced in `Model.js` rather than at call sites:

1. **Links are rebuilt or allowlisted.** Steam URLs are rebuilt from digits-only
   app/bundle/package ids (and optional `steam://store/<id>` URIs for single
   apps when `steamUseClient` is enabled) and Amazon's from the claim path's slug
   and item id; Epic and GOG links pass `safeUrl`, which requires https, the
   store's exact host, and a bounded, credential-free authority. Anything else
   becomes the store's search page. `diffStore` re-applies this before an alert
   reaches the notification server.
2. **Titles are plain text.** Tags are stripped, entities are decoded, then
   angle brackets, control characters and bidirectional overrides are removed
   and the result is capped. Every `Text` element that shows a store-provided
   string uses `Text.PlainText`.

Leading dashes are stripped from notification headlines, because the headline
occupies an option position that is parsed before the positional argument.

## Rendering

The panel is a private `KeyboardPanel` sibling, not a top-level `panel` kind. It
lists enabled stores in a fixed order, each with its games and a state line. A
store switched off is absent from the list entirely, because it is not watched.
Games from all stores form one flat list for the cursor, so arrow keys move
through the whole panel while the layout stays grouped. `visibleGameList()` does
not depend on `nowMs`, so the 30-second clock tick updates countdowns and
ending-soon indicators inside delegates without rebuilding the `ListView` model
or resetting scroll position. Epic mobile rows carry a platform glyph after the
title and sit in the `epic` group.

The footer's gear, or `,`, swaps the list for `SettingsPage.qml` inside the same
panel: switches grouped per store, then the general toggles, refresh interval,
notification cap, hide-seen filter and country. `Esc` cancels an active field
edit or returns from Settings to the list before it closes the panel. The page is
a second `ListView` with the same pinned-footer and edge-fade rules, so long
settings lists scroll rather than growing the panel.

The hero and its rule are pinned above the list, and the footer's rule and
controls are pinned below it, so only the rows scroll between them. A fade and a
small chevron at either edge of the list mark content continuing that way,
because the scrollbar is auto-hidden. With `hideSeen` on, each store's seen games
are dropped and a non-game `hidden` summary row is appended last; the cursor
skips it and the counts still include it. Upcoming Epic rows (`epicShowUpcoming`)
likewise sit after live/hidden rows and are skipped by the keyboard cursor.

External text uses `Text.PlainText` throughout, including inside delegates.

## Testing

`tests/model.test.mjs` loads `Model.js` as plain JavaScript and drives it against
saved fixtures: the real Steam payload, a hand-built Epic payload covering
expired, paid and upcoming offers, Epic's real Android and iOS discover feeds
with added expired and free-to-play entries, GOG's storefront sections index
and `GIVEAWAY_SECTION` detail shapes, and a
real signed-out Amazon Luna claims page. It is where the URL allowlist, the title
scrub and the silencing rules are pinned.

`tests/qml/lint` runs the real Qt `qmllint` against a shim for `qs.Commons` and
`qs.Ui`. The `qmllint` on `PATH` is a stub that reports nothing; the script uses
`/usr/lib/qt6/bin/qmllint` and fails on any error or syntax warning.

`tests/helpers` asserts the byte cap holds, that a FIFO or symlink planted at
the state file is refused rather than followed, that the directory ends up
private, and that the byte cap holds against a child that keeps writing.

`tests/harness/run` loads the real widget into a real Quickshell instance against
the live stores, with a stubbed bar and a temporary state directory. It is the
only check that exercises transport, and it is not part of `./tests/run`.

Node is a development dependency for the portable checks; it is not used by the
runtime widget.
