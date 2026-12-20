# Security

Do not post credentials or sensitive exploit details in a public issue. Use GitHub
private vulnerability reporting if enabled; otherwise ask the maintainer for a
private reporting channel before sending sensitive details. No response-time
commitment is implied.

## What this plugin touches

This plugin runs unsandboxed inside your long-running `omarchy-shell` process.
That is true of every shell plugin, and it is why the surface below is kept short
and explicit.

| Kind | Detail |
| --- | --- |
| Network | Five store fetch hosts (`store.steampowered.com`, `store.epicgames.com`, `egs-platform-service.store.epicgames.com`, `sections.gog.com`, `luna.amazon.com`). One GET each per refresh for Steam, GOG's sections index (plus one GET per active `GIVEAWAY_SECTION`, capped at 3), and each enabled Epic mobile platform, one POST for Epic's PC catalogue; Amazon Luna is one signed-out page render in a headless Chromium-based browser, whose page loads its own assets. No credentials, no accounts, no `sudo`. |
| Process | `omarchy-shell` (including the notification actions that call back into the widget), `omarchy-notification-send`, `xdg-open` (via `Qt.openUrlExternally`, for panel rows and the widget's store-page action), the Chromium-family browser picked from fixed absolute paths by `lib/headless-browser` (Amazon Luna only), and — only on an explicit paste in a Settings field — `wl-paste` under `lib/capped-run` and `timeout`. All named with resolved paths and argv, never a shell string. |
| Clipboard | Read only when you paste with Ctrl+V or Shift+Insert into a Settings field, out of process under a two-second deadline and a 4096-byte cap. It is never read when another application changes it. Copying from a field or pressing `y` on a game row writes the allowlisted URL/text to the clipboard and never reads it. |
| Files | `seen.json`, written atomically through a no-follow helper; plus an anonymous browser profile (Amazon Luna only) under the same directory. Settings are written through the shell's own widget-entry API, not by this plugin. |
| Privileged operations | None. |
| Credentials read | None. |

Nothing is sent anywhere except to the store endpoints and the assets their pages
load, and, when you click, your own browser (or the Steam client via `steam://store/<id>` when `steamUseClient` is enabled).

## The trust boundary

Everything read from a store is attacker-controlled if that store is compromised
or the connection is intercepted. Two rules hold across every code path, and both
are enforced in `Model.js` so no call site can skip them:

**Links.** A URL is never launched because the network said so.

- Steam URLs are rebuilt from digits-only app, bundle, or package ids (and
  `steam://store/<id>` for single apps when `steamUseClient` is enabled uses the
  same digits-only check) and Amazon's from the claim path's slug and item id;
  the response's host and query string are discarded rather than validated.
- Epic and GOG links pass `safeUrl`, which requires `https`, the store's exact
  host, an authority with no credentials and no port, and a bounded length. The
  check compares the whole authority, so `store.steampowered.com.evil.test` and
  `user@store.steampowered.com` both fail.
- Anything rejected becomes that store's search page, never an empty launch.
- `diffStore` re-applies the allowlist before an alert reaches the notification
  server; the notification carries only the store and a scrubbed id, and the
  widget re-applies the allowlist again before opening, so a URL cannot be
  laundered through the seen-state comparison or opened unvetted.

**Notification actions.** `openGame` and `markSeen` arrive over IPC with a store
and a game id. The id is scrubbed and matched against the current list, and the
URL is re-derived from the allowlisted record, so an IPC caller can neither open
an arbitrary URL nor acknowledge anything outside the configured stores. `list`
is read-only and returns allowlisted URLs and scrubbed titles.

**Titles.** A title is rendered as plain text, never markup. Tags are stripped,
HTML entities are decoded, then angle brackets, C0/C1 control characters and
bidirectional overrides are removed and the result is capped at 120 characters.
Numeric entities are decoded through a code-point check that drops surrogates, so
`&#x202e;` cannot smuggle a bidi override past the literal filter. This matters
because the notification server advertises body markup and body hyperlinks.

**Notification headlines.** Leading dashes are stripped, because the headline
occupies an option position that is parsed before the positional argument and a
title of exactly `--exec` would otherwise be read as a flag.

**Response size.** Every response is read through `lib/capped-run`, which kills
a child that exceeds its cap, so a hostile or broken endpoint cannot stream
unbounded data into the shell process.

**Clipboard.** Qt's editable text inputs read the clipboard whenever another
application changes it, with no size limit and no deadline. The Settings fields
are therefore drawn from key events (`EntryField.qml`, `EntryEdit.js`) and never
instantiate a Qt text input. The only read is an explicit paste, out of process,
through `lib/capped-run` with a two-second `timeout` and a 4096-byte cap; an
oversized read is refused rather than truncated. `tests/qml-surface.test.mjs`
fails if runtime QML reintroduces a `TextField`, `TextInput`, `TextEdit` or
`TextArea`, or reads `Quickshell.clipboardText` or reaches the clipboard outside
that one bounded paste path. A field keeps the
keyboard when it loses the focus, including when another window takes it, so
the clipboard picker still pastes through that one bounded path instead of
reaching a Qt text input somewhere else. A read that did not finish normally
changes nothing: the field keeps its value and its selection, so a rejected
or truncated transfer cannot empty a setting.

**State file.** `lib/seen-state` opens the directory and file with
`O_NOFOLLOW`, refuses anything that is not a regular file owned by you, rejects
empty or oversized payloads, caps the read, and replaces the file by rename so a
reader never sees a partial write. `tests/helpers` asserts that a planted FIFO,
planted symlink, and empty write are all refused, and that a failed write leaves
the previous file whole.

## What is deliberately absent

No agent, model or AI integration. No credential broker. No privileged setup. No
install hook, and nothing is fetched at plugin-add time. No store account is ever
read, and no account cookie or token is stored, forwarded or accepted. The
Amazon Luna store is rendered signed out; its profile holds only the anonymous
cookies that page sets for any visitor. No background clipboard read.

Because there is no automated claim or purchase path, the worst outcome of a
compromised response is a wrong game title and a link to a store page you can
see before you act on it.

## Reporting

Report a problem privately. A useful report includes the store involved, what you
expected, and what happened — a title that rendered oddly is the most valuable
kind of report, because it means the scrub missed something.
