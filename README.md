<h1 align="center">Loot Drops</h1>

<p align="center">Never miss a free game drop. Loot Drops watches Steam, Epic Games, GOG, and optionally Amazon Luna for limited-time free-to-keep games and alerts you when new ones appear.</p>

<p align="center"><a href="https://github.com/tcballard/omarchy-badges"><img alt="Built for Omarchy: Plugin" height="20" src="https://raw.githubusercontent.com/tcballard/omarchy-badges/75975e5b5bf75e7ede3764bcd2950046f7abfe2c/badges/v1/omarchy-plugin.svg"></a></p>

A treasure chest in your bar. Click it to view everything currently free to keep,
grouped by store and one click from each store page. New drops send one desktop
notification per game with actions to open the store page, mark it seen, or open
the panel.

**No accounts, API keys, or logins.** Loot Drops reads only public store pages
and never writes outside its own state directory. Amazon Luna is opt-in (off by
default) because claiming its games requires an Amazon Prime membership in your
browser.

<p align="center"><img alt="Loot Drops panel in the Piedmont Gold theme, listing 13 free games from Epic Games and Amazon Luna, including an Android and an iOS Epic giveaway" src="preview.png" width="410"></p>

<p align="center"><sub>Live capture on Omarchy 4.5.0-3 (Piedmont Gold) with Amazon Luna and Epic mobile feeds enabled. See <a href="docs/ACCEPTANCE.json">docs/ACCEPTANCE.json</a> for acceptance evidence.</sub></p>

## Install

```bash
omarchy plugin add https://github.com/salmun-nister/omarchy-loot-drops --enable right
```

Or clone manually and rescan:

```bash
git clone https://github.com/salmun-nister/omarchy-loot-drops \
  ~/.config/omarchy/plugins/salmun-nister.loot-drops
omarchy-shell shell rescanPlugins
omarchy plugin enable salmun-nister.loot-drops right
```

No extra dependencies: `python3`, `curl`, and a Chromium-based browser (Omarchy
ships Google Chrome or Chromium) are included in Omarchy. Amazon Luna also works
with Brave, Brave Origin, Microsoft Edge, Vivaldi or Opera.

## Removing

```bash
omarchy plugin remove salmun-nister.loot-drops
# or keep it installed without running:
omarchy plugin disable salmun-nister.loot-drops
```

Removal preserves `~/.local/state/salmun-nister.loot-drops/` (`seen.json` and,
if Amazon Luna was used, its anonymous browser profile) so reinstalling does
not re-announce games you have already seen. Delete that directory for a clean
slate. Plain-directory installs are backed up to
`~/.config/omarchy/plugins/.salmun-nister.loot-drops.bak.<timestamp>` by Omarchy.

## Using it

| Action | What happens |
| --- | --- |
| Left-click / Middle-click the chest | Open the panel / Refresh stores now |
| Click a game / Click its coin | Open its store page (and mark seen) / Mark seen without opening |
| Eye (`v`) | Hide or show games you have marked seen |
| Checkmark (`Shift+S`) | Mark all visible games as seen |
| Gear (`,`) | Open or close Settings |
| `r` | Refresh stores now |
| `s` | Toggle the highlighted game's seen state |
| `y` | Copy the highlighted game's store link |
| `j` / `k` | Move down / up |
| `?` | Toggle the shortcut list |
| `Esc` | Leave Settings, or close the panel |

- **Unseen indicators**: a dot sits on the bar icon while any watched store has
  unseen games. Unseen rows show a coin marker — or a red hourglass when an Epic
  or GOG giveaway is in its final 24 hours.
- **Store sections**: each enabled store lists unseen games first, with
  right-aligned end-date countdowns (`3d`, `6h`), `· DLC` tags on Epic add-ons,
  Android/iOS glyphs on Epic mobile rows, optional muted upcoming Epic rows, and
  redemption storefront badges (`· GOG`, `· Epic`, etc.) on Amazon Luna rows.
- **Muting vs disabling**: muting a store silences notifications while keeping
  its games and bar dot; disabling a store stops fetching and removes it from
  the list.

## Notifications

New giveaways send one `Loot Drop from <store>` notification per game (stacked
under one card), with three actions:

| Button | What it does |
| --- | --- |
| **View All** | Open the panel (also triggered by clicking the notification) |
| **Open Game Store** | Mark the game seen and open its store page |
| **Mark as seen** | Mark the game seen without opening it |

When a store exceeds `maxStoreNotifications` in a single check, its games are
bundled into one summary notification with **View All** only. With
`endingSoonNotify` enabled, unseen giveaways also send a one-time
`Ending Soon on <store>` reminder in their final 24 hours.

## Theming

The panel uses the shell's theme tokens and adapts live to your active theme:

<table align="center">
<tr>
<td align="center"><img alt="Loot Drops panel in the Aonagi theme" src="docs/themes/aonagi.png" width="320"><br><sub>Aonagi</sub></td>
<td align="center"><img alt="Loot Drops panel in the Sumi Day theme" src="docs/themes/sumi-day.png" width="320"><br><sub>Sumi Day</sub></td>
</tr>
<tr>
<td align="center"><img alt="Loot Drops panel in the Outpost theme" src="docs/themes/outpost.png" width="320"><br><sub>Outpost</sub></td>
<td align="center"><img alt="Loot Drops panel in the Sunlit Sands theme" src="docs/themes/sunlit-sands.png" width="320"><br><sub>Sunlit Sands</sub></td>
</tr>
</table>

## Settings

Edit settings in the panel (gear / `,`), through Omarchy's settings UI, or
directly on the widget's entry in `~/.config/omarchy/shell.json` (changes
hot-reload). Re-enabling a store or Epic mobile feed re-primes it silently so it
does not flood notifications for missed games.

| Setting | Default | What it does |
| --- | --- | --- |
| `refreshMinutes` | `90` | Check interval in minutes (30–720). |
| `maxStoreNotifications` | `3` | Per-store cap on individual notifications (0–20; `1` always bundles, `0` disables the cap). |
| `hideSeen` | `false` | Collapse seen games into a per-store count. |
| `endingSoonNotify` | `false` | Send a one-time reminder when an unseen giveaway enters its final 24 hours. |
| `steamEnabled` | `true` | Watch Steam. |
| `steamUseClient` | `false` | Open single-app Steam giveaways via `steam://store/<id>` (bundles/packages stay in the browser). |
| `epicEnabled` | `true` | Watch the Epic Games Store. |
| `epicMobileAndroid` | `false` | Include Epic's Android weekly free games (claimed in the Epic Games app). |
| `epicMobileIos` | `false` | Include Epic's iOS weekly free games (claimed in the Epic Games app). |
| `epicHideAddOns` | `false` | Hide Epic DLC and add-on giveaways. |
| `epicShowUpcoming` | `false` | Show next week's announced Epic games muted (no dot or notifications). |
| `gogEnabled` | `true` | Watch GOG. |
| `amazonEnabled` | `false` | Watch Amazon Luna via a headless Chromium-based browser (signed out; claiming requires Prime). |
| `steamNotify` | `true` | Notify on new Steam giveaways. |
| `epicNotify` | `true` | Notify on new Epic giveaways. |
| `gogNotify` | `true` | Notify on new GOG giveaways. |
| `amazonNotify` | `true` | Notify on new Amazon Luna giveaways. |
| `country` | `""` | Optional ISO 3166-1 country code (`US`, `DE`, `GB`) for Steam and Epic (mobile falls back to `US`). |

```json
{ "id": "salmun-nister.loot-drops", "refreshMinutes": 90, "gogNotify": false }
```

## How it works

- **Quiet first run**: the first fetch records what is already free without
  sending notifications.
- **Independent per-store fetches**: each store fetches separately, refreshes on
  panel open when stale, and retries with exponential backoff on failure while
  keeping its last good list visible.
- **Public endpoints only**: every URL is allowlisted to its store host and
  every title is scrubbed to plain text before rendering or notifying. See
  [SECURITY.md](SECURITY.md).

| Store | Host |
| --- | --- |
| Steam | `store.steampowered.com` |
| Epic | `store.epicgames.com` |
| Epic Mobile (Android/iOS) | `egs-platform-service.store.epicgames.com` |
| GOG | `sections.gog.com` (links open `www.gog.com`) |
| Amazon Luna | `luna.amazon.com` (rendered signed out in a headless Chromium-based browser) |

**Not currently included:** cover art, permanently-free / free-to-play
catalogues (only limited-time claim-and-keep offers are tracked), upcoming
lists outside Epic, and end-date countdowns for Steam or Amazon Luna (neither
publishes end dates).

## Development

```bash
./tests/run          # portable checks
./tests/harness/run  # live widget in Quickshell against real stores
```

[Development](docs/DEVELOPMENT.md) · [Design](DESIGN.md) ·
[Architecture](ARCHITECTURE.md) · [Release process](docs/RELEASE.md) ·
[Security](SECURITY.md) · [Issues](https://github.com/salmun-nister/omarchy-loot-drops/issues)

## Compatibility

Intended for Omarchy 4 / Hyprland and verified live on **Omarchy 4.6.1-1**
(Hyprland 0.57.2, kernel 7.3.8-4-omarchy, Quickshell 0.3.2): bar widget, panel,
Settings page, all four live stores, notifications, IPC actions, and
install/update/removal. Amazon Luna is opt-in and depends on regional
availability and anti-bot behaviour. Vertical bars are untested. Requires
Omarchy's bundled Nerd Fonts package (glyphs pinned to Nerd Fonts 3.5.1). See
[docs/ACCEPTANCE.json](docs/ACCEPTANCE.json) for recorded commands and results.

## Credits

**Inspired by [Steam Sniper](https://github.com/nille/omarchy-steam-sniper)** by
nille, which watches Steam alone for games that are free to keep. Loot Drops is
an independent work adding Epic, GOG, and Amazon Luna, per-store controls, a
hide-seen filter, and independent per-store baselines.

Steam, Epic Games, GOG, and Amazon Luna are trademarks of their respective
owners. Loot Drops is an independent project, not affiliated with, endorsed by,
or sponsored by them.

Built with [Build Omarchy Plugins](https://github.com/tcballard/build-omarchy-plugins)
guidance. No third-party code is vendored; media and lineage are recorded in
[CREDITS.md](CREDITS.md).

## Licence

[MIT](LICENSE). Third-party software and media retain their own licences.
