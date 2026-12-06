.pragma library

// Parsing, allowlisting, seen-id transitions and notification copy for every
// store. Every value here comes from a network response that is
// attacker-controlled if the store is wrong or the connection is intercepted,
// so nothing leaves this file without passing the host allowlist or the title
// scrub. The widget owns transport, persistence and rendering.

var STORES = ["steam", "epic", "gog", "amazon"]

var STORE_LABELS = {
  "steam": "Steam",
  "epic": "Epic Games",
  "gog": "GOG",
  "amazon": "Amazon Luna"
}

// Store marks beside each header. Steam, GOG and Amazon use the real logos from
// the Material Design and Font Awesome sets in Nerd Fonts 3.5.1 (U+F04D3,
// U+F0BA1 and U+F270; GOG's codepoint moves between releases, so the version
// matters). Nerd Fonts ships no Epic mark at all, so the widget draws Epic from
// a bundled monochrome logo (assets/epic.svg) colorized to the theme.
// The IpcHandler target the bar widget registers and the notification's click
// action addresses. Both sides read it from here so they cannot drift apart:
// a notification that calls a target the widget no longer publishes would
// silently do nothing.
var IPC_TARGET = "salmun-nister.loot-drops"

var STORE_GLYPHS = {
  "steam": "\u{F04D3}",
  "gog": "\u{F0BA1}",
  "amazon": "\u{F270}"
}

// Epic's mobile giveaways are folded into the `epic` store rather than a new
// one: they share its host, baseline and notification batching, and the same
// weekday rotation. Each mobile row carries the platform it is claimed on,
// shown as a glyph after the game name. Both marks are from the Material
// Design set in Nerd Fonts — the Android robot (U+F0032) and Apple iOS
// (U+F0037) — private-use, so they take the theme colour.
var PLATFORM_GLYPHS = {
  "android": "\u{F0032}",
  "ios": "\u{F0037}"
}
var PLATFORMS = ["android", "ios"]

function platformGlyph(platform) {
  return PLATFORM_GLYPHS[platform] || ""
}

// The notification label: name, then an interpunct and the platform glyph for
// a mobile game, so it reads e.g. "Chants of Sennaar · 󰀲 ". The trailing space
// keeps the glyph off a following comma in a bundled list, and is invisible
// when the label is the whole subtitle of a single-game card.
function gameDisplayTitle(game) {
  var title = modeTitle(game)
  var platform = game && (game.platform || "")
  if (PLATFORMS.indexOf(platform) < 0) return title
  return title + " \u00B7 " + platformGlyph(platform) + " "
}

function modeTitle(game) {
  if (!game) return ""
  return scrubTitle(game.title)
}

// The mobile discover feed lives on a different host than the web store.
// Links still point at store.epicgames.com and pass the same allowlist; this
// host is only the fetch transport.
var EPIC_MOBILE_HOST = "egs-platform-service.store.epicgames.com"

// Epic mobile is the only store with sub-platform toggles: the same game can
// be claimed on Android, on iOS, or both, and the user may show either.
function epicMobile(settings) {
  return {
    "android": setting(settings, "epicMobileAndroid", false),
    "ios": setting(settings, "epicMobileIos", false)
  }
}

// The mobile catalogue has no web GraphQL presence: category=mobile returns
// nothing there, so the app reads the platform discover feed instead. One
// GET per platform, no auth. `count` is hard-capped at 10 and `country` is
// required, so a blank setting falls back to US rather than sending "".
function epicMobileUrl(platform, country) {
  if (PLATFORMS.indexOf(platform) < 0) return ""
  var cc = normalizeCountry(country) || "US"
  return "https://" + EPIC_MOBILE_HOST
    + "/api/v2/public/discover/home?count=10&country="
    + encodeURIComponent(cc)
    + "&locale=en-US&platform=" + encodeURIComponent(platform)
    + "&start=0&store=EGS"
}

// GOG's public giveaway banner lives in the storefront sections feed rather
// than on www.gog.com. Clickable links still point at www.gog.com and pass the
// same allowlist; this host is only the fetch transport.
var GOG_SECTIONS_HOST = "sections.gog.com"
var GOG_MAX_SECTIONS = 3
var GOG_SECTION_ID_RE = /^[A-Za-z0-9-]{1,64}$/

function gogPageUrl() {
  return "https://" + GOG_SECTIONS_HOST + "/v1/pages/2f?locale=en-US"
}

function gogSectionUrl(sectionId) {
  var id = String(sectionId == null ? "" : sectionId).trim()
  if (!GOG_SECTION_ID_RE.test(id)) return ""
  return "https://" + GOG_SECTIONS_HOST + "/v1/pages/2f/sections/" + id + "?locale=en-US"
}

// Short forms, used only by the panel's subtitle. That line is uppercased and
// letter-spaced, so "Epic Games" makes it long enough to wrap; the headers and
// the notification headline keep the full names.
var STORE_SHORT = {
  "steam": "Steam",
  "epic": "Epic",
  "gog": "GOG",
  "amazon": "Amazon"
}

// The canonical host each store's links may point at. A title and a URL both
// reach sinks that launch a browser, so the URL is rebuilt from the parsed id
// rather than trusted from the response wherever the store allows it.
var HOSTS = {
  "steam": "store.steampowered.com",
  "epic": "store.epicgames.com",
  "gog": "www.gog.com",
  "amazon": "luna.amazon.com"
}

var SEARCH_URLS = {
  "steam": "https://store.steampowered.com/search/?maxprice=free&specials=1",
  "epic": "https://store.epicgames.com/free-games",
  "gog": "https://www.gog.com/#giveaway",
  "amazon": "https://luna.amazon.com/claims/home"
}

// U+F0726, the Material Design treasure chest in the Nerd Font. Deliberately
// not U+26A1: that codepoint has Emoji_Presentation=Yes, so Qt hands it to
// the colour emoji font and it paints its own colour in every theme,
// ignoring the palette. A private-use codepoint has no emoji presentation,
// so this one renders monochrome and takes the colour it is given, like
// every bar icon.
var BAR_ICON = "󰜦"
// U+EDE8, the Font Awesome coins glyph (a stack of coins) in Nerd Fonts 3.5.1.
// Private use like BAR_ICON, so it paints monochrome and takes the theme colour.
// Marks a game the panel has not acknowledged yet. Note the codepoint moved
// between Nerd Fonts releases: F51E, the Font Awesome coins position in 3.0,
// is oct-stack in 3.5.1, so the version matters here as it does for the GOG mark.
var NEW_GAME_GLYPH = "\u{EDE8}"
// U+F253, the Font Awesome "hourglass-end" (sand almost run out) in Nerd Fonts
// 3.5.1. Private use like the other marks, so it paints monochrome and takes the
// colour it is given. It stands in for the coin when a giveaway is ending soon.
var HOURGLASS_GLYPH = "\u{F253}"
// How close to a giveaway's end counts as "ending soon". A date already past
// still counts (see endingSoon), so the mark survives until a refresh drops the
// game or moves its end date back out of the window.
var ENDING_SOON_MS = 24 * 60 * 60 * 1000
var MAX_BYTES = 4000000
var MAX_GAMES = 40
var MAX_TITLE = 120
var MAX_BLOCK = 20000
var MAX_ID = 64
var MAX_SEEN_BYTES = 65536
var MAX_SEEN_IDS = 120
var USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

// Redemption storefront labels inferred from Amazon Luna claim URL slugs
// (e.g. /claims/doom-gog/dp/... -> "gog"). Zero extra network requests.
var REDEEM_LABELS = {
  "gog": "GOG",
  "epic": "Epic",
  "amazon": "Amazon",
  "microsoft": "MS",
  "legacy": "Legacy",
  "ea": "EA",
  "ubisoft": "Ubisoft"
}

function redeemLabel(redeem) {
  return REDEEM_LABELS[redeem] || ""
}

function amazonRedeemFromSlug(slug) {
  var s = String(slug || "").toLowerCase()
  if (s.endsWith("-gog")) return "gog"
  if (s.endsWith("-epic") || s.endsWith("-egs")) return "epic"
  if (s.endsWith("-aga") || s.endsWith("-amazon")) return "amazon"
  if (s.endsWith("-microsoft") || s.endsWith("-ms")) return "microsoft"
  if (s.endsWith("-legacy")) return "legacy"
  if (s.endsWith("-ea")) return "ea"
  if (s.endsWith("-ubisoft") || s.endsWith("-uplay")) return "ubisoft"
  return ""
}
// The refresh interval bounds, shared with the manifest schema so the settings
// slider and the normaliser cannot drift apart.
var REFRESH_MIN = 30
var REFRESH_DEFAULT = 90
var REFRESH_MAX = 720

// How many per-game notifications one store may send at once before its new
// games are bundled into a single summary instead. 0 means no limit.
var NOTIFY_BUNDLE_DEFAULT = 3
var NOTIFY_BUNDLE_MAX = 20

// Stale is derived from the interval rather than fixed. A constant drifts out of
// proportion the moment the interval changes — at a 90-minute default a fixed
// four hours is barely more than one missed poll, and at 720 it would be under
// one. 1.5x keeps "stale" meaning "we may have missed something" at any rate.
var STALE_MULTIPLIER = 1.5

// Steam ids are digits. Epic, GOG and Amazon use opaque ids, so the safe
// character set is shared and the host allowlist does the real work. Amazon
// claim ids are 50 characters ("amzn1.pg.item." plus a UUID), hence the cap.
var ID_RE = /^[A-Za-z0-9._-]{1,64}$/
var STEAM_ID_RE = /^\d{1,10}$/

var MAX_URL = 300
var URL_RE = /^https:\/\/[A-Za-z0-9.-]{1,253}(\/[!-~]*)?$/

// ---------------------------------------------------------------------------
// Shared scrubbers
// ---------------------------------------------------------------------------

// Every display sink reads through here, so the order matters. Whole tags are
// removed first, entities are decoded second (decoding turns "&lt;b&gt;" back
// into a live tag), and only then are stray angle brackets and control
// characters stripped, because the notification server advertises body markup
// and body hyperlinks.
function scrubTitle(value) {
  return decodeEntities(
      String(value == null ? "" : value).replace(/<[^>]*>/g, ""))
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE)
}

function scrubId(value) {
  var id = String(value == null ? "" : value).trim()
  return ID_RE.test(id) ? id : ""
}

function decodeEntities(value) {
  return String(value == null ? "" : value)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]{1,6});/gi, function(_, hex) {
      return safeFromCodePoint(parseInt(hex, 16))
    })
    .replace(/&#(\d{1,7});/g, function(_, dec) {
      return safeFromCodePoint(parseInt(dec, 10))
    })
}

function safeFromCodePoint(code) {
  if (!isFinite(code) || code < 32 || code > 0x10ffff) return ""
  // Surrogates would let a title encode a bidirectional or format control
  // through a numeric entity, so they are dropped like the literal forms.
  if (code >= 0xd800 && code <= 0xdfff) return ""
  if (code >= 0x202a && code <= 0x202e) return ""
  if (code >= 0x2066 && code <= 0x2069) return ""
  return String.fromCodePoint(code)
}

// Returns "" for anything that is not an https URL on the store's own host, so
// callers fall back to the store's search page rather than launching what the
// network sent. The path is re-checked character by character because a URL
// carrying credentials or a second origin is the thing this must not open.
function safeUrl(store, value) {
  var url = String(value == null ? "" : value).trim().split("#")[0]
  if (!url || url.length > MAX_URL || !URL_RE.test(url)) return ""
  var host = HOSTS[store]
  if (!host) return ""
  var authority = url.slice("https://".length).split("/")[0]
  if (authority.toLowerCase() !== host) return ""
  return url
}

// The page to open when a row's own link is unusable, or when right-clicking
// the bar mark with no particular store in mind. Falls back to the first
// enabled store rather than to nothing, so it always returns a real URL for a
// store this plugin knows about.
function searchUrl(store, firstEnabled) {
  var target = HOSTS[store] ? store : (HOSTS[firstEnabled] ? firstEnabled : "")
  return target ? SEARCH_URLS[target] : ""
}

// Optional Steam desktop client URI for single-app Steam giveaways. Strictly
// digits-only app ids; bundles and packages fall back to the HTTPS store URL.
function steamClientUrl(game) {
  if (!game || game.store !== "steam") return ""
  var id = String(game.id == null ? "" : game.id).trim()
  return STEAM_ID_RE.test(id) ? ("steam://store/" + id) : ""
}

// Classify a completed fetch command's exit status and stdout before parsing.
// Separating process exit codes from HTTP status codes prevents network
// failures, HTTP 4xx/5xx, or missing Chromium (exit 127) from being misreported
// as "Store returned an unexpected response".
function httpResultAction(store, exitCode, raw) {
  var label = STORE_LABELS[store] || store
  if (store === "amazon" && exitCode === 127) {
    return {
      ok: false,
      empty: false,
      body: "",
      error: "Chromium is required but was not installed",
      retryable: false
    }
  }
  if (exitCode !== 0) {
    return {
      ok: false,
      empty: false,
      body: "",
      error: "Could not reach " + label,
      retryable: true
    }
  }
  var text = String(raw == null ? "" : raw)
  if (store === "amazon") {
    return { ok: true, empty: false, body: text, error: "", retryable: false }
  }
  var split = text.lastIndexOf("\n")
  if (split < 0) {
    return { ok: true, empty: false, body: text, error: "", retryable: false }
  }
  var code = text.slice(split + 1).trim()
  var body = text.slice(0, split)
  if (!/^2\d\d$/.test(code)) {
    return {
      ok: false,
      empty: false,
      body: "",
      error: "Could not reach " + label,
      retryable: true
    }
  }
  return { ok: true, empty: false, body: body, error: "", retryable: false }
}

function enabled(settings) {
  return {
    "steam": setting(settings, "steamEnabled", true),
    "epic": setting(settings, "epicEnabled", true),
    "gog": setting(settings, "gogEnabled", true),
    // Off by default: this store renders a page in headless Chromium, so it
    // costs more than a single request and is only worth it if the user wants
    // Amazon's giveaways.
    "amazon": setting(settings, "amazonEnabled", false)
  }
}

function notifyFor(settings) {
  return {
    "steam": setting(settings, "steamNotify", true),
    "epic": setting(settings, "epicNotify", true),
    "gog": setting(settings, "gogNotify", true),
    "amazon": setting(settings, "amazonNotify", true)
  }
}

function setting(settings, key, fallback) {
  if (!settings || typeof settings !== "object") return fallback
  var value = settings[key]
  return value === undefined || value === null ? fallback : value
}

function normalizeCountry(value) {
  var cc = String(value == null ? "" : value).trim().toUpperCase()
  return /^[A-Z]{2}$/.test(cc) ? cc : ""
}

// What the country field accepts as it is typed or pasted. ISO 3166-1
// alpha-2 is two letters, so anything else is dropped where it arrives
// rather than at commit time, where a whole entry would be lost. The value
// is upper-cased on the way in, so "us" shows as "US" while it is typed.
function countryInput(value) {
  var cc = String(value == null ? "" : value).toUpperCase().replace(/[^A-Z]/g, "")
  return cc.slice(0, 2)
}

// The shared store country. "steamCountry" is the key from when the setting
// only covered Steam; it stays as a read fallback so an upgrade does not reset
// a country the user chose.
function countrySetting(settings) {
  return normalizeCountry(setting(settings, "country", setting(settings, "steamCountry", "")))
}

// The one-time copy of the old key into the shared one. Null means there is
// nothing to move: no usable legacy value, or the new key is already present —
// even as "" — because then the user has seen the new setting and their value
// wins over the migration.
function countryPatch(settings) {
  if (!settings || typeof settings !== "object") return null
  if (settings.country !== undefined && settings.country !== null) return null
  var legacy = normalizeCountry(settings.steamCountry)
  return legacy ? { "country": legacy } : null
}

function normalizeRefreshMinutes(value) {
  var minutes = Math.round(Number(value))
  if (!isFinite(minutes)) minutes = REFRESH_DEFAULT
  return Math.max(REFRESH_MIN, Math.min(REFRESH_MAX, minutes))
}

// A store's per-game notification cap. An absent or unusable value falls back
// to the default; anything below 1 becomes 0, meaning no limit. The upper bound
// is the same one the settings schema shows the user, so the slider and this
// normaliser cannot disagree.
function normalizeMaxStoreNotifications(value) {
  if (value === undefined || value === null || value === "") return NOTIFY_BUNDLE_DEFAULT
  var n = Math.floor(Number(value))
  if (!isFinite(n)) return NOTIFY_BUNDLE_DEFAULT
  if (n < 1) return 0
  return Math.min(n, NOTIFY_BUNDLE_MAX)
}

// When data counts as stale, given the refresh interval it is on.
function staleAfterMs(refreshMinutes) {
  var minutes = normalizeRefreshMinutes(refreshMinutes)
  return Math.round(minutes * STALE_MULTIPLIER * 60 * 1000)
}

// Whether a giveaway's end is within ENDING_SOON_MS, or already past. A past end
// date deliberately still counts: the row is still listed, and the date may have
// been extended or the store simply not re-fetched yet. The mark therefore needs
// no memory of its own; it clears when a refresh drops the game or moves its end
// date more than the window away. An absent or malformed date yields no mark, so
// those rows read exactly as they did before.
function endingSoon(endsAt, nowMs) {
  var end = parseTime(endsAt)
  return end > 0 && end - Number(nowMs) <= ENDING_SOON_MS
}

// ---------------------------------------------------------------------------
// Store parsers
// ---------------------------------------------------------------------------

function parseStore(store, raw) {
  var text = String(raw == null ? "" : raw).trim()
  if (!text || text.length > MAX_BYTES) return { ok: false, games: [], error: "invalid-response" }
  if (store === "steam") return parseSteam(text)
  if (store === "epic") return parseEpic(text)
  if (store === "gog") return parseGog(text)
  if (store === "amazon") return parseAmazon(text)
  return { ok: false, games: [], error: "invalid-response" }
}

// Steam's infinite-scroll endpoint answers with JSON carrying a results_html
// blob of <a class="search_result_row"> elements. Anything else means we did
// not reach Steam.
function parseSteam(text) {
  var payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  // The endpoint always carries a results_html string. Its absence means we
  // did not reach Steam, and reporting that as "no free games" would silently
  // swallow an outage.
  if (typeof payload.results_html !== "string") {
    return { ok: false, games: [], error: "invalid-response" }
  }
  var rows = parseSteamRows(payload.results_html)
  if (rows === null) return { ok: false, games: [], error: "invalid-response" }
  return { ok: true, games: rows }
}

function parseSteamRows(html) {
  var games = []
  var seen = {}
  var text = String(html || "")
  var index = 0

  while (games.length < MAX_GAMES) {
    var start = text.indexOf("<a", index)
    if (start < 0) break
    var tagEnd = text.indexOf(">", start)
    if (tagEnd < 0) break
    var openTag = text.slice(start, tagEnd + 1)
    if (openTag.indexOf("search_result_row") < 0) {
      index = start + 2
      continue
    }
    var close = text.indexOf("</a>", tagEnd)
    if (close < 0) break
    var game = parseSteamRow(text.slice(start, close))
    index = close + 4
    if (!game || seen[game.id]) continue
    seen[game.id] = true
    games.push(game)
  }

  return games
}

function parseSteamRow(block) {
  var appId = firstId(matchAttr(block, "data-ds-appid"))
  var bundleId = appId ? "" : firstId(matchAttr(block, "data-ds-bundleid"))
  var pkgId = (appId || bundleId) ? "" : firstId(matchAttr(block, "data-ds-packageid"))

  var id = ""
  var url = ""
  if (appId) {
    id = appId
    url = "https://" + HOSTS.steam + "/app/" + appId + "/"
  } else if (bundleId) {
    id = "bundle-" + bundleId
    url = "https://" + HOSTS.steam + "/bundle/" + bundleId + "/"
  } else if (pkgId) {
    id = "sub-" + pkgId
    url = "https://" + HOSTS.steam + "/sub/" + pkgId + "/"
  } else {
    return null
  }

  // The href is dropped rather than validated: the canonical store URL is
  // rebuilt from a digits-only id, so there is nothing to allowlist.
  return {
    store: "steam",
    id: id,
    title: matchSteamTitle(block) || ("Steam " + id),
    url: url
  }
}

// Steam's row attributes are digits only, so a short anchored scan is enough.
// The value is bounded before it is returned because it is concatenated into a
// URL further down.
function firstId(value) {
  var match = String(value == null ? "" : value).match(/^\s*(\d{1,10})\s*$/)
  return match ? match[1] : ""
}

// Reads one quoted attribute out of a tag fragment. The name is escaped because
// it comes from the caller, and the captured value is length-bounded so a
// hostile page cannot make this return a megabyte.
function matchAttr(text, name) {
  var attribute = String(name == null ? "" : name).replace(/[^\w-]/g, "")
  if (!attribute) return ""
  var pattern = new RegExp(
    "(?:^|\\s)" + attribute + "\\s*=\\s*(?:\"([^\"]{0,512})\"|'([^']{0,512})')", "i")
  var match = String(text == null ? "" : text).match(pattern)
  if (!match) return ""
  return match[1] !== undefined ? match[1] : match[2]
}

function matchSteamTitle(text) {
  var block = String(text || "").slice(0, MAX_BLOCK)
  var match = block.match(/<span[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i)
  if (!match) return ""
  return scrubTitle(decodeEntities(match[1].replace(/<[^>]+>/g, "")))
}

// Epic's site feed only lists its own weekly free-games programme, so a
// developer-run 100%-off promotion never appears there. This catalog query asks
// for everything currently on sale in the zero-price band; onSale is what keeps
// permanently free-to-play titles out, since those have no sale window.
// Upcoming free games are not on sale yet (so onSale:true + priceRange:[0,0]
// omits them); the second alias queries Epic's weekly `freegames` pool in the
// same GraphQL request so announced next-week titles appear with zero extra
// round trips or hosts.
// priceRange must travel as a variable: its brackets are rejected inline.
var EPIC_QUERY = "query freeGames($country: String, $locale: String, $priceRange: String){Catalog{searchStore(country:$country,locale:$locale,onSale:true,priceRange:$priceRange,count:40){elements{title id offerType productSlug urlSlug catalogNs{mappings(pageType:\"productHome\"){pageSlug pageType}} promotions{promotionalOffers{promotionalOffers{startDate endDate discountSetting{discountType discountPercentage}}} upcomingPromotionalOffers{promotionalOffers{startDate endDate discountSetting{discountType discountPercentage}}}}}} upcoming:searchStore(country:$country,locale:$locale,category:\"freegames\",count:20){elements{title id offerType productSlug urlSlug catalogNs{mappings(pageType:\"productHome\"){pageSlug pageType}} promotions{upcomingPromotionalOffers{promotionalOffers{startDate endDate discountSetting{discountType discountPercentage}}}}}}}}"

function epicQuery(country) {
  return JSON.stringify({
    "query": EPIC_QUERY,
    "variables": {
      // Null, not "": Epic rejects an empty country code, and null reads as
      // "unset", which is what a blank setting should mean.
      "country": normalizeCountry(country) || null,
      "locale": "en-US",
      "priceRange": "[0,0]"
    }
  })
}

// Epic keeps a promotion array that includes finished offers, so a game counts
// as free only when a zero-discount window is still open at nowMs.
function parseEpic(text) {
  var payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    return { ok: false, games: [], upcoming: [], error: "invalid-response" }
  }
  var catalog = payload && payload.data && payload.data.Catalog
  var elements = catalog && catalog.searchStore && catalog.searchStore.elements
  if (!Array.isArray(elements)) {
    return { ok: false, games: [], upcoming: [], error: "invalid-response" }
  }

  var now = Date.now()
  var games = []
  var upcoming = []
  var seen = {}
  var seenUpcoming = {}
  for (var i = 0; i < elements.length; i++) {
    if (games.length < MAX_GAMES) {
      var game = epicGame(elements[i], now)
      if (game && !seen[game.id]) {
        seen[game.id] = true
        games.push(game)
        continue
      }
    }
    if (upcoming.length < MAX_GAMES) {
      var next = epicUpcomingGame(elements[i], now)
      if (next && !seen[next.id] && !seenUpcoming[next.id]) {
        seenUpcoming[next.id] = true
        upcoming.push(next)
      }
    }
  }
  var upcomingElements = catalog && catalog.upcoming && catalog.upcoming.elements
  if (Array.isArray(upcomingElements)) {
    for (var u = 0; u < upcomingElements.length && upcoming.length < MAX_GAMES; u++) {
      var nextOffer = epicUpcomingGame(upcomingElements[u], now)
      if (nextOffer && !seen[nextOffer.id] && !seenUpcoming[nextOffer.id]) {
        seenUpcoming[nextOffer.id] = true
        upcoming.push(nextOffer)
      }
    }
  }
  return { ok: true, games: games, upcoming: upcoming }
}

function epicIsAddOn(offerType) {
  return offerType === "ADD_ON" || offerType === "DLC" || offerType === "DEMO"
}

function filterEpicAddOns(games, hideAddOns) {
  var list = Array.isArray(games) ? games : []
  if (!hideAddOns) return list
  var out = []
  for (var i = 0; i < list.length; i++) {
    if (!list[i] || list[i].isAddOn !== true) out.push(list[i])
  }
  return out
}

function epicGame(element, now) {
  if (!element || typeof element !== "object") return null
  var promotions = element.promotions
  if (!promotions || typeof promotions !== "object") return null

  var free = null
  var current = promotions.promotionalOffers
  if (Array.isArray(current)) {
    for (var i = 0; i < current.length && !free; i++) {
      free = liveFreeOffer(current[i], now)
    }
  }
  if (!free) return null

  var title = scrubTitle(element.title)
  if (!title) return null

  var slug = epicSlug(element)
  var id = scrubId(element.id) || scrubId(slug)
  if (!id) return null

  // Epic's own `url` field comes back empty, so the link is built from the
  // catalog mapping and re-checked against the Epic host like every other URL.
  // An absent slug leaves url empty so callers fall back to the store listing
  // instead of opening a broken /p/ page.
  var path = element.offerType === "BUNDLE" ? "bundles" : "p"
  var url = slug ? safeUrl("epic", "https://" + HOSTS.epic + "/" + path + "/" + slug) : ""
  return {
    store: "epic",
    id: id,
    title: title,
    url: url,
    endsAt: free,
    offerType: scrubId(element.offerType) || "",
    isAddOn: epicIsAddOn(element.offerType)
  }
}

function epicUpcomingGame(element, now) {
  if (!element || typeof element !== "object") return null
  var promotions = element.promotions
  if (!promotions || typeof promotions !== "object") return null

  var offer = null
  var upcoming = promotions.upcomingPromotionalOffers
  if (Array.isArray(upcoming)) {
    for (var i = 0; i < upcoming.length && !offer; i++) {
      offer = upcomingFreeOffer(upcoming[i], now)
    }
  }
  if (!offer) return null

  var title = scrubTitle(element.title)
  if (!title) return null

  var slug = epicSlug(element)
  var id = scrubId(element.id) || scrubId(slug)
  if (!id) return null

  var path = element.offerType === "BUNDLE" ? "bundles" : "p"
  var url = slug ? safeUrl("epic", "https://" + HOSTS.epic + "/" + path + "/" + slug) : ""
  return {
    store: "epic",
    id: id,
    title: title,
    url: url,
    startsAt: offer.startDate,
    endsAt: offer.endDate,
    upcoming: true,
    offerType: scrubId(element.offerType) || "",
    isAddOn: epicIsAddOn(element.offerType)
  }
}

function epicSlug(element) {
  var mappings = element.catalogNs && element.catalogNs.mappings
  if (Array.isArray(mappings) && mappings.length > 0) {
    var page = scrubId(mappings[0] && mappings[0].pageSlug)
    if (page) return page
  }
  var urlSlug = scrubId(element.urlSlug)
  if (urlSlug) return urlSlug
  // Epic frequently appends "/home" to productSlug (e.g. "celeste/home").
  var rawProduct = String(element.productSlug == null ? "" : element.productSlug).trim()
  if (rawProduct.endsWith("/home")) rawProduct = rawProduct.slice(0, -5)
  return scrubId(rawProduct)
}

// Returns the end timestamp of a zero-discount window that is still running,
// or "" when the window is absent, already finished, or a paid promotion.
function liveFreeOffer(group, now) {
  if (!group || typeof group !== "object") return ""
  var offers = group.promotionalOffers
  if (!Array.isArray(offers)) return ""
  for (var i = 0; i < offers.length; i++) {
    var offer = offers[i]
    if (!offer || typeof offer !== "object") continue
    var setting_ = offer.discountSetting
    if (!setting_ || setting_.discountPercentage !== 0) continue
    var end = parseTime(offer.endDate)
    if (!end) continue
    var start = parseTime(offer.startDate)
    if (start && start > now) continue
    if (end <= now) continue
    return offer.endDate
  }
  return ""
}

function upcomingFreeOffer(group, now) {
  if (!group || typeof group !== "object") return null
  var offers = group.promotionalOffers
  if (!Array.isArray(offers)) return null
  for (var i = 0; i < offers.length; i++) {
    var offer = offers[i]
    if (!offer || typeof offer !== "object") continue
    var setting_ = offer.discountSetting
    if (!setting_ || setting_.discountPercentage !== 0) continue
    var start = parseTime(offer.startDate)
    if (!start || start <= now) continue
    return {
      startDate: String(offer.startDate),
      endDate: parseTime(offer.endDate) ? String(offer.endDate) : ""
    }
  }
  return null
}

function parseTime(value) {
  var text = String(value == null ? "" : value).trim()
  if (!text || text.length > 40) return 0
  var ms = Date.parse(text)
  return isFinite(ms) ? ms : 0
}

// Epic's mobile programme is a separate weekly giveaway from PC, served by
// the platform discover feed rather than the web catalogue GraphQL. Both
// platforms are fetched and merged into the `epic` store, tagged with the
// platform they are claimed on so the panel can mark them with its glyph.
function parseEpicMobile(text, platform) {
  if (PLATFORMS.indexOf(platform) < 0) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  var payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)
      || !Array.isArray(payload.data)) {
    return { ok: false, games: [], error: "invalid-response" }
  }

  var now = Date.now()
  var games = []
  var seen = {}
  for (var m = 0; m < payload.data.length && games.length < MAX_GAMES; m++) {
    var module = payload.data[m]
    var offers = module && Array.isArray(module.offers) ? module.offers : []
    for (var i = 0; i < offers.length && games.length < MAX_GAMES; i++) {
      var game = epicMobileGame(offers[i], platform, now)
      if (!game || seen[game.id]) continue
      seen[game.id] = true
      games.push(game)
    }
  }
  return { ok: true, games: games }
}

function epicMobileGame(offer, platform, now) {
  if (!offer || typeof offer !== "object") return null
  var content = offer.content
  if (!content || typeof content !== "object") return null
  if (!Array.isArray(content.categories) || content.categories.indexOf("games") < 0) return null

  var free = liveFreeMobileOffer(content, now)
  if (!free) return null

  var title = scrubTitle(content.title)
  if (!title) return null

  var slug = content.mapping && scrubId(content.mapping.slug)
  if (!slug) return null
  var id = scrubId(content.catalogItemId)
    || scrubId(offer.sandboxId)
    || scrubId(offer.offerId)
    || slug
  if (!id) return null

  return {
    store: "epic",
    platform: platform,
    id: id,
    title: title,
    url: safeUrl("epic", "https://" + HOSTS.epic + "/p/" + slug),
    endsAt: free
  }
}

// A mobile offer counts only on a live 100%-off claim window. The free-to-play
// Claim offers have no discount block at all, which is what keeps them out;
// a stale discountEndDate past now keeps expired giveaways out the same way
// the PC parser keeps them out.
function liveFreeMobileOffer(content, now) {
  if (!Array.isArray(content.purchase)) return ""
  for (var i = 0; i < content.purchase.length; i++) {
    var purchase = content.purchase[i]
    if (!purchase || typeof purchase !== "object") continue
    if (purchase.purchaseType !== "Claim") continue
    var price = purchase.price
    if (!price || price.decimalPrice !== 0) continue
    var discount = purchase.discount
    if (!discount || discount.discountAmountDisplay !== "-100%") continue
    var end = parseTime(discount.discountEndDate)
    if (!end) continue
    if (end <= now) continue
    return discount.discountEndDate
  }
  return ""
}

// Merge PC and mobile Epic results into one list for the shared `epic`
// baseline. Ids differ per platform (separate catalog items), so the same
// game on Android and iOS intentionally yields two rows; only an exact id
// repeat is deduped, which is the same game offered twice.
function mergeEpicGames(lists) {
  var games = []
  var seen = {}
  var source = Array.isArray(lists) ? lists : [lists]
  for (var i = 0; i < source.length; i++) {
    var list = Array.isArray(source[i]) ? source[i] : []
    for (var j = 0; j < list.length && games.length < MAX_GAMES; j++) {
      var game = list[j]
      var id = game && game.store === "epic" ? scrubId(game.id) : ""
      if (!id || seen[id]) continue
      seen[id] = true
      games.push(game)
    }
  }
  return games
}

// Decide the Epic bucket outcome once every expected part has answered. The
// widget fetches the PC catalog and each mobile platform as a separate process,
// so this runs only after all of them have reported. Returns null while a part
// is still outstanding, otherwise { games, upcoming, mode, errorLabel } where
// mode is:
//   "ok"      — every wanted part answered.
//   "partial" — some part failed but another answered; games carries what we
//               have and errorLabel names the missing part (PC vs Mobile).
//   "fail"    — every wanted part failed; the store is unreachable.
function epicAssemblyResult(parts) {
  if (!parts || typeof parts !== "object") return null
  var done = 0
  for (var i = 0; i < PLATFORMS.length; i++) {
    if (parts[PLATFORMS[i]] !== null) done++
  }
  if (parts.pc !== null) done++
  if (done < parts.expected) return null

  var games = mergeEpicGames([parts.pc || [], parts.android || [], parts.ios || []])
  var upcoming = Array.isArray(parts.upcoming) ? parts.upcoming : []
  if (parts.failed > 0 && parts.failed < parts.expected) {
    var failedParts = parts.failedParts || {}
    var pcFailed = failedParts.pc === true
    var mobileFailed = failedParts.android === true || failedParts.ios === true
    var errorLabel = pcFailed && !mobileFailed
      ? "Could not reach Epic PC"
      : (pcFailed && mobileFailed ? "Could not reach some Epic feeds" : "Could not reach Epic Mobile")
    return { games: games, upcoming: upcoming, mode: "partial", errorLabel: errorLabel }
  }
  if (games.length === 0 && parts.failed >= parts.expected && parts.expected > 0) {
    return { games: games, upcoming: [], mode: "fail", errorLabel: "Could not reach Epic" }
  }
  return { games: games, upcoming: upcoming, mode: "ok", errorLabel: "" }
}

// GOG's storefront homepage lists active giveaways as GIVEAWAY_SECTION entries
// in sections.gog.com/v1/pages/2f. With no giveaway running, the page still
// answers 200 with a sections array containing no GIVEAWAY_SECTION. We do not
// filter on isPersonalized or visibilityControl so a section that still yields
// a real signed-out product is never missed; patrons-only perks are skipped.
function parseGogPage(text) {
  var payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    return { ok: false, sectionIds: [], error: "invalid-response" }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)
      || !Array.isArray(payload.sections)) {
    return { ok: false, sectionIds: [], error: "invalid-response" }
  }

  var sectionIds = []
  var seen = {}
  for (var i = 0; i < payload.sections.length && sectionIds.length < GOG_MAX_SECTIONS; i++) {
    var section = payload.sections[i]
    if (!section || typeof section !== "object") continue
    if (section.sectionType !== "GIVEAWAY_SECTION") continue
    if (section.isForPatronsOnly === true) continue
    var id = String(section.sectionId == null ? "" : section.sectionId).trim()
    if (!GOG_SECTION_ID_RE.test(id)) {
      return { ok: false, sectionIds: [], error: "invalid-response" }
    }
    if (seen[id]) continue
    seen[id] = true
    sectionIds.push(id)
  }
  return { ok: true, sectionIds: sectionIds }
}

// Parse one GOG GIVEAWAY_SECTION detail response:
// { properties: { endDate, startDate?, product: { id, title, slug, ... } } }.
// Drops expired or not-yet-started windows at parse time. A section whose
// signed-out response omits `product` returns ok with no games rather than
// failing the store.
function parseGog(text, nowMs) {
  var payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  var props = payload.properties
  if (!props || typeof props !== "object" || Array.isArray(props)) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  if (props.product == null) {
    return { ok: true, games: [] }
  }
  if (typeof props.product !== "object" || Array.isArray(props.product)) {
    return { ok: false, games: [], error: "invalid-response" }
  }

  var raw = scrubId(props.product.id)
  // A product whose id will not survive scrubId is not a giveaway we can
  // identify or track, so it is malformed rather than merely empty.
  if (!raw) return { ok: false, games: [], error: "invalid-response" }
  var now = nowMs == null ? Date.now() : Number(nowMs)
  var game = gogGame(props, raw, now)
  return { ok: true, games: game ? [game] : [] }
}

function gogGame(props, id, now) {
  var title = scrubTitle(props.product.title)
  if (!title) return null

  var startMs = parseTime(props.startDate)
  var endMs = parseTime(props.endDate)
  if (endMs > 0 && endMs <= now) return null
  if (startMs > 0 && startMs > now) return null
  if (startMs > 0 && endMs > 0 && endMs <= startMs) return null

  // GOG banner giveaways are claimed from the homepage banner (#giveaway),
  // while the game's /game/<slug> page can still show a paid discount price.
  // Leaving url empty routes every open/copy/IPC caller to SEARCH_URLS.gog
  // (https://www.gog.com/#giveaway) without weakening safeUrl's fragment strip.
  return {
    store: "gog",
    id: id,
    title: title,
    url: "",
    endsAt: endMs > 0 ? String(props.endDate) : ""
  }
}

function mergeGogGames(lists) {
  var games = []
  var seen = {}
  var source = Array.isArray(lists) ? lists : [lists]
  for (var i = 0; i < source.length; i++) {
    var list = Array.isArray(source[i]) ? source[i] : []
    for (var j = 0; j < list.length && games.length < MAX_GAMES; j++) {
      var game = list[j]
      var id = game && game.store === "gog" ? scrubId(game.id) : ""
      if (!id || seen[id]) continue
      seen[id] = true
      games.push(game)
    }
  }
  return games
}

// Decide the GOG bucket outcome once every queued GIVEAWAY_SECTION detail
// fetch has finished. Mirrors epicAssemblyResult so partial failures keep
// what answered without moving the baseline.
function gogAssemblyResult(state) {
  if (!state || typeof state !== "object") return null
  var games = mergeGogGames([state.games || []])
  var httpFailed = Number(state.httpFailed) || 0
  var parseFailed = Number(state.parseFailed) || 0
  var failed = httpFailed + parseFailed
  var errorLabel = httpFailed > 0
    ? "Could not reach GOG"
    : "Store returned an unexpected response"
  if (failed > 0 && games.length > 0) {
    return { games: games, mode: "partial", errorLabel: errorLabel }
  }
  if (failed > 0 && games.length === 0) {
    return { games: [], mode: "fail", errorLabel: errorLabel }
  }
  return { games: games, mode: "ok", errorLabel: "" }
}

// Amazon Luna has no endpoint a script may read: the claims grid exists only
// after the page's own scripts run, and the GraphQL behind it rejects clients
// without a browser's TLS fingerprint. The widget therefore renders the
// signed-out claims page in headless Chromium and this parser reads the
// produced DOM. The pre-script shell contains neither marker below, so a page
// without the grid is a bot block, a sign-in wall or a redesign and must
// surface as an error rather than as an empty store. A grid that yields no
// cards is treated the same way: the container only exists once the app has
// rendered, and Luna always has a current lineup, so an empty parse is a markup
// change rather than a healthy empty store.
function parseAmazon(text) {
  var html = String(text == null ? "" : text)
  if (!html || html.length > MAX_BYTES) {
    return { ok: false, games: [], error: "invalid-response" }
  }
  var gridAt = html.indexOf('data-a-target="offer-list-FGWP_FULL"')
  if (gridAt < 0) return { ok: false, games: [], error: "invalid-response" }

  // Every card is wrapped in a learn-more anchor carrying the claim path, so
  // cards are found by that marker rather than by the call-to-action text,
  // which varies ("Claim game", "Get game"). Scoping to the grid skips the
  // featured carousel above it, whose cards repeat the same games.
  var marker = 'data-a-target="learn-more-card"'
  var games = []
  var seen = {}
  var index = gridAt
  while (games.length < MAX_GAMES) {
    var at = html.indexOf(marker, index)
    if (at < 0) break
    var start = html.lastIndexOf("<a", at)
    if (start < 0) start = at
    var next = html.indexOf(marker, at + marker.length)
    var card = html.slice(start, next < 0 ? html.length : next)
    index = next < 0 ? html.length : next
    var game = amazonCard(card)
    if (!game || seen[game.id]) continue
    seen[game.id] = true
    games.push(game)
  }
  if (games.length === 0) return { ok: false, games: [], error: "invalid-response" }
  return { ok: true, games: games }
}

// One card's wrapper anchor carries the title and a path shaped
// /claims/<slug>/dp/<item id>. Both segments are parsed and the link is
// rebuilt from them, so the network's host and query string are never used.
function amazonCard(card) {
  var path = String(matchAttr(card, "href") || "").split("#")[0].split("?")[0]
  var parts = path.split("/")
  if (parts.length !== 5 || parts[0] !== "" || parts[1] !== "claims" || parts[3] !== "dp") {
    return null
  }
  var slug = scrubId(parts[2])
  var id = scrubId(parts[4])
  if (!slug || !id) return null

  var heading = String(card).match(/<h3[^>]*\btitle="([^"]{1,512})"/i)
  var title = heading ? scrubTitle(heading[1]) : ""
  // The heading is the visible title; the wrapper's aria-label repeats it, so
  // it is only a fallback for a variant that omits the heading.
  if (!title) title = scrubTitle(matchAttr(card, "aria-label"))
  if (!title) return null

  return {
    store: "amazon",
    id: id,
    title: title,
    redeem: amazonRedeemFromSlug(slug),
    url: safeUrl("amazon", "https://" + HOSTS.amazon + "/claims/" + slug + "/dp/" + id)
  }
}

// ---------------------------------------------------------------------------
// Seen state
// ---------------------------------------------------------------------------

function emptySeen() {
  var stores = {}
  for (var i = 0; i < STORES.length; i++) {
    stores[STORES[i]] = { ids: [], acknowledged: [], reminded: [], primed: false }
  }
  return { primed: false, stores: stores }
}

// The ids of games the user has actually looked at in the panel, per store.
// Distinct from `ids`, which is the notification baseline: a game can have been
// announced already and still not been seen, and it is that which lights the
// bar dot.
function acknowledgedOf(state, store) {
  var bucket = state && state.stores ? state.stores[store] : null
  var list = bucket && Array.isArray(bucket.acknowledged) ? bucket.acknowledged : []
  var out = []
  for (var i = 0; i < list.length && out.length < MAX_SEEN_IDS; i++) {
    var id = scrubId(list[i])
    if (id) out.push(id)
  }
  return out
}

// The ids of games for which an ending-soon reminder notification has already
// been sent, per store, so each giveaway fires at most one reminder.
function remindedOf(state, store) {
  var bucket = state && state.stores ? state.stores[store] : null
  var list = bucket && Array.isArray(bucket.reminded) ? bucket.reminded : []
  var out = []
  for (var i = 0; i < list.length && out.length < MAX_SEEN_IDS; i++) {
    var id = scrubId(list[i])
    if (id) out.push(id)
  }
  return out
}

// Mark one game as looked at, so its per-row marker clears and the bar dot can
// go out once nothing is left unseen. Called per game when it is launched, when
// its marker is clicked, or with the s key; siblings and the notification
// baseline are untouched. At the cap the oldest id is dropped rather than
// refusing the new one, or a game could never be acknowledged once the list
// filled.
function acknowledgeGame(state, store, id) {
  var next = { primed: true, stores: copyStores(state && state.stores) }
  if (STORES.indexOf(store) < 0) return next
  var clean = scrubId(id)
  if (!clean) return next
  var acknowledged = acknowledgedOf(state, store)
  if (acknowledged.indexOf(clean) >= 0) return next
  acknowledged.push(clean)
  while (acknowledged.length > MAX_SEEN_IDS) acknowledged.shift()
  var previous = next.stores[store] || { ids: [], acknowledged: [], reminded: [], primed: false }
  next.stores[store] = {
    ids: previous.ids.slice(0, MAX_SEEN_IDS),
    acknowledged: acknowledged,
    reminded: previous.reminded.slice(0, MAX_SEEN_IDS),
    primed: previous.primed === true
  }
  return next
}

// Mark every currently listed game across all stores in `perStore` as looked
// at, preserving FIFO eviction order on each store's acknowledged list.
function acknowledgeAll(state, perStore) {
  var next = { primed: true, stores: copyStores(state && state.stores) }
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var current = perStore && perStore[store]
    var games = current && Array.isArray(current.games) ? current.games : []
    if (games.length === 0) continue
    var acknowledged = acknowledgedOf(next, store)
    var seen = {}
    for (var a = 0; a < acknowledged.length; a++) seen[acknowledged[a]] = true
    var changed = false
    for (var j = 0; j < games.length; j++) {
      var id = games[j] ? scrubId(games[j].id) : ""
      if (!id || seen[id]) continue
      seen[id] = true
      acknowledged.push(id)
      changed = true
    }
    if (!changed) continue
    while (acknowledged.length > MAX_SEEN_IDS) acknowledged.shift()
    var previous = next.stores[store] || { ids: [], acknowledged: [], reminded: [], primed: false }
    next.stores[store] = {
      ids: previous.ids.slice(0, MAX_SEEN_IDS),
      acknowledged: acknowledged,
      reminded: previous.reminded.slice(0, MAX_SEEN_IDS),
      primed: previous.primed === true
    }
  }
  return next
}

// The inverse: drop one game from the acknowledged set so its marker and the
// bar dot come back. Used by the s toggle. Forgetting a game that was not
// acknowledged is a no-op.
function forgetGame(state, store, id) {
  var next = { primed: true, stores: copyStores(state && state.stores) }
  if (STORES.indexOf(store) < 0) return next
  var clean = scrubId(id)
  if (!clean) return next
  var acknowledged = acknowledgedOf(state, store)
  var at = acknowledged.indexOf(clean)
  if (at < 0) return next
  acknowledged.splice(at, 1)
  var previous = next.stores[store] || { ids: [], acknowledged: [], reminded: [], primed: false }
  next.stores[store] = {
    ids: previous.ids.slice(0, MAX_SEEN_IDS),
    acknowledged: acknowledged,
    reminded: previous.reminded.slice(0, MAX_SEEN_IDS),
    primed: previous.primed === true
  }
  return next
}

// Games on offer right now that the user has not yet looked at. This is what
// the bar dot reports; it is deliberately independent of notifications, so a
// muted store still shows a dot for something you have not seen.
function unseenIds(state, perStore) {
  var out = []
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var current = perStore && perStore[store]
    var games = current && Array.isArray(current.games) ? current.games : []
    if (games.length === 0) continue
    var seen = {}
    var already = acknowledgedOf(state, store)
    for (var a = 0; a < already.length; a++) seen[already[a]] = true
    for (var j = 0; j < games.length; j++) {
      var id = games[j] ? scrubId(games[j].id) : ""
      if (id && !seen[id]) out.push(id)
    }
  }
  return out
}

function hasUnseen(state, perStore) {
  return unseenIds(state, perStore).length > 0
}

// Splits one store's games into the ones the user has not acknowledged and a
// count of the ones they have. Store order is preserved, so with the seen games
// hidden the remaining rows keep the order they arrived in.
function splitSeenGames(games, acknowledgedIds) {
  var acknowledged = {}
  var list = Array.isArray(acknowledgedIds) ? acknowledgedIds : []
  for (var i = 0; i < list.length; i++) {
    var acked = scrubId(list[i])
    if (acked) acknowledged[acked] = true
  }

  var shown = []
  var hidden = 0
  var source = Array.isArray(games) ? games : []
  for (var j = 0; j < source.length; j++) {
    var game = source[j]
    var id = game ? scrubId(game.id) : ""
    if (id && acknowledged[id]) {
      hidden++
      continue
    }
    if (game) shown.push(game)
  }
  return { shown: shown, hidden: hidden }
}

// The summary row's copy when seen games are hidden from the panel. An
// expiring giveaway the user has seen but not claimed is still called out
// in the count, so hiding seen cannot quietly drop an urgent row.
function hiddenSeenLabel(count, endingSoonCount) {
  var n = Math.max(0, Math.round(Number(count) || 0))
  var base = n === 1 ? "1 seen game hidden" : n + " seen games hidden"
  var soon = Math.max(0, Math.round(Number(endingSoonCount) || 0))
  if (soon > 0) base += " \u00B7 " + soon + " ending soon"
  return base
}

function parseSeen(raw) {
  var text = String(raw == null ? "" : raw).trim()
  if (!text || text.length > MAX_SEEN_BYTES) return emptySeen()
  var data
  try {
    data = JSON.parse(text)
  } catch (e) {
    return emptySeen()
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return emptySeen()

  var stores = {}
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var bucket = data.stores && data.stores[store]
    var ids = []
    var seen = {}
    var list = bucket && typeof bucket === "object" && Array.isArray(bucket.ids)
      ? bucket.ids : []
    for (var j = 0; j < list.length && ids.length < MAX_SEEN_IDS; j++) {
      var id = scrubId(list[j])
      if (!id || seen[id]) continue
      seen[id] = true
      ids.push(id)
    }
    var acknowledged = []
    var ackedSeen = {}
    var ackedList = bucket && Array.isArray(bucket.acknowledged)
      ? bucket.acknowledged : []
    for (var a = 0; a < ackedList.length && acknowledged.length < MAX_SEEN_IDS; a++) {
      var acked = scrubId(ackedList[a])
      if (!acked || ackedSeen[acked]) continue
      ackedSeen[acked] = true
      acknowledged.push(acked)
    }
    var reminded = []
    var remindedSeen = {}
    var remindedList = bucket && Array.isArray(bucket.reminded)
      ? bucket.reminded : []
    for (var r = 0; r < remindedList.length && reminded.length < MAX_SEEN_IDS; r++) {
      var rem = scrubId(remindedList[r])
      if (!rem || remindedSeen[rem]) continue
      remindedSeen[rem] = true
      reminded.push(rem)
    }
    // A store with recorded ids has necessarily been fetched before, so its
    // primed flag is derived rather than trusted from the file.
    stores[store] = {
      ids: ids,
      acknowledged: acknowledged,
      reminded: reminded,
      primed: !!(bucket && bucket.primed === true) || ids.length > 0
    }
  }
  return { primed: data.primed === true, stores: stores }
}

function serializeSeen(state) {
  var stores = {}
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var bucket = state && state.stores ? state.stores[store] : null
    var ids = []
    var source = bucket && typeof bucket === "object" && Array.isArray(bucket.ids)
      ? bucket.ids : []
    for (var j = 0; j < source.length && ids.length < MAX_SEEN_IDS; j++) {
      var id = scrubId(source[j])
      if (id) ids.push(id)
    }
    ids.sort()
    // acknowledged and reminded are FIFO queues evicted from the front at
    // MAX_SEEN_IDS, so their insertion order must be preserved verbatim.
    var acknowledged = []
    var ackedSource = bucket && typeof bucket === "object"
      && Array.isArray(bucket.acknowledged) ? bucket.acknowledged : []
    for (var a = 0; a < ackedSource.length && acknowledged.length < MAX_SEEN_IDS; a++) {
      var acked = scrubId(ackedSource[a])
      if (acked) acknowledged.push(acked)
    }
    var reminded = []
    var remindedSource = bucket && typeof bucket === "object"
      && Array.isArray(bucket.reminded) ? bucket.reminded : []
    for (var r = 0; r < remindedSource.length && reminded.length < MAX_SEEN_IDS; r++) {
      var rem = scrubId(remindedSource[r])
      if (rem) reminded.push(rem)
    }
    stores[store] = {
      ids: ids,
      acknowledged: acknowledged,
      reminded: reminded,
      primed: !!(bucket && bucket.primed === true)
    }
  }
  return JSON.stringify({ primed: !!(state && state.primed), stores: stores })
}

// diffStore compares one store's current games against its recorded baseline
// and returns the next state plus the games worth alerting on.
//
// Three silencing rules, all per store so toggling one never disturbs another:
//   * a store with no baseline records its first snapshot without alerting;
//   * a store that is switched off keeps its baseline and drops its priming, so
//     switching it back on re-records silently instead of announcing everything
//     it missed;
//   * a store or Epic mobile platform that is switched back on has its priming
//     dropped by unprimeStore() before the fetch, for the same reason;
//   * a muted store updates its baseline, so unmuting later does not replay a
//     backlog of games that were already there.
function diffStore(state, store, games, storeEnabled, notifyEnabled) {
  var current = state && typeof state === "object" && state.stores
    ? state : emptySeen()
  var previous = current.stores[store] || { ids: [], acknowledged: [], reminded: [], primed: false }

  var known = {}
  for (var k = 0; k < previous.ids.length; k++) known[previous.ids[k]] = true

  var ids = []
  var list = Array.isArray(games) ? games : []
  for (var i = 0; i < list.length && ids.length < MAX_SEEN_IDS; i++) {
    var id = list[i] ? scrubId(list[i].id) : ""
    if (id) ids.push(id)
  }

  var alerts = []
  if (previous.primed === true && storeEnabled && notifyEnabled) {
    for (var j = 0; j < list.length; j++) {
      var game = list[j]
      if (game && game.id && !known[game.id]) {
        // The store is stamped here rather than trusted from the caller, so a
        // game can never claim to belong to a different store than the one
        // being notified about.
        alerts.push({
          store: store,
          id: game.id,
          title: scrubTitle(game.title),
          platform: PLATFORMS.indexOf(game.platform) >= 0 ? game.platform : "",
          url: safeUrl(store, game.url)
        })
      }
    }
  }

  var next = { primed: true, stores: copyStores(current.stores) }
  var prevReminded = Array.isArray(previous.reminded)
    ? previous.reminded.slice(0, MAX_SEEN_IDS) : []
  if (storeEnabled) {
    // The notification baseline moves; the record of what has been looked at
    // does not. Replacing the bucket wholesale would clear the latter.
    next.stores[store] = {
      ids: ids,
      acknowledged: previous.acknowledged.slice(0, MAX_SEEN_IDS),
      reminded: prevReminded,
      primed: true
    }
  } else {
    // Disabled: the baseline is preserved verbatim, and priming is dropped so
    // the next enabled fetch records without alerting.
    next.stores[store] = {
      ids: previous.ids.slice(0, MAX_SEEN_IDS),
      acknowledged: previous.acknowledged.slice(0, MAX_SEEN_IDS),
      reminded: prevReminded,
      primed: false
    }
  }

  return { state: next, alerts: alerts }
}

// Compute one-shot ending-soon reminders for unseen giveaways whose end window
// is still in the future and within ENDING_SOON_MS. Respects per-store enabled
// and notify toggles, and records reminded ids so each game reminds at most
// once.
function endingSoonReminders(state, perStore, storesOn, notifyOn, remindEnabled, nowMs) {
  var current = state && typeof state === "object" && state.stores
    ? state : emptySeen()
  if (!remindEnabled) return { state: current, alertsByStore: {}, changed: false }
  var now = Number(nowMs)
  if (!isFinite(now)) return { state: current, alertsByStore: {}, changed: false }

  var next = { primed: !!(current && current.primed), stores: copyStores(current.stores) }
  var alertsByStore = {}
  var changed = false

  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    if (!storesOn || !storesOn[store]) continue
    if (!notifyOn || !notifyOn[store]) continue
    var bucket = perStore && perStore[store]
    var games = bucket && Array.isArray(bucket.games) ? bucket.games : []
    if (games.length === 0) continue

    var acked = {}
    var ackList = acknowledgedOf(next, store)
    for (var a = 0; a < ackList.length; a++) acked[ackList[a]] = true

    var reminded = remindedOf(next, store)
    var remindedSet = {}
    for (var r = 0; r < reminded.length; r++) remindedSet[reminded[r]] = true

    var alerts = []
    for (var j = 0; j < games.length; j++) {
      var game = games[j]
      var id = game ? scrubId(game.id) : ""
      if (!id || acked[id] || remindedSet[id]) continue
      var end = parseTime(game.endsAt)
      if (!end || end <= now || end - now > ENDING_SOON_MS) continue
      remindedSet[id] = true
      reminded.push(id)
      alerts.push({
        store: store,
        id: id,
        title: scrubTitle(game.title),
        platform: PLATFORMS.indexOf(game.platform) >= 0 ? game.platform : "",
        url: safeUrl(store, game.url),
        endsAt: String(game.endsAt || "")
      })
    }

    if (alerts.length > 0) {
      while (reminded.length > MAX_SEEN_IDS) reminded.shift()
      next.stores[store].reminded = reminded
      alertsByStore[store] = alerts
      changed = true
    }
  }

  return { state: next, alertsByStore: alertsByStore, changed: changed }
}

// Turning a store, or one of Epic's mobile platforms, back on must not replay
// everything that appeared while it was off. Dropping only the priming flag
// keeps the recorded ids and the games the user has marked seen, and makes the
// next successful fetch record the current list silently. The widget calls this
// when a watch goes on; diffStore's disabled branch does the same for a fetch
// that lands while a store is already off.
function unprimeStore(state, store) {
  var current = state && typeof state === "object" && state.stores
    ? state : emptySeen()
  var next = {
    primed: !!(state && state.primed),
    stores: copyStores(current.stores)
  }
  var bucket = next.stores[store]
  if (bucket) bucket.primed = false
  return next
}

function copyStores(stores) {
  var out = {}
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var bucket = stores && stores[store]
    out[store] = {
      ids: bucket && Array.isArray(bucket.ids) ? bucket.ids.slice(0, MAX_SEEN_IDS) : [],
      // Carried through every rebuild. Leaving it out here silently cleared the
      // record of what the user had looked at on the next refresh, which lit the
      // bar dot for games they had already seen.
      acknowledged: bucket && Array.isArray(bucket.acknowledged)
        ? bucket.acknowledged.slice(0, MAX_SEEN_IDS) : [],
      reminded: bucket && Array.isArray(bucket.reminded)
        ? bucket.reminded.slice(0, MAX_SEEN_IDS) : [],
      primed: !!(bucket && bucket.primed === true)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Notification copy
// ---------------------------------------------------------------------------

// The headline sits in omarchy-notification-send's option position, which is
// parsed before the positional is captured, so a title that is exactly a known
// flag would be eaten as one. Leading dashes never survive into that slot.
function notificationArgs(store, alerts) {
  if (!alerts || alerts.length === 0) return null
  var label = STORE_LABELS[store] || "a store"

  // A single game and a bundled batch use the same card shape: the title names
  // the store, and the subtitle carries the game name. For a mobile game that
  // subtitle includes its platform glyph, so the glyph never collides with the
  // headline's words. The title stays store-derived, so a hostile game title
  // never occupies the option position.
  var headline
  var body
  if (alerts.length === 1) {
    headline = "Loot Drop from " + label
    body = gameDisplayTitle(alerts[0])
  } else {
    var list = alerts.slice(0, 4)
    var names = []
    for (var i = 0; i < list.length; i++) {
      names.push(gameDisplayTitle(list[i]))
    }
    var extra = alerts.length - names.length
    body = names.join(", ")
    if (extra > 0) body += " and " + extra + " more"
    headline = "Loot Drop from " + label
  }

  var argv = [
    "omarchy-notification-send",
    "--app-name", "Loot Drops",
    "-g", BAR_ICON,
    "-u", "normal",
    "-t", "12000",
    String(headline).replace(/^-+/, "").trim() || ("Loot Drop from " + label),
    body,
    // The first action is also the card click, so "View All" stays first and
    // clicking a card still opens the panel. Short enough for the action
    // row; "Launch Loot Drops" ellipsed there. -q keeps a restarting shell
    // from writing to stderr.
    "--action", "View All", "omarchy-shell", "-q", IPC_TARGET, "open"
  ]

  // A single game also gets its own store page and a seen toggle. Both go
  // through the widget over IPC carrying only the store and a scrubbed id: the
  // widget re-derives the allowlisted URL and validates the id, so no untrusted
  // URL or command rides in the notification. A bundled summary (more than one
  // game) keeps only the open-panel action, since there is no single page to
  // open.
  if (alerts.length === 1) {
    var id = scrubId(alerts[0].id)
    if (id) {
      argv = argv.concat([
        "--action", "Open Game Store", "omarchy-shell", "-q", IPC_TARGET,
        "openGame", store, id,
        "--action", "Mark as seen", "omarchy-shell", "-q", IPC_TARGET,
        "markSeen", store, id
      ])
    }
  }

  return argv
}

function endingSoonNotificationArgs(store, alerts, nowMs) {
  if (!alerts || alerts.length === 0) return null
  var label = STORE_LABELS[store] || "a store"
  var headline = "Ending Soon on " + label
  var body
  if (alerts.length === 1) {
    body = gameDisplayTitle(alerts[0])
    if (alerts[0].endsAt && isFinite(Number(nowMs))) {
      body += " \u00B7 " + endsInLabel(alerts[0].endsAt, nowMs)
    }
  } else {
    var list = alerts.slice(0, 4)
    var names = []
    for (var i = 0; i < list.length; i++) {
      names.push(gameDisplayTitle(list[i]))
    }
    var extra = alerts.length - names.length
    body = names.join(", ")
    if (extra > 0) body += " and " + extra + " more"
  }

  var argv = [
    "omarchy-notification-send",
    "--app-name", "Loot Drops",
    "-g", BAR_ICON,
    "-u", "normal",
    "-t", "12000",
    String(headline).replace(/^-+/, "").trim() || ("Ending Soon on " + label),
    body,
    "--action", "View All", "omarchy-shell", "-q", IPC_TARGET, "open"
  ]

  if (alerts.length === 1) {
    var id = scrubId(alerts[0].id)
    if (id) {
      argv = argv.concat([
        "--action", "Open Game Store", "omarchy-shell", "-q", IPC_TARGET,
        "openGame", store, id,
        "--action", "Mark as seen", "omarchy-shell", "-q", IPC_TARGET,
        "markSeen", store, id
      ])
    }
  }

  return argv
}

// ---------------------------------------------------------------------------
// Status copy
// ---------------------------------------------------------------------------

function totalGames(perStore) {
  var total = 0
  for (var i = 0; i < STORES.length; i++) {
    var bucket = perStore && perStore[STORES[i]]
    if (bucket && Array.isArray(bucket.games)) total += bucket.games.length
  }
  return total
}

function activeStores(on) {
  var out = []
  for (var i = 0; i < STORES.length; i++) {
    if (on && on[STORES[i]]) out.push(STORES[i])
  }
  return out
}

function statusTitle(perStore, on, busy) {
  if (activeStores(on).length === 0) return "No stores watched"
  var total = totalGames(perStore)
  if (total === 0) return busy ? "Checking the stores" : "Nothing free right now"
  if (total === 1) return "1 game free to keep"
  return total + " games free to keep"
}

// "Steam, Epic, GOG" — the watched stores, named so the panel says where
// the list came from. Short forms, because this is the subtitle.
function storeList(on) {
  var names = []
  for (var i = 0; i < STORES.length; i++) {
    if (on && on[STORES[i]]) names.push(STORE_SHORT[STORES[i]] || STORES[i])
  }
  if (names.length === 0) return ""
  return names.join(", ")
}

// Stores that are actually contributing rows, so the subtitle never names
// a store the list is not showing.
function contributing(on, perStore) {
  var out = {}
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    var bucket = perStore && perStore[store]
    out[store] = !!(on && on[store] && bucket
      && Array.isArray(bucket.games) && bucket.games.length > 0)
  }
  return out
}

// The panel's headline. The plugin's name is the title and the count moves to
// the subtitle, which names the stores contributing rows.
function heroTitle() {
  return "LOOT DROPS"
}

function heroDetail(perStore, on) {
  // Only stores actually contributing rows are named, so an enabled store
  // with nothing free is not listed next to the count. When none contribute,
  // distinguish "nothing watched" from "watched but empty".
  var watched = storeList(contributing(on, perStore))
  if (watched === "") {
    return activeStores(on).length === 0
      ? "Turn on a store in Settings to start watching"
      : "Nothing free right now"
  }
  var total = totalGames(perStore)
  var noun = total === 1 ? "free game" : "free games"
  return total + " " + noun + " \u00B7 " + watched
}

// Per-store tallies for the bar tooltip, e.g. "Steam 3 · Epic 5".
function tooltipDetail(perStore, on) {
  var parts = []
  for (var i = 0; i < STORES.length; i++) {
    var store = STORES[i]
    if (!on || !on[store]) continue
    var bucket = perStore && perStore[store]
    var n = bucket && Array.isArray(bucket.games) ? bucket.games.length : 0
    parts.push((STORE_SHORT[store] || store) + " " + n)
  }
  return parts.join(" \u00B7 ")
}

// "Ends in 6h" / "Ended", for the ending-soon marker's tooltip.
function endsInLabel(endsAt, nowMs) {
  var end = parseTime(endsAt)
  if (!end) return "Ending soon"
  var left = end - Number(nowMs)
  if (left <= 0) return "Ended"
  return "Ends in " + ageLabel(left)
}

// Compact inline countdown for a game row's right margin: "6h", "3d", "Ended",
// or "" when the store does not publish an end date.
function shortTimeLeft(endsAt, nowMs) {
  var end = parseTime(endsAt)
  if (!end) return ""
  var left = end - Number(nowMs)
  if (left <= 0) return "Ended"
  return ageLabel(left)
}

// "Free in 3d" / "Starting soon", for upcoming Epic giveaways.
function startsInLabel(startsAt, nowMs) {
  var start = parseTime(startsAt)
  if (!start) return "Upcoming"
  var left = start - Number(nowMs)
  if (left <= 0) return "Starting soon"
  return "Free in " + ageLabel(left)
}

function shortStartsIn(startsAt, nowMs) {
  var start = parseTime(startsAt)
  if (!start) return "Soon"
  var left = start - Number(nowMs)
  if (left <= 0) return "Soon"
  return "in " + ageLabel(left)
}


// The only thing a store row still says: that its fetch failed. The empty and
// "N free games" states are gone, because the panel's subtitle already counts
// the games and an empty store needs no explanation.
function storeErrorLabel(store, errors) {
  var error = errors && errors[store]
  return error && error.message ? error.message : ""
}


function freshnessLabel(lastSuccessAt, nowMs, busy, staleAfter) {
  if (!lastSuccessAt) return busy ? "Checking the stores" : "Not checked yet"
  var age = Math.max(0, Number(nowMs) - lastSuccessAt)
  if (!isFinite(age)) age = 0
  if (age >= staleAfter) return "Stale · " + ageLabel(age)
  if (age < 15000) return "Updated just now"
  return "Updated " + ageLabel(age) + " ago"
}

// The furthest-back date worth showing. Anything older reads better as days,
// and an unbounded year count would be noise in a tooltip.
var MAX_AGE_DAYS = 365

function ageLabel(ms) {
  var value = Number(ms)
  // A non-numeric or negative age is treated as "just happened" rather than
  // rendered as NaN, which is how this read before.
  if (!isFinite(value) || value <= 0) return "0s"
  var seconds = Math.floor(value / 1000)
  if (seconds < 60) return seconds + "s"
  var minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + "m"
  var hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + "h"
  var days = Math.floor(hours / 24)
  if (days > MAX_AGE_DAYS) return MAX_AGE_DAYS + "d+"
  return days + "d"
}
