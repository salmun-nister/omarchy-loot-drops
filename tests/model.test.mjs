// Model.js is a QML pragma library, so it is loaded here as plain JavaScript
// by stripping the directive. Every test drives the real parser, the real URL
// allowlist and the real seen-state diff.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const here = new URL('./', import.meta.url);
const root = new URL('../', here);
const source = readFileSync(new URL('Model.js', root), 'utf8')
  .replace(/^\.pragma\s+library\s*$/m, '');
// "use strict" so an undeclared assignment (which once threw a ReferenceError
// from the GOG parser) fails here instead of at runtime in the shell.
const Model = new Function(`"use strict";\n${source}\nreturn {
  STORES, STORE_LABELS, HOSTS, SEARCH_URLS, RENDERER_CANDIDATES, MAX_TITLE, MAX_GAMES,
  MAX_SEEN_BYTES, MAX_SEEN_IDS,
  REDEEM_LABELS, redeemLabel, amazonRedeemFromSlug,
  staleAfterMs, STALE_MULTIPLIER, NOTIFY_BUNDLE_DEFAULT, NOTIFY_BUNDLE_MAX,
  scrubTitle, scrubId, safeUrl, searchUrl, steamClientUrl, httpResultAction,
  enabled, notifyFor, setting,
  normalizeCountry, countryInput, normalizeRefreshMinutes, normalizeMaxStoreNotifications, countrySetting, countryPatch, epicQuery, epicMobile, epicMobileUrl, platformGlyph, gameDisplayTitle, PLATFORM_GLYPHS, parseStore, parseSteam,
  parseEpic, filterEpicAddOns, parseEpicMobile, mergeEpicGames, epicAssemblyResult,
  GOG_SECTIONS_HOST, gogPageUrl, gogSectionUrl, parseGogPage, parseGog, mergeGogGames, gogAssemblyResult,
  parseAmazon, emptySeen, parseSeen, serializeSeen, diffStore, unprimeStore,
  notificationArgs, endingSoonNotificationArgs, totalGames, activeStores, statusTitle,
  storeErrorLabel, freshnessLabel, ageLabel, firstId, matchAttr,
  storeList, heroTitle, heroDetail, contributing, tooltipDetail, endsInLabel,
  shortTimeLeft, startsInLabel, shortStartsIn,
  BAR_ICON, STORE_SHORT,
  acknowledgeGame, acknowledgeAll, forgetGame, unseenIds, hasUnseen, acknowledgedOf, remindedOf,
  endingSoonReminders, STORE_GLYPHS,
  splitSeenGames, hiddenSeenLabel,
  IPC_TARGET, NEW_GAME_GLYPH, HOURGLASS_GLYPH, endingSoon,
};`)();

const fixture = name => readFileSync(new URL(`fixtures/${name}`, here), 'utf8');

// The captured Epic payload carries absolute window dates, so its live and
// upcoming windows are rebased on "now" as it loads. Stored as-is they stop
// meaning live the day the window lapses, which is how these tests silently
// went red. Only the ordering matters, so the offsets are arbitrary.
function epicFixture() {
  const day = 24 * 60 * 60 * 1000;
  const at = days => new Date(Date.now() + days * day).toISOString();
  return fixture('epic-free-games.json')
    .replaceAll('2026-10-08T15:00:00.000Z', at(-10))  // live window opens
    .replaceAll('2026-10-15T15:00:00.000Z', at(10))   // live window closes
    .replaceAll('2026-10-22T15:00:00.000Z', at(20))   // upcoming opens
    .replaceAll('2026-10-29T15:00:00.000Z', at(27));  // upcoming closes
}

function gogFixture() {
  const day = 24 * 60 * 60 * 1000;
  const futureEnd = new Date(Date.now() + 2 * day).toISOString();
  return fixture('gog-giveaway.json')
    .replaceAll('2026-11-02T17:00:59+03:00', futureEnd);
}

test('URL allowlist accepts only the store host over https', () => {
  assert.equal(Model.safeUrl('steam', 'https://store.steampowered.com/app/405640/'),
    'https://store.steampowered.com/app/405640/');
  assert.equal(Model.safeUrl('epic', 'https://store.epicgames.com/p/terra-1'),
    'https://store.epicgames.com/p/terra-1');

  // Everything below must resolve to the search page fallback instead.
  for (const hostile of [
    'https://evil.example/app/1',
    'http://store.steampowered.com/app/1',       // not https
    'https://store.steampowered.com.evil.test/x', // suffix confusion
    'https://user@store.steampowered.com/x',      // credentials in authority
    'https://store.steampowered.com:8443/x',      // alternate port
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://evil.test/?x=https://store.steampowered.com',
    '',
    null,
    'https://store.steampowered.com/' + 'x'.repeat(400),
  ]) {
    assert.equal(Model.safeUrl('steam', hostile), '', `hostile URL leaked: ${hostile}`);
  }

  // A URL for one store must not pass another's allowlist.
  assert.equal(Model.safeUrl('gog', 'https://store.steampowered.com/app/1'), '');
});

test('titles are scrubbed before they reach any sink', () => {
  assert.equal(Model.scrubTitle('<b>Bold</b> Game'), 'Bold Game');
  assert.equal(Model.scrubTitle('RTL \u202eoverridden'), 'RTL overridden');
  assert.equal(Model.scrubTitle('bell\u0007\u009f'), 'bell');
  assert.equal(Model.scrubTitle('&#60;script&#62;'), 'script');
  assert.equal(Model.scrubTitle('&#x202e;'), '', 'entity-encoded bidi must be dropped');
  assert.equal(Model.scrubTitle('&#xD800;'), '', 'surrogate entity must be dropped');
  assert.ok(Model.scrubTitle('x'.repeat(500)).length <= Model.MAX_TITLE);
});

test('ids are constrained to a safe character set', () => {
  assert.equal(Model.scrubId('abc-123_x.y'), 'abc-123_x.y');
  for (const bad of ['a b', 'a/b', 'a"b', "a'b", 'a;b', 'a&b', 'x'.repeat(65), null]) {
    assert.equal(Model.scrubId(bad), '', `unsafe id accepted: ${bad}`);
  }
});

test('steam attribute reads are anchored and bounded', () => {
  assert.equal(Model.firstId('405640'), '405640');
  assert.equal(Model.firstId('  77 '), '77');
  // The id is concatenated into a URL, so a value that is not *only* digits
  // is refused rather than truncated to the digits it happens to contain.
  assert.equal(Model.firstId('12ab34'), '');
  assert.equal(Model.firstId('99999999999999'), '');
  assert.equal(Model.firstId(''), '');
  assert.equal(Model.firstId(null), '');

  assert.equal(Model.matchAttr('<a data-ds-appid="405640" href="/x">', 'data-ds-appid'),
    '405640');
  assert.equal(Model.matchAttr("<a data-ds-appid='405640'>", 'data-ds-appid'), '405640');
  // A suffixed attribute must not satisfy a shorter name.
  assert.equal(Model.matchAttr('<a xdata-ds-appid="9">', 'data-ds-appid'), '');
  assert.equal(Model.matchAttr('<a data-ds-appid=405640>', 'data-ds-appid'), '');
  // An attribute name carrying regex metacharacters cannot escape its role.
  assert.equal(Model.matchAttr('<a a.*="x">', 'a.*'), '');
  assert.equal(Model.matchAttr('<a x="y">', ''), '');

  // A hostile page cannot make an attribute read return an unbounded string.
  const huge = '<a data-ds-appid="' + '9'.repeat(5000) + '">';
  assert.ok(Model.matchAttr(huge, 'data-ds-appid').length <= 512);
});

test('age labels never render NaN and stay bounded', () => {
  assert.equal(Model.ageLabel(0), '0s');
  assert.equal(Model.ageLabel(59000), '59s');
  assert.equal(Model.ageLabel(60000), '1m');
  assert.equal(Model.ageLabel(3600000), '1h');
  assert.equal(Model.ageLabel(86399000), '23h');
  // Nonsense input used to render as the string "NaNd" in a tooltip.
  for (const bad of ['x', NaN, undefined, null, {}, -5]) {
    const label = Model.ageLabel(bad);
    assert.ok(!/NaN|Infinity|undefined/.test(label), `bad age rendered as: ${label}`);
  }
  assert.ok(Model.ageLabel(1e15).endsWith('d+'), 'an absurd age should be capped');
});

test('the search page falls back to an enabled store', () => {
  assert.equal(Model.searchUrl('steam'),
    'https://store.steampowered.com/search/?maxprice=free&specials=1');
  assert.equal(Model.searchUrl('gog'), 'https://www.gog.com/#giveaway');
  assert.equal(Model.searchUrl(''), '');
  assert.equal(Model.searchUrl('', 'epic'), 'https://store.epicgames.com/free-games');
  assert.equal(Model.searchUrl('nintendo', 'steam'),
    'https://store.steampowered.com/search/?maxprice=free&specials=1');
});

test('steam fixture parses into real rows', () => {
  const result = Model.parseSteam(fixture('steam-free.json'));
  assert.equal(result.ok, true);
  assert.equal(result.games.length, 2);
  assert.equal(result.games[0].id, '405640');
  assert.equal(result.games[0].store, 'steam');
  // The href from the response is dropped; the URL is rebuilt from a
  // digits-only id, so there is nothing left to allowlist.
  assert.equal(result.games[0].url, 'https://store.steampowered.com/app/405640/');
  assert.ok(result.games.every(g => /^https:\/\/store\.steampowered\.com\/app\/\d+\/$/.test(g.url)));
});

test('steam rejects a body that is not the search payload', () => {
  for (const body of ['', 'not json', '{}', '[]', '{"results_html":123}', '<html>nope</html>']) {
    const result = Model.parseSteam(body);
    assert.equal(result.ok, false, `accepted ${body}`);
    assert.equal(result.error, 'invalid-response');
    assert.deepEqual(result.games, []);
  }
});

test('epic lists only live zero-discount offers', () => {
  const result = Model.parseEpic(epicFixture());
  assert.equal(result.ok, true);
  const titles = result.games.map(g => g.title);
  assert.ok(titles.includes('Out of Sight'));
  assert.ok(titles.includes('GetHigh.EXE'), 'a developer giveaway should be listed');
  assert.ok(titles.includes('TerraScape Bundle'), 'bundle should still be listed');

  // The three cases that must not appear.
  assert.ok(!titles.includes('Expired Free Game'), 'expired window was listed');
  assert.ok(!titles.includes('Paid Sale'), 'paid promotion was listed');
  assert.ok(!titles.includes('Bad Cheese'), 'upcoming game was listed');
  assert.ok(!titles.includes('Plain Old Game'), 'game with no promotions was listed');
});

test('epic builds links from the catalog mapping, with urlSlug fallback', () => {
  const result = Model.parseEpic(epicFixture());
  const byTitle = Object.fromEntries(result.games.map(g => [g.title, g]));

  assert.equal(byTitle['Out of Sight'].url,
    'https://store.epicgames.com/p/out-of-sight-b96ca8');
  assert.equal(byTitle['GetHigh.EXE'].url,
    'https://store.epicgames.com/p/gethighexe-c83d1f',
    'a developer giveaway uses its catalog mapping too');
  assert.equal(byTitle['TerraScape Bundle'].url,
    'https://store.epicgames.com/bundles/terrascape-2b12b1',
    'a BUNDLE offer uses the /bundles/ path');
  assert.equal(byTitle['No Mapping Game'].url,
    'https://store.epicgames.com/p/nomapping-slug',
    'an empty catalogNs falls back to urlSlug');
});

test('epic links add-ons to their own offer page, not the base game', () => {
  const day = 24 * 60 * 60 * 1000;
  const at = days => new Date(Date.now() + days * day).toISOString();
  const free = {
    promotionalOffers: [{
      promotionalOffers: [{
        startDate: at(-1),
        endDate: at(1),
        discountSetting: { discountPercentage: 0 },
      }],
    }],
  };
  const payload = {
    data: {
      Catalog: {
        searchStore: {
          elements: [
            {
              id: 'dlc-afterkill',
              title: 'Dying Light: The Beast - Action Hero Essentials',
              offerType: 'ADD_ON',
              urlSlug: 'dying-light-the-beast-afterkill',
              catalogNs: {
                mappings: [
                  { pageSlug: 'dying-light-the-beast-prepurchasetesting02-70d93d', pageType: 'offer' },
                  { pageSlug: 'dying-light-the-beast-60a36c', pageType: 'productHome' },
                  { pageSlug: 'dying-light-the-beast-dying-light-the-beast-afterkill-9f2be9', pageType: 'offer' },
                ],
              },
              promotions: free,
            },
            {
              id: 'dlc-hellraid',
              title: 'Dying Light - Hellraid',
              offerType: 'ADD_ON',
              urlSlug: 'dying-light--hellraid',
              catalogNs: {
                mappings: [
                  { pageSlug: 'dying-light--godfather-bundle', pageType: 'offer' },
                  { pageSlug: 'dying-light', pageType: 'productHome' },
                  { pageSlug: 'dying-light--hellraid', pageType: 'offer' },
                ],
              },
              promotions: free,
            },
            {
              id: 'edition-deluxe',
              title: 'Skull and Bones Deluxe Edition',
              offerType: 'EDITION',
              urlSlug: 'skull-and-bones--deluxe-edition-y3',
              catalogNs: {
                mappings: [
                  { pageSlug: 'skull-and-bones--premium-edition', pageType: 'offer' },
                  { pageSlug: 'skull-and-bones', pageType: 'productHome' },
                  { pageSlug: 'skull-and-bones--deluxe-edition', pageType: 'offer' },
                ],
              },
              promotions: free,
            },
            {
              id: 'base-with-offers',
              title: 'A Base Game',
              offerType: 'BASE_GAME',
              urlSlug: 'base-game',
              catalogNs: {
                mappings: [
                  { pageSlug: 'base-game--deluxe-edition', pageType: 'offer' },
                  { pageSlug: 'base-game-123456', pageType: 'productHome' },
                ],
              },
              promotions: free,
            },
            {
              id: 'hostile-offer-page',
              title: 'Hostile Mapping DLC',
              offerType: 'ADD_ON',
              urlSlug: 'safe-slug',
              catalogNs: {
                mappings: [
                  { pageSlug: 'https://evil.test/pwn', pageType: 'offer' },
                  { pageSlug: 'safe-home-123456', pageType: 'productHome' },
                ],
              },
              promotions: free,
            },
          ],
        },
        upcoming: { elements: [] },
      },
    },
  };

  const result = Model.parseEpic(JSON.stringify(payload));
  const byId = Object.fromEntries(result.games.map(g => [g.id, g]));

  assert.equal(byId['dlc-afterkill'].url,
    'https://store.epicgames.com/p/dying-light-the-beast-dying-light-the-beast-afterkill-9f2be9',
    'a DLC page that prefixes the offer slug and appends a hash');
  assert.equal(byId['dlc-hellraid'].url,
    'https://store.epicgames.com/p/dying-light--hellraid',
    'a DLC page that equals the offer slug');
  assert.equal(byId['edition-deluxe'].url,
    'https://store.epicgames.com/p/skull-and-bones--deluxe-edition',
    'an edition slug with a store variant suffix');
  assert.equal(byId['base-with-offers'].url,
    'https://store.epicgames.com/p/base-game-123456',
    'a base game still uses its product home page');
  assert.equal(byId['hostile-offer-page'].url,
    'https://store.epicgames.com/p/safe-home-123456',
    'an unsafe offer page is dropped by scrubId and cannot escape the Epic host');
});

test('epic scrubs markup-shaped titles', () => {
  const result = Model.parseEpic(epicFixture());
  const hostile = result.games.find(g => g.id === 'id-markup');
  assert.ok(hostile, 'the markup title should still be listed');
  assert.ok(!hostile.title.includes('<'), 'angle brackets survived');
  assert.ok(!hostile.title.includes('\u202e'), 'bidi override survived');
});

test('epic asks the catalog for zero-price offers', () => {
  const blank = JSON.parse(Model.epicQuery(''));
  assert.equal(blank.variables.country, null, 'a blank country must be null, not ""');
  assert.equal(blank.variables.priceRange, '[0,0]');
  assert.match(blank.query, /onSale:\s*true/);
  assert.match(blank.query, /catalogNs\{mappings\{pageSlug pageType\}\}/,
    'add-on links need every mapping, not only the product home page');
  assert.ok(!blank.query.includes('mappings(pageType:"productHome")'),
    'a product-home filter hides the offer page an add-on must link to');
  assert.equal(JSON.parse(Model.epicQuery('de')).variables.country, 'DE');
  assert.equal(JSON.parse(Model.epicQuery('USA')).variables.country, null);
});

test('epic rejects a payload without the expected shape', () => {
  for (const body of ['', 'nope', '{}', '{"data":{}}', '{"data":{"Catalog":{}}}',
    '{"data":{"Catalog":{"searchStore":{}}}}', '[]']) {
    const result = Model.parseEpic(body);
    assert.equal(result.ok, false, `accepted ${body}`);
    assert.equal(result.error, 'invalid-response');
  }
});

test('epic mobile lists only live 100%-off claim offers, tagged by platform', () => {
  const android = Model.parseEpicMobile(fixture('epic-mobile-android.json'), 'android');
  assert.equal(android.ok, true);
  assert.equal(android.games.length, 1, `expected 1, got ${android.games.length}`);
  const game = android.games[0];
  assert.equal(game.title, 'Chants of Sennaar');
  assert.equal(game.store, 'epic');
  assert.equal(game.platform, 'android');
  assert.equal(game.url, 'https://store.epicgames.com/p/chants-of-sennaar-android-681b80');
  assert.ok(game.endsAt, 'a mobile row must carry its end date for the ending-soon mark');
  // F2P and expired offers stay out.
  assert.ok(!android.games.some(g => g.title.includes('Idle Champions')), 'F2P mobile game was listed');
  assert.ok(!android.games.some(g => g.title.includes('Expired')), 'expired mobile game was listed');

  const ios = Model.parseEpicMobile(fixture('epic-mobile-ios.json'), 'ios');
  assert.equal(ios.ok, true);
  assert.equal(ios.games[0].platform, 'ios');
  assert.equal(ios.games[0].url, 'https://store.epicgames.com/p/chants-of-sennaar-ios-6bd071');
  // A game free on both platforms keeps two distinct ids, so the seen
  // baseline can tell them apart.
  assert.notEqual(android.games[0].id, ios.games[0].id);
});

test('epic mobile rejects bad payloads and unknown platforms', () => {
  for (const body of ['', 'nope', '{}', '[]', '{"data":{}}']) {
    const result = Model.parseEpicMobile(body, 'android');
    assert.equal(result.ok, false, `accepted ${body}`);
    assert.equal(result.error, 'invalid-response');
  }
  assert.equal(Model.parseEpicMobile('{}', 'windows').ok, false);
});

test('epic mobile url builder requires a country and caps the page size', () => {
  assert.equal(Model.epicMobileUrl('android', 'US'),
    'https://egs-platform-service.store.epicgames.com/api/v2/public/discover/home?count=10&country=US&locale=en-US&platform=android&start=0&store=EGS');
  // Blank country falls back to US because the feed rejects "".
  assert.match(Model.epicMobileUrl('ios', ''), /country=US/, 'blank country must fall back to US');
  assert.match(Model.epicMobileUrl('android', 'de'), /country=DE/);
  assert.equal(Model.epicMobileUrl('windows', 'US'), '');
});

test('epic mobile glyphs are private-use and pinned to Nerd Fonts 3.5.1', () => {
  const privateUse = c => (c >= 0xe000 && c <= 0xf8ff) || (c >= 0xf0000 && c <= 0xffffd);
  const android = Model.platformGlyph('android').codePointAt(0);
  const ios = Model.platformGlyph('ios').codePointAt(0);
  assert.ok(privateUse(android), `android U+${android.toString(16)} is not private-use`);
  assert.ok(privateUse(ios), `ios U+${ios.toString(16)} is not private-use`);
  assert.equal(android, 0xf0032, 'the android mark moved');
  assert.equal(ios, 0xf0037, 'the iOS mark moved');
  assert.equal(Model.platformGlyph('windows'), '');
  assert.equal(Model.gameDisplayTitle({ title: 'Chants of Sennaar', platform: 'android' }),
    'Chants of Sennaar \u00B7 \u{F0032} ');
  assert.equal(Model.gameDisplayTitle({ title: 'Chants of Sennaar', platform: 'ios' }),
    'Chants of Sennaar \u00B7 \u{F0037} ');
  assert.equal(Model.gameDisplayTitle({ title: 'PC Game' }), 'PC Game');
});

test('epic mobile toggles default off and merge into the epic baseline', () => {
  assert.deepEqual(Model.epicMobile({}), { android: false, ios: false });
  assert.deepEqual(Model.epicMobile({ epicMobileAndroid: true }), { android: true, ios: false });
  assert.deepEqual(Model.epicMobile(undefined), { android: false, ios: false });

  const pc = [{ store: 'epic', id: 'pc-1', title: 'PC Game' }];
  const mobile = Model.parseEpicMobile(fixture('epic-mobile-android.json'), 'android').games;
  const merged = Model.mergeEpicGames([pc, mobile, pc]);
  assert.equal(merged.length, 2, `expected 2 deduped, got ${merged.length}`);
  assert.equal(merged[0].id, 'pc-1');
  assert.equal(merged[1].platform, 'android');
  // A PC id is never swallowed by a mobile row with the same id.
  const clash = Model.mergeEpicGames([mobile, [{ store: 'epic', id: mobile[0].id, title: 'Clash' }]]);
  assert.equal(clash.length, 1);
});

test('turning a watch back on re-records silently, keeping seen marks', () => {
  const pc = [{ store: 'epic', id: 'pc-1', title: 'PC Game' }];
  const first = Model.diffStore(Model.emptySeen(), 'epic', pc, true, true);
  assert.deepEqual(first.alerts, [], 'a first snapshot is silent');

  const acked = Model.acknowledgeGame(first.state, 'epic', 'pc-1');
  const unprimed = Model.unprimeStore(acked, 'epic');
  assert.equal(unprimed.stores.epic.primed, false);
  assert.deepEqual(unprimed.stores.epic.ids, ['pc-1']);
  assert.deepEqual(unprimed.stores.epic.acknowledged, ['pc-1']);

  // The mobile platform was off when the baseline was recorded; switching it
  // on must record its free games instead of announcing them.
  const mobile = Model.parseEpicMobile(fixture('epic-mobile-android.json'), 'android').games;
  const next = Model.diffStore(unprimed, 'epic', Model.mergeEpicGames([pc, mobile]), true, true);
  assert.deepEqual(next.alerts, [], 're-enabling announced games that were already free');
  assert.equal(next.state.stores.epic.primed, true);
  assert.ok(next.state.stores.epic.ids.includes(mobile[0].id));
  assert.deepEqual(next.state.stores.epic.acknowledged, ['pc-1']);

  // Unpriming one store leaves the others alone, and an unknown store is a
  // no-op rather than a new bucket.
  const primedGog = Model.diffStore(next.state, 'gog', [], true, true).state;
  const onlyGog = Model.unprimeStore(primedGog, 'gog');
  assert.equal(onlyGog.stores.epic.primed, true);
  assert.equal(onlyGog.stores.gog.primed, false);
  assert.equal(Model.unprimeStore(primedGog, 'not-a-store').stores.not_a_store, undefined);
});

test('epic assembly reports partial failure and total failure distinctly', () => {
  const pc = [{ store: 'epic', id: 'pc-1', title: 'PC Game' }];
  const mobile = Model.parseEpicMobile(fixture('epic-mobile-android.json'), 'android').games;

  // While a wanted part is still outstanding the outcome is not ready.
  assert.equal(Model.epicAssemblyResult(
    { pc: null, android: null, ios: null, failed: 0, expected: 2 }), null);
  assert.equal(Model.epicAssemblyResult(
    { pc: pc, android: null, ios: null, failed: 0, expected: 2 }), null);

  // Every wanted part answered: merged games, no error.
  const ok = Model.epicAssemblyResult(
    { pc: pc, android: mobile, ios: null, failed: 0, expected: 2 });
  assert.equal(ok.mode, 'ok');
  assert.equal(ok.games.length, 2);

  // One platform fails while PC answers: partial, and the games that did
  // answer still survive in the list.
  const partial = Model.epicAssemblyResult(
    { pc: pc, android: [], ios: null, failed: 1, expected: 2 });
  assert.equal(partial.mode, 'partial');
  assert.equal(partial.games.length, 1);

  // Every wanted part fails: the store is unreachable.
  const fail = Model.epicAssemblyResult(
    { pc: [], android: [], ios: null, failed: 2, expected: 2 });
  assert.equal(fail.mode, 'fail');

  // With no mobile toggle, a lone PC failure is already a total failure.
  const pcOnly = Model.epicAssemblyResult(
    { pc: [], android: null, ios: null, failed: 1, expected: 1 });
  assert.equal(pcOnly.mode, 'fail');
});

test('epic mobile alerts keep their platform and label every notification', () => {
  const empty = Model.emptySeen();
  const mobile = Model.parseEpicMobile(fixture('epic-mobile-android.json'), 'android').games;
  const primed = Model.diffStore(empty, 'epic', mobile, true, true).state;
  const next = Model.diffStore(primed, 'epic', [], true, true);
  assert.deepEqual(next.alerts, []);

  // A genuinely new mobile game alerts with its platform attached.
  const alerted = Model.diffStore(primed, 'epic',
    [...mobile, { store: 'epic', platform: 'ios', id: 'ios-1', title: 'New Game' }], true, true);
  assert.equal(alerted.alerts.length, 1);
  assert.equal(alerted.alerts[0].platform, 'ios');

  const argv = Model.notificationArgs('epic', alerted.alerts);
  const headline = argv[argv.indexOf('-t') + 2];
  // A single game uses the same card shape as a bundle: the store names the
  // card, and the game name plus platform glyph are the subtitle.
  assert.equal(headline, 'Loot Drop from Epic Games');
  const body = argv[argv.indexOf('--action') - 1];
  assert.equal(body, 'New Game \u00B7 \u{F0037} ');

  // The same title on both platforms is never two identical notifications.
  const both = Model.notificationArgs('epic', [
    { id: 'a', title: 'Chants', platform: 'android' },
    { id: 'i', title: 'Chants', platform: 'ios' },
  ]);
  assert.equal(both[both.indexOf('-t') + 2], 'Loot Drop from Epic Games');
  const bothBody = both[both.indexOf('--action') - 1];
  assert.match(bothBody, /Chants \u00B7 \u{F0032}/u, 'android variant was not labelled');
  assert.match(bothBody, /Chants \u00B7 \u{F0037}/u, 'ios variant was not labelled');
  assert.ok(bothBody.includes('\u{F0032}') && bothBody.includes('\u{F0037}'));
});

test('gog url builders pin sections.gog.com and reject unsafe section ids', () => {
  assert.equal(Model.gogPageUrl(),
    'https://sections.gog.com/v1/pages/2f?locale=en-US');
  assert.equal(Model.gogSectionUrl('5fc1d634-cb15-4288-a390-3d4da7d981b6'),
    'https://sections.gog.com/v1/pages/2f/sections/5fc1d634-cb15-4288-a390-3d4da7d981b6?locale=en-US');
  for (const bad of ['', '..', '../2f', 'a/b', 'a?b=1', 'a b', 'x'.repeat(65), null]) {
    assert.equal(Model.gogSectionUrl(bad), '', `accepted unsafe section id: ${bad}`);
  }
});

test('gog page parser extracts GIVEAWAY_SECTION ids and handles an empty storefront', () => {
  const empty = Model.parseGogPage(fixture('gog-no-giveaway.json'));
  assert.deepEqual(empty, { ok: true, sectionIds: [] });

  const mixed = Model.parseGogPage(JSON.stringify({
    sections: [
      { sectionId: '11111111-1111-1111-1111-111111111111', sectionType: 'PRODUCTS_SECTION' },
      { sectionId: '5fc1d634-cb15-4288-a390-3d4da7d981b6', sectionType: 'GIVEAWAY_SECTION', isPersonalized: false, visibilityControl: 'ALL' },
      { sectionId: '22222222-2222-2222-2222-222222222222', sectionType: 'GIVEAWAY_SECTION', isPersonalized: true, visibilityControl: 'LOGGED_IN' },
      { sectionId: '33333333-3333-3333-3333-333333333333', sectionType: 'GIVEAWAY_SECTION', isForPatronsOnly: true },
      { sectionId: '5fc1d634-cb15-4288-a390-3d4da7d981b6', sectionType: 'GIVEAWAY_SECTION' },
      { sectionId: '44444444-4444-4444-4444-444444444444', sectionType: 'GIVEAWAY_SECTION' },
      { sectionId: '55555555-5555-5555-5555-555555555555', sectionType: 'GIVEAWAY_SECTION' }
    ]
  }));
  assert.equal(mixed.ok, true);
  assert.deepEqual(mixed.sectionIds, [
    '5fc1d634-cb15-4288-a390-3d4da7d981b6',
    '22222222-2222-2222-2222-222222222222',
    '44444444-4444-4444-4444-444444444444'
  ], 'patrons-only skipped, personalized kept, duplicates dropped, capped at 3');

  for (const bad of ['', 'null', '[]', '{}', '{"sections":"nope"}',
    '{"sections":[{"sectionType":"GIVEAWAY_SECTION","sectionId":"../evil"}]}']) {
    const res = Model.parseGogPage(bad);
    assert.equal(res.ok, false, `accepted bad page: ${bad}`);
    assert.equal(res.error, 'invalid-response');
  }
});

test('gog reports a running giveaway from a GIVEAWAY_SECTION detail payload', () => {
  const result = Model.parseGog(gogFixture());
  assert.equal(result.ok, true);
  assert.equal(result.games.length, 1);
  assert.equal(result.games[0].id, '1207659150');
  assert.equal(result.games[0].title, 'A New Beginning: Final Cut');
  assert.equal(result.games[0].store, 'gog');
  assert.equal(result.games[0].url, '');
  assert.ok(result.games[0].endsAt.length > 0);
  // Every caller resolves GOG banner giveaways to the homepage claim banner
  // rather than a potentially paid /game/<slug> page.
  assert.equal(Model.safeUrl('gog', result.games[0].url) || Model.searchUrl('gog'),
    'https://www.gog.com/#giveaway');
});

test('gog drops expired and upcoming giveaway windows at parse time', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  // The un-rebased fixture ended on 2026-11-02 and must drop against Dec 6.
  const expired = Model.parseGog(fixture('gog-giveaway.json'), now);
  assert.deepEqual(expired, { ok: true, games: [] });

  const upcoming = Model.parseGog(JSON.stringify({
    properties: {
      startDate: '2026-12-08T12:00:00Z',
      endDate: '2026-12-11T12:00:00Z',
      product: { id: '999', title: 'Future Game' }
    }
  }), now);
  assert.deepEqual(upcoming, { ok: true, games: [] });

  const active = Model.parseGog(JSON.stringify({
    properties: {
      startDate: '2026-12-05T12:00:00Z',
      endDate: '2026-12-08T12:00:00Z',
      product: { id: '999', title: 'Live Game' }
    }
  }), now);
  assert.equal(active.ok, true);
  assert.equal(active.games.length, 1);
  assert.equal(active.games[0].title, 'Live Game');
});

test('gog rejects malformed section responses and treats empty signed-out properties as empty', () => {
  for (const body of ['', 'null', '[]', '"str"', '{}', '{"properties":[]}',
    '{"properties":{"product":"bad"}}',
    '{"properties":{"product":{"id":"a b","title":"x"}}}',
    '{"properties":{"product":{"id":"../../etc/passwd","title":"x"}}}']) {
    const result = Model.parseGog(body);
    assert.equal(result.ok, false, `accepted ${body}`);
    assert.equal(result.error, 'invalid-response');
    assert.deepEqual(result.games, []);
  }
  // A signed-out section with no product or an unusable title is valid-empty.
  assert.deepEqual(Model.parseGog('{"properties":{}}'), { ok: true, games: [] });
  assert.deepEqual(Model.parseGog('{"properties":{"product":null}}'), { ok: true, games: [] });
  assert.deepEqual(Model.parseGog('{"properties":{"product":{"id":"123","title":""}}}'),
    { ok: true, games: [] });
});

test('gog assembly merges deduped games and separates ok, partial, and failure modes', () => {
  const g1 = { store: 'gog', id: '1', title: 'First', url: '', endsAt: '' };
  const g2 = { store: 'gog', id: '2', title: 'Second', url: '', endsAt: '' };

  const ok = Model.gogAssemblyResult({ games: [g1, g1, g2], httpFailed: 0, parseFailed: 0 });
  assert.equal(ok.mode, 'ok');
  assert.equal(ok.games.length, 2);

  const partial = Model.gogAssemblyResult({ games: [g1], httpFailed: 1, parseFailed: 0 });
  assert.equal(partial.mode, 'partial');
  assert.equal(partial.games.length, 1);
  assert.equal(partial.errorLabel, 'Could not reach GOG');

  const httpFail = Model.gogAssemblyResult({ games: [], httpFailed: 1, parseFailed: 0 });
  assert.equal(httpFail.mode, 'fail');
  assert.equal(httpFail.errorLabel, 'Could not reach GOG');

  const parseFail = Model.gogAssemblyResult({ games: [], httpFailed: 0, parseFailed: 1 });
  assert.equal(parseFail.mode, 'fail');
  assert.equal(parseFail.errorLabel, 'Store returned an unexpected response');

  const expiredAll = Model.gogAssemblyResult({ games: [], httpFailed: 0, parseFailed: 0 });
  assert.deepEqual(expiredAll, { games: [], mode: 'ok', errorLabel: '' });
});

test('parseStore routes each store and refuses an unknown one', () => {
  assert.equal(Model.parseStore('steam', fixture('steam-free.json')).ok, true);
  assert.equal(Model.parseStore('epic', epicFixture()).ok, true);
  assert.equal(Model.parseStore('gog', gogFixture()).ok, true);
  assert.equal(Model.parseStore('amazon', fixture('amazon-claims.html')).ok, true);
  const unknown = Model.parseStore('nintendo', '{}');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, 'invalid-response');
});

test('amazon fixture parses the claim grid into games', () => {
  const result = Model.parseAmazon(fixture('amazon-claims.html'));
  assert.equal(result.ok, true);
  assert.ok(result.games.length >= 10, `only ${result.games.length} games parsed`);

  const titles = result.games.map(g => g.title);
  assert.ok(titles.includes('DOOM'), 'DOOM should be in the captured grid');
  assert.ok(titles.includes('High on Life'), 'High on Life should be in the captured grid');

  const doom = result.games.find(g => g.title === 'DOOM');
  assert.equal(doom.store, 'amazon');
  // The id is the canonical claim id, which is longer than the other stores'.
  assert.match(doom.id, /^amzn1\.pg\.item\.[0-9a-f-]{36}$/);
  assert.equal(doom.url,
    'https://luna.amazon.com/claims/doom-gog/dp/' + doom.id);

  // A card whose call to action is an Amazon Games app button has no link of
  // its own, but its wrapper still carries the claim path.
  const caravan = result.games.find(g => g.title === 'Caravan SandWitch');
  assert.ok(caravan, 'button-only card was dropped');
  assert.match(caravan.url,
    /^https:\/\/luna\.amazon\.com\/claims\/caravan-sandwitch-aga\/dp\/amzn1\.pg\.item\./);

  // The featured carousel above the grid repeats the same games; the grid must
  // not list anything twice.
  const ids = result.games.map(g => g.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids listed');
  assert.ok(result.games.length <= 40, 'the game cap was exceeded');
});

test('amazon rejects a page without the claim grid', () => {
  const shell = '<html><body><p>We are having technical difficulties.</p>'
    + '<input name="csrf-key" value="TEST"></body></html>';
  for (const body of ['', 'not html', shell,
    '<html><body><form action="/ap/signin"></form></body></html>',
    // A grid that renders no cards is a markup change, not a healthy empty
    // store: Luna always has a current lineup, and silence would hide drops.
    '<div data-a-target="offer-list-FGWP_FULL"></div>']) {
    const result = Model.parseAmazon(body);
    assert.equal(result.ok, false, `accepted ${body.slice(0, 40)}`);
    assert.equal(result.error, 'invalid-response');
    assert.deepEqual(result.games, []);
  }
});

test('amazon scopes to the grid, scrubs titles and rebuilds links', () => {
  const card = (title, slug, id) =>
    '<a aria-label="' + title + '" data-a-target="learn-more-card"'
    + ' href="/claims/' + slug + '/dp/' + id + '?ingress=amzn&amp;ref_=x">'
    + '<h3 title="' + title + '">' + title + '</h3>'
    + '<div data-a-target="FGWPOffer">Claim game</div></a>';
  const outside = card('Carousel Game', 'carousel-game', 'amzn1.pg.item.aaaa');
  const inside = card('Grid Game', 'grid-game', 'amzn1.pg.item.bbbb')
    + card('<b>Hostile</b> Title', 'hostile', 'amzn1.pg.item.cccc');
  const html = '<html><body>' + outside
    + '<div data-a-target="offer-list-FGWP_FULL">' + inside + '</div></body></html>';

  const result = Model.parseAmazon(html);
  assert.equal(result.ok, true);
  assert.deepEqual(result.games.map(g => g.title), ['Grid Game', 'Hostile Title']);
  assert.equal(result.games[0].url,
    'https://luna.amazon.com/claims/grid-game/dp/amzn1.pg.item.bbbb');
  assert.ok(!result.games.some(g => g.title === 'Carousel Game'),
    'a card outside the grid leaked into the list');

  // The Amazon host is allowlisted on its own, and no other store accepts it.
  assert.equal(Model.safeUrl('amazon', 'https://luna.amazon.com/claims/x/dp/y'),
    'https://luna.amazon.com/claims/x/dp/y');
  assert.equal(Model.safeUrl('amazon', 'https://evil.test/claims/x/dp/y'), '');
  assert.equal(Model.safeUrl('steam', 'https://luna.amazon.com/claims/x/dp/y'), '');
});

test('amazon claim ids fit the shared id cap', () => {
  const id = 'amzn1.pg.item.' + 'a'.repeat(36);
  assert.equal(id.length, 50);
  assert.equal(Model.scrubId(id), id, 'a real claim id was refused');
});

test('first fetch is silent for every store', () => {
  for (const store of Model.STORES) {
    const games = [{ store, id: 'a', title: 'A' }, { store, id: 'b', title: 'B' }];
    const out = Model.diffStore(Model.emptySeen(), store, games, true, true);
    assert.deepEqual(out.alerts, [], `${store} alerted on its first fetch`);
    assert.equal(out.state.stores[store].ids.length, 2);
  }
});

test('a new game after the baseline alerts once, then goes quiet', () => {
  const first = Model.diffStore(Model.emptySeen(), 'steam',
    [{ id: 'a', title: 'A' }], true, true);
  assert.deepEqual(first.alerts, []);

  const second = Model.diffStore(first.state, 'steam',
    [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], true, true);
  assert.equal(second.alerts.length, 1);
  assert.equal(second.alerts[0].id, 'b');

  const third = Model.diffStore(second.state, 'steam',
    [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], true, true);
  assert.deepEqual(third.alerts, [], 'an unchanged list must not re-alert');
});

test('a muted store records without alerting', () => {
  const first = Model.diffStore(Model.emptySeen(), 'epic', [{ id: 'a', title: 'A' }], true, false);
  assert.deepEqual(first.alerts, []);
  const second = Model.diffStore(first.state, 'epic',
    [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], true, false);
  assert.deepEqual(second.alerts, [], 'a muted store must stay silent');
  // The baseline still moved, so unmuting does not replay a backlog.
  const unmuted = Model.diffStore(second.state, 'epic',
    [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], true, true);
  assert.deepEqual(unmuted.alerts, [], 'unmuting must not replay what it already saw');
});

test('re-enabling a store re-records silently instead of flooding', () => {
  const on = Model.diffStore(Model.emptySeen(), 'gog', [{ id: 'a', title: 'A' }], true, true);
  const off = Model.diffStore(on.state, 'gog', [{ id: 'a', title: 'A' }], false, true);
  assert.deepEqual(off.alerts, []);

  // While disabled the store is never fetched, so games come back different.
  const back = Model.diffStore(off.state, 'gog',
    [{ id: 'a', title: 'A' }, { id: 'z', title: 'Z' }], true, true);
  assert.deepEqual(back.alerts, [], 're-enabling flooded with backfill alerts');
  assert.equal(back.state.stores.gog.ids.length, 2, 'baseline should re-record');
});

test('toggling one store never disturbs another store baseline', () => {
  let state = Model.diffStore(Model.emptySeen(), 'steam', [{ id: 's1', title: 'S' }], true, true).state;
  state = Model.diffStore(state, 'epic', [{ id: 'e1', title: 'E' }], true, true).state;

  // Disable steam, change epic.
  let next = Model.diffStore(state, 'steam', [], false, true);
  next = Model.diffStore(next.state, 'epic', [{ id: 'e1', title: 'E' }, { id: 'e2', title: 'E2' }], true, true);
  assert.equal(next.alerts.length, 1);
  assert.equal(next.alerts[0].store, 'epic');
  assert.deepEqual(next.state.stores.steam.ids, ['s1'], 'steam baseline was lost');
});

test('seen state round-trips and survives a corrupt file', () => {
  const state = Model.diffStore(Model.emptySeen(), 'steam',
    [{ id: '405640', title: 'Pony Island' }], true, true).state;
  const round = Model.parseSeen(Model.serializeSeen(state));
  assert.deepEqual(round.stores.steam.ids, ['405640']);
  assert.equal(round.stores.steam.primed, true);

  // A primed store with recorded ids derives priming from the ids, so a
  // hand-edited file cannot silence the first alert forever.
  const handEdited = JSON.parse(Model.serializeSeen(state));
  handEdited.stores.steam.primed = false;
  assert.equal(Model.parseSeen(JSON.stringify(handEdited)).stores.steam.primed, true);

  for (const bad of ['', 'garbage', '[]', '"str"', 'null',
    '{"stores":{"steam":{"ids":["a b","../../etc/passwd"]}}}']) {
    const parsed = Model.parseSeen(bad);
    assert.equal(parsed.primed, false);
    for (const store of Model.STORES) {
      assert.ok(parsed.stores[store].ids.every(id => Model.scrubId(id) === id),
        `unsafe id survived: ${bad}`);
    }
  }
});

test('the widget publishes the same IPC target the notification calls', async () => {
  const widget = readFileSync(new URL('BarWidget.qml', root), 'utf8');
  assert.ok(widget.includes('ipcTarget: Model.IPC_TARGET'),
    'BarWidget.qml hardcodes its own ipcTarget instead of sharing Model.IPC_TARGET');
  assert.ok(Model.IPC_TARGET.length > 0, 'the IPC target is empty');
});

const actionsOf = (argv) => {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--action') continue;
    let j = i + 1;
    while (j < argv.length && argv[j] !== '--action') j++;
    out.push(argv.slice(i + 1, j));
    i = j - 1;
  }
  return out;
};

test('notification args route every action through the widget over IPC', () => {
  const alerts = [{ id: 'a', title: '<b>Bold</b> Game', url: 'https://evil.test/x' }];
  const argv = Model.notificationArgs('steam', alerts);
  assert.equal(argv[0], 'omarchy-notification-send');
  assert.ok(!argv.includes('<'), 'markup survived into the notification');
  assert.ok(!argv.includes('--exec'), '--action replaces --exec; the two cannot be combined');

  // No URL rides in the notification at all now, not even an allowlisted one:
  // the widget resolves the store page from the store + id.
  assert.ok(!argv.some((a) => a.includes('https://') || a.includes('evil.test')),
    'a URL reached the notification argv');
  assert.ok(!argv.includes('xdg-open'), 'the notification must not launch a browser directly');

  // Three actions: Launch (also the card click), Open Game Store, Mark as seen.
  assert.deepEqual(actionsOf(argv), [
    ['View All', 'omarchy-shell', '-q', Model.IPC_TARGET, 'open'],
    ['Open Game Store', 'omarchy-shell', '-q', Model.IPC_TARGET, 'openGame', 'steam', 'a'],
    ['Mark as seen', 'omarchy-shell', '-q', Model.IPC_TARGET, 'markSeen', 'steam', 'a'],
  ]);

  // A bundled summary keeps only the panel action: there is no single game to
  // open or mark.
  const many = Model.notificationArgs('epic',
    Array.from({ length: 7 }, (_, i) => ({ id: 'g' + i, title: 'G' + i, url: '' })));
  assert.deepEqual(actionsOf(many), [
    ['View All', 'omarchy-shell', '-q', Model.IPC_TARGET, 'open'],
  ]);
  // The body is the positional just before the first --action.
  const body = many[many.indexOf('--action') - 1];
  assert.ok(body.includes('and 3 more'), `long list should summarise, got: ${body}`);

  // An id that cannot survive the scrub never reaches the IPC argv.
  const badId = Model.notificationArgs('steam', [{ id: 'a b', title: 'X', url: '' }]);
  assert.equal(actionsOf(badId).length, 1, 'an unusable game id must not reach the IPC argv');

  // The headline occupies an option position, so leading dashes must go.
  const flagged = Model.notificationArgs('steam',
    [{ id: 'a', title: '--exec', url: '' }]);
  const headline = flagged[flagged.indexOf('-t') + 2];
  assert.ok(!headline.startsWith('-'), `headline still looks like a flag: ${headline}`);

  assert.equal(Model.notificationArgs('steam', []), null);
});

test('the per-store notification cap normalises safely', () => {
  // Absent or unusable values fall back to the default of 3.
  assert.equal(Model.normalizeMaxStoreNotifications(undefined), 3);
  assert.equal(Model.normalizeMaxStoreNotifications(null), 3);
  assert.equal(Model.normalizeMaxStoreNotifications(''), 3);
  assert.equal(Model.normalizeMaxStoreNotifications('nope'), 3);
  // A usable cap is kept; 1 or more bundles above that count.
  assert.equal(Model.normalizeMaxStoreNotifications(3), 3);
  assert.equal(Model.normalizeMaxStoreNotifications(1), 1);
  // Zero or negative means no cap; the top of the range is 20.
  assert.equal(Model.normalizeMaxStoreNotifications(0), 0);
  assert.equal(Model.normalizeMaxStoreNotifications(-2), 0);
  assert.equal(Model.normalizeMaxStoreNotifications(20), 20);
  assert.equal(Model.normalizeMaxStoreNotifications(21), Model.NOTIFY_BUNDLE_MAX);
  assert.equal(Model.normalizeMaxStoreNotifications(999), Model.NOTIFY_BUNDLE_MAX);
  assert.equal(Model.NOTIFY_BUNDLE_MAX, 20);
});

test('a store row says only why it failed, and nothing otherwise', () => {
  const errors = { gog: { message: 'Could not reach GOG' } };
  assert.equal(Model.storeErrorLabel('gog', errors), 'Could not reach GOG');
  // A healthy empty store and a store with games both say nothing at all.
  assert.equal(Model.storeErrorLabel('gog', {}), '');
  assert.equal(Model.storeErrorLabel('steam', {}), '');
  assert.equal(Model.storeErrorLabel('epic', undefined), '');
  // An empty error entry produces no label.
  assert.equal(Model.storeErrorLabel('gog', { gog: { message: '' } }), '');
});

test('status copy reflects only the enabled stores', () => {
  const all = { steam: true, epic: true, gog: true };
  const games = { steam: { games: [{ id: 'a' }, { id: 'b' }] }, epic: { games: [] }, gog: { games: [] } };
  assert.equal(Model.statusTitle(games, all, false), '2 games free to keep');
  assert.equal(Model.statusTitle(games, { steam: true, epic: false, gog: false }, false),
    '2 games free to keep');
  assert.equal(Model.totalGames(games), 2);
  assert.equal(Model.statusTitle(games, { steam: false, epic: false, gog: false }, false),
    'No stores watched');
  assert.equal(Model.activeStores(all).length, 3);
});

test('freshness labels cross the stale threshold', () => {
  const now = 1000000000;
  const staleAt = Model.staleAfterMs(90);
  assert.equal(Model.freshnessLabel(0, now, false, staleAt), 'Not checked yet');
  assert.equal(Model.freshnessLabel(now, now, false, staleAt), 'Updated just now');
  assert.equal(Model.freshnessLabel(now - 60000, now, false, staleAt), 'Updated 1m ago');
  assert.equal(Model.freshnessLabel(now - staleAt, now, false, staleAt).startsWith('Stale'), true);
  // One tick short of the threshold is still fresh.
  assert.equal(Model.freshnessLabel(now - staleAt + 1, now, false, staleAt).startsWith('Stale'), false);
});

test('stale tracks the refresh interval instead of a fixed constant', () => {
  // The point of deriving it: at every interval, stale means "we may have
  // missed something", not "more than four hours have passed".
  for (const minutes of [30, 90, 180, 720]) {
    const expected = minutes * Model.STALE_MULTIPLIER * 60 * 1000;
    assert.equal(Model.staleAfterMs(minutes), expected,
      `stale should be ${Model.STALE_MULTIPLIER}x of a ${minutes} minute interval`);
    // Always later than one poll, so a single missed cycle does not read stale.
    assert.ok(expected > minutes * 60 * 1000, `${minutes}: stale must exceed one interval`);
  }
  // An out-of-range interval is normalised first, so it cannot produce a stale
  // threshold that disagrees with the settings slider.
  assert.equal(Model.staleAfterMs(0), Model.staleAfterMs(Model.normalizeRefreshMinutes(0)));
  assert.equal(Model.staleAfterMs('nonsense'), Model.staleAfterMs(90));
});

test('settings are normalised into safe ranges', () => {
  assert.equal(Model.normalizeRefreshMinutes(90), 90);
  assert.equal(Model.normalizeRefreshMinutes(0), 30);
  assert.equal(Model.normalizeRefreshMinutes(99999), 720);
  assert.equal(Model.normalizeRefreshMinutes('nonsense'), 90);
  assert.equal(Model.normalizeCountry(' de '), 'DE');
  assert.equal(Model.normalizeCountry('USA'), '', 'a two-letter code is required');
  assert.equal(Model.normalizeCountry('d3'), '');

  const on = Model.enabled({ steamEnabled: false });
  assert.equal(on.steam, false);
  assert.equal(on.epic, true, 'an absent setting keeps its default');
  assert.equal(Model.enabled(undefined).gog, true);
  // Amazon is the one store that costs a browser render, so it ships off.
  assert.equal(on.amazon, false, 'Amazon must default to off');
  assert.equal(Model.enabled({ amazonEnabled: true }).amazon, true);
  assert.equal(Model.notifyFor({}).amazon, true);
});

test('the shared country setting keeps reading the pre-Epic key', () => {
  assert.equal(Model.countrySetting({ country: 'de' }), 'DE');
  assert.equal(Model.countrySetting({ steamCountry: 'GB' }), 'GB');
  assert.equal(Model.countrySetting({ country: '', steamCountry: 'GB' }), '',
    'clearing the new key must not resurrect the old one');

  assert.deepEqual(Model.countryPatch({ steamCountry: 'de' }), { country: 'DE' });
  assert.equal(Model.countryPatch({}), null, 'nothing to migrate');
  assert.equal(Model.countryPatch({ country: '', steamCountry: 'DE' }), null);
  assert.equal(Model.countryPatch({ steamCountry: 'USA' }), null);
});

test('the country field takes two letters and drops the rest', () => {
  // ISO 3166-1 alpha-2 is two letters, so anything else is dropped where it
  // arrives rather than at commit time, where the whole entry would be lost.
  assert.equal(Model.countryInput('us'), 'US', 'the value is upper-cased');
  assert.equal(Model.countryInput(' de '), 'DE', 'stray spaces are dropped');
  assert.equal(Model.countryInput('d3'), 'D', 'a digit is not a letter');
  assert.equal(Model.countryInput('USA'), 'US', 'only two letters are kept');
  assert.equal(Model.countryInput('u'), 'U');
  assert.equal(Model.countryInput(''), '');
  assert.equal(Model.countryInput(null), '');
  assert.equal(Model.countryInput(undefined), '');
  assert.equal(Model.countryInput('12'), '', 'no letters means no value');
  // What the field ends up with must survive the commit check.
  assert.equal(Model.normalizeCountry(Model.countryInput(' de ')), 'DE');
});

test('Amazon Luna ships off by default in the manifest', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  assert.equal(manifest.barWidget.defaults.amazonEnabled, false,
    'Amazon must not be enabled by default');
  const entry = manifest.barWidget.schema.find(item => item.key === 'amazonEnabled');
  assert.ok(entry, 'amazonEnabled is missing from the settings schema');
  assert.equal(entry.defaultValue, false, 'the settings UI must start it off');
  assert.equal(Model.enabled({}).amazon, false,
    'the runtime fallback must match the manifest');
});

test('the panel headline is the plugin name and the count is a subtitle', () => {
  assert.equal(Model.heroTitle(), 'LOOT DROPS');
  const all = { steam: true, epic: true, gog: true };
  const four = { steam: { games: [{ id: 'a' }, { id: 'b' }] },
                 epic: { games: [{ id: 'c' }, { id: 'd' }] }, gog: { games: [] } };
  // The panel passes storesOn; heroDetail names only stores that are actually
  // contributing rows, so an enabled-but-empty store (GOG) is left out.
  assert.equal(Model.heroDetail(four, all), '4 free games · Steam, Epic');

  // Singular, and again the empty store is not named.
  const one = { steam: { games: [{ id: 'a' }] }, gog: { games: [] } };
  assert.equal(Model.heroDetail(one, all), '1 free game · Steam');

  // Every watched store empty: the stores are on, so this is not the
  // "turn a store on" message.
  assert.equal(Model.heroDetail({ steam: { games: [] }, gog: { games: [] } }, all),
    'Nothing free right now');
});

test('the store list names only the stores being watched', () => {
  // The subtitle uses short names because it is uppercased and letter-spaced;
  // the headers and notification headline keep the full ones.
  assert.equal(Model.storeList({ steam: true, epic: true, gog: true }),
    'Steam, Epic, GOG');
  assert.equal(Model.storeList({ steam: true, epic: false, gog: true }), 'Steam, GOG');
  assert.equal(Model.storeList({ steam: true, epic: true, gog: true, amazon: true }),
    'Steam, Epic, GOG, Amazon');
  assert.equal(Model.STORE_LABELS.epic, 'Epic Games', 'headers keep the full name');
  assert.equal(Model.STORE_LABELS.amazon, 'Amazon Luna');
  assert.equal(Model.STORE_SHORT.epic, 'Epic');
  assert.equal(Model.STORE_SHORT.amazon, 'Amazon');
  assert.equal(Model.storeList({ steam: true, epic: false, gog: false }), 'Steam');
  assert.equal(Model.storeList({ steam: false, epic: false, gog: false }), '');
  assert.equal(Model.storeList(null), '');
  // With nothing watched the headline must not read "...from " with no list.
  assert.equal(Model.heroDetail({ steam: { games: [{ id: 'a' }] } },
    { steam: false, epic: false, gog: false }), 'Turn on a store in Settings to start watching');
});

test('the bar icon is a private-use treasure chest that takes a theme colour', () => {
  const code = Model.BAR_ICON.codePointAt(0);
  // Two private-use planes: BMP U+E000-F8FF, and Plane 15 at U+F0000-FFFFD. The
  // Nerd Fonts Material Design block sits in the second.
  assert.ok((code >= 0xe000 && code <= 0xf8ff)
    || (code >= 0xf0000 && code <= 0xffffd),
    `BAR_ICON U+${code.toString(16)} is not private-use, so it could paint its
     own colour instead of the theme's`);
  // U+26A1 carries Emoji_Presentation=Yes and rendered yellow in every theme.
  assert.notEqual(code, 0x26a1);
  assert.equal(code, 0xf0726, 'the treasure chest mark moved between Nerd Fonts releases');
});

test('the new-game marker is a private-use coin that takes a theme colour', () => {
  const code = Model.NEW_GAME_GLYPH.codePointAt(0);
  // BMP private-use, like the bar icon: no emoji presentation, so it renders
  // monochrome and takes the accent the row gives it.
  assert.ok(code >= 0xe000 && code <= 0xf8ff,
    `NEW_GAME_GLYPH U+${code.toString(16)} is not private-use`);
  // Nerd Fonts 3.5.1: EDE8 is fa-coins. F51E, the old Font Awesome coins
  // position, is oct-stack there, which is why the mark moved.
  assert.equal(code, 0xede8, 'the coins mark is U+EDE8');
  assert.equal(Model.NEW_GAME_GLYPH.length, 1);
});

test('a game is marked seen one at a time, and siblings stay unseen', () => {
  const fresh = Model.emptySeen();
  const onOffer = { steam: { games: [{ id: 'a' }, { id: 'b' }] },
                    epic: { games: [{ id: 'c' }] }, gog: { games: [] } };

  // A first install shows the dot: nobody has looked yet.
  assert.deepEqual(Model.unseenIds(fresh, onOffer), ['a', 'b', 'c']);
  assert.equal(Model.hasUnseen(fresh, onOffer), true);

  // Acknowledging one game clears only that one.
  const one = Model.acknowledgeGame(fresh, 'steam', 'a');
  assert.deepEqual(Model.unseenIds(one, onOffer), ['b', 'c']);

  // Acknowledging the rest goes quiet, and marking again is a no-op.
  let all = Model.acknowledgeGame(one, 'steam', 'b');
  all = Model.acknowledgeGame(all, 'epic', 'c');
  assert.equal(Model.hasUnseen(all, onOffer), false);
  assert.deepEqual(Model.acknowledgedOf(Model.acknowledgeGame(all, 'steam', 'a'), 'steam'),
    ['a', 'b'], 'marking an already-seen game must not duplicate it');

  // A game arriving afterwards lights it again, and only for that game.
  const later = Object.assign({}, onOffer, {
    steam: { games: [{ id: 'a' }, { id: 'b' }, { id: 'NEW' }] },
  });
  assert.deepEqual(Model.unseenIds(all, later), ['NEW']);

  // A game leaving does not resurrect anything.
  const gone = { steam: { games: [{ id: 'a' }] }, epic: { games: [] }, gog: { games: [] } };
  assert.deepEqual(Model.unseenIds(all, gone), []);
});

test('a seen game can be forgotten again, toggling its marker back', () => {
  let state = Model.emptySeen();
  const onOffer = { steam: { games: [{ id: 'a' }, { id: 'b' }] } };
  state = Model.acknowledgeGame(state, 'steam', 'a');
  state = Model.acknowledgeGame(state, 'steam', 'b');
  assert.deepEqual(Model.unseenIds(state, onOffer), []);

  // Forgetting one brings only that one back.
  state = Model.forgetGame(state, 'steam', 'a');
  assert.deepEqual(Model.unseenIds(state, onOffer), ['a']);
  assert.deepEqual(Model.acknowledgedOf(state, 'steam'), ['b']);

  // Forgetting a game that is not acknowledged, or an unknown store, is a
  // no-op rather than a throw.
  assert.deepEqual(Model.acknowledgedOf(Model.forgetGame(state, 'steam', 'zzz'), 'steam'), ['b']);
  assert.deepEqual(Model.acknowledgedOf(Model.forgetGame(state, 'nope', 'b'), 'steam'), ['b']);
});

test('the unseen set is independent of the notification baseline', () => {
  // diffStore records ids for notification; acknowledgeGame records ids for
  // having looked. A game can be in the first and not the second, which is
  // exactly the case the dot exists for.
  let state = Model.diffStore(Model.emptySeen(), 'steam',
    [{ id: 'a', title: 'A' }], true, true).state;
  const offered = { steam: { games: [{ id: 'a' }] }, epic: { games: [] }, gog: { games: [] } };
  assert.equal(Model.hasUnseen(state, offered), true,
    'already announced is not the same as already seen');

  state = Model.acknowledgeGame(state, 'steam', 'a');
  assert.equal(Model.hasUnseen(state, offered), false);

  // A muted store is still unwatched, so it still reports unseen games.
  const muted = Model.diffStore(state, 'steam', [{ id: 'a' }, { id: 'z' }], true, false);
  const withZ = { steam: { games: [{ id: 'a' }, { id: 'z' }] }, epic: { games: [] }, gog: { games: [] } };
  assert.deepEqual(Model.unseenIds(muted.state, withZ), ['z']);
});

test('hiding seen games keeps order and counts only what is hidden', () => {
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const split = Model.splitSeenGames(games, ['b', 'd']);
  assert.deepEqual(split.shown.map(g => g.id), ['a', 'c'],
    'unseen games must keep their original order');
  assert.equal(split.hidden, 2);

  // Nothing seen, nothing hidden.
  assert.deepEqual(Model.splitSeenGames(games, []), { shown: games, hidden: 0 });
  // A seen game that is no longer on offer is not counted.
  assert.deepEqual(Model.splitSeenGames([{ id: 'a' }], ['b']).hidden, 0);
  // Junk and duplicates in the acknowledged list cannot hide or double-count.
  assert.deepEqual(Model.splitSeenGames(games, ['a b', '../../etc/passwd']).hidden, 0);
  assert.equal(Model.splitSeenGames(games, ['b', 'b']).hidden, 1);
  // A game without a usable id can never match a seen record.
  assert.deepEqual(Model.splitSeenGames([{ title: 'No id' }], ['a']),
    { shown: [{ title: 'No id' }], hidden: 0 });
  assert.deepEqual(Model.splitSeenGames(null, ['a']), { shown: [], hidden: 0 });

  assert.equal(Model.hiddenSeenLabel(0), '0 seen games hidden');
  assert.equal(Model.hiddenSeenLabel(1), '1 seen game hidden');
  assert.equal(Model.hiddenSeenLabel(6), '6 seen games hidden');
  assert.equal(Model.hiddenSeenLabel('nonsense'), '0 seen games hidden');
});

test('acknowledged ids survive a round trip in FIFO order and ignore junk', () => {
  let state = Model.acknowledgeGame(Model.emptySeen(), 'steam', '405640');
  state = Model.acknowledgeGame(state, 'steam', '2990600');
  const round = Model.parseSeen(Model.serializeSeen(state));
  assert.deepEqual(Model.acknowledgedOf(round, 'steam'), ['405640', '2990600']);

  // An unusable id and an unknown store change nothing, keeping FIFO order.
  assert.deepEqual(Model.acknowledgedOf(Model.acknowledgeGame(state, 'steam', 'a b'), 'steam'),
    ['405640', '2990600'], 'a non-id must not enter the acknowledged set');
  assert.deepEqual(Model.acknowledgedOf(Model.acknowledgeGame(state, 'nope', 'x'), 'steam'),
    ['405640', '2990600'], 'an unknown store must not be acknowledged');

  // A corrupt or hostile file cannot inject ids that were never acknowledged.
  for (const bad of ['', 'garbage', '[]', 'null',
    '{"stores":{"steam":{"acknowledged":["a b","../../etc/passwd",""]}}}']) {
    const parsed = Model.parseSeen(bad);
    for (const store of Model.STORES) {
      assert.ok(Model.acknowledgedOf(parsed, store)
        .every(id => Model.scrubId(id) === id), `unsafe id survived: ${bad}`);
    }
  }

  // A store that has never been acknowledged reports nothing seen.
  assert.deepEqual(Model.acknowledgedOf(Model.emptySeen(), 'gog'), []);
});

test('every store has a header mark, and the real logos are private-use', () => {
  // Steam, GOG and Amazon use the Material Design and Font Awesome marks in
  // Nerd Fonts 3.5.1. All are private-use codepoints, so they render
  // monochrome and take the theme colour; an emoji-presentation codepoint here
  // would paint its own colour instead.
  const steam = Model.STORE_GLYPHS.steam.codePointAt(0);
  const gog = Model.STORE_GLYPHS.gog.codePointAt(0);
  const amazon = Model.STORE_GLYPHS.amazon.codePointAt(0);
  // Two private-use planes: BMP U+E000-F8FF, and Plane 15 at U+F0000-FFFFD.
  // The Nerd Fonts Material Design block sits in the second of these.
  const privateUse = c => (c >= 0xe000 && c <= 0xf8ff)
    || (c >= 0xf0000 && c <= 0xffffd);
  for (const [name, code] of [['steam', steam], ['gog', gog], ['amazon', amazon]]) {
    assert.ok(privateUse(code),
      `the ${name} mark U+${code.toString(16)} is not private-use`);
  }
  assert.equal(steam, 0xf04d3, 'the steam mark moved between Nerd Fonts releases');
  assert.equal(gog, 0xf0ba1, 'the gog mark moved between Nerd Fonts releases');
  assert.equal(amazon, 0xf270, 'the amazon mark moved between Nerd Fonts releases');

  // Nerd Fonts ships no Epic mark, so Epic is drawn from a bundled monochrome
  // logo. The widget must load it, and it must be a real SVG, not a stub.
  assert.equal(Model.STORE_GLYPHS.epic, undefined,
    'Epic should use the bundled logo, not a glyph');
  const logo = readFileSync(new URL('assets/epic.svg', root), 'utf8');
  assert.match(logo, /<svg[\s\S]*<path[^>]*d="[^"]{50,}"/,
    'the Epic logo is missing or empty');
  const widget = readFileSync(new URL('BarWidget.qml', root), 'utf8');
  assert.ok(widget.includes('assets/epic.svg'), 'BarWidget does not load the Epic logo');

  // No glyph store may be left without a mark.
  for (const store of ['steam', 'gog', 'amazon']) {
    const mark = Model.STORE_GLYPHS[store];
    assert.equal(typeof mark, 'string', `${store} has no mark`);
    assert.ok(mark.length > 0, `${store} has an empty mark`);
  }
});

test('the hourglass is a private-use mark, pinned to its Nerd Fonts codepoint', () => {
  const code = Model.HOURGLASS_GLYPH.codePointAt(0);
  assert.ok(code >= 0xe000 && code <= 0xf8ff,
    `the hourglass U+${code.toString(16)} is not private-use`);
  assert.equal(code, 0xf253, 'the hourglass moved between Nerd Fonts releases');
});

test('ending soon is a one-day window that survives an elapsed end date', () => {
  const now = Date.parse('2026-10-16T12:00:00Z');
  const iso = hours => new Date(now + hours * 3600 * 1000).toISOString();

  assert.equal(Model.endingSoon(iso(48), now), false, 'two days out is not soon');
  assert.equal(Model.endingSoon(iso(24.5), now), false, 'just beyond the window');
  assert.equal(Model.endingSoon(iso(24), now), true, 'exactly one day counts');
  assert.equal(Model.endingSoon(iso(1), now), true, 'within the window');
  // The whole point of the unbounded check: a lapsed giveaway keeps its mark
  // until a refresh drops the row or moves the date back out.
  assert.equal(Model.endingSoon(iso(-48), now), true, 'an elapsed end date stays marked');

  // Unknown or malformed dates must not mark a row, so those rows read as before.
  for (const bad of ['', 'not a date', null, undefined]) {
    assert.equal(Model.endingSoon(bad, now), false, `marked on a bad date: ${bad}`);
  }
});
test('contributing stores and ending-soon copy', () => {
  assert.deepEqual(Model.contributing({ steam: true, epic: false },
    { steam: { games: [{ id: 'a' }] }, epic: { games: [{ id: 'b' }] } }),
    { steam: true, epic: false, gog: false, amazon: false });
  assert.equal(Model.tooltipDetail({ steam: { games: [1, 2] }, epic: { games: [1] } },
    { steam: true, epic: true }), 'Steam 2 \u00B7 Epic 1');
  assert.equal(Model.endsInLabel(new Date(Date.now() + 6 * 3600 * 1000).toISOString(), Date.now()), 'Ends in 6h');
  assert.equal(Model.endsInLabel('2020-01-01T00:00:00Z', Date.now()), 'Ended');
  assert.equal(Model.hiddenSeenLabel(4, 1), '4 seen games hidden \u00B7 1 ending soon');
});

test('acknowledged list preserves FIFO eviction across serialize/parse and matches seen-state cap', () => {
  assert.equal(Model.MAX_SEEN_BYTES, 65536);

  // Fill to MAX_SEEN_IDS in reverse-lexicographical order so sorting would have
  // evicted the newest entries instead of the oldest ones.
  let state = Model.emptySeen();
  for (let i = 0; i < Model.MAX_SEEN_IDS; i++) {
    const id = `id-${String(1000 - i).padStart(4, '0')}`;
    state = Model.acknowledgeGame(state, 'steam', id);
  }
  state = Model.parseSeen(Model.serializeSeen(state));
  state = Model.acknowledgeGame(state, 'steam', 'id-newest');
  const ids = Model.acknowledgedOf(state, 'steam');
  assert.equal(ids.length, Model.MAX_SEEN_IDS);
  assert.equal(ids[0], 'id-0999', 'oldest id (id-1000) should be evicted first');
  assert.equal(ids[ids.length - 1], 'id-newest', 'newest id must survive at tail');
});

test('Steam parser supports bundles and packages alongside apps, and steamClientUrl is app-only', () => {
  const html = [
    '<a class="search_result_row" data-ds-appid="12345" href="https://evil.example/x"><span class="title">App Game</span></a>',
    '<a class="search_result_row" data-ds-bundleid="6789" href="https://evil.example/y"><span class="title">Free Bundle</span></a>',
    '<a class="search_result_row" data-ds-packageid="54321" href="https://evil.example/z"><span class="title">Free Sub</span></a>',
    '<a class="search_result_row" data-ds-appid="111" data-ds-bundleid="222"><span class="title">App Wins</span></a>',
  ].join('');
  const parsed = Model.parseSteam(JSON.stringify({ results_html: html }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.games.length, 4);
  assert.deepEqual(parsed.games[0], {
    store: 'steam', id: '12345', title: 'App Game', url: 'https://store.steampowered.com/app/12345/',
  });
  assert.deepEqual(parsed.games[1], {
    store: 'steam', id: 'bundle-6789', title: 'Free Bundle', url: 'https://store.steampowered.com/bundle/6789/',
  });
  assert.deepEqual(parsed.games[2], {
    store: 'steam', id: 'sub-54321', title: 'Free Sub', url: 'https://store.steampowered.com/sub/54321/',
  });
  assert.equal(parsed.games[3].url, 'https://store.steampowered.com/app/111/');

  assert.equal(Model.steamClientUrl(parsed.games[0]), 'steam://store/12345');
  assert.equal(Model.steamClientUrl(parsed.games[1]), '');
  assert.equal(Model.steamClientUrl(parsed.games[2]), '');
  assert.equal(Model.steamClientUrl({ store: 'epic', id: '12345' }), '');
  assert.equal(Model.steamClientUrl({ store: 'steam', id: '123/evil' }), '');
});

test('httpResultAction classifies exit codes, HTTP status codes, and missing renderer', () => {
  const missingRenderer = Model.httpResultAction('amazon', 127, '');
  assert.equal(missingRenderer.ok, false);
  assert.equal(missingRenderer.retryable, false);
  assert.match(missingRenderer.error, /Chromium-based browser/);

  const netErr = Model.httpResultAction('steam', 7, '');
  assert.equal(netErr.ok, false);
  assert.equal(netErr.retryable, true);
  assert.equal(netErr.error, 'Could not reach Steam');

  const gog404 = Model.httpResultAction('gog', 0, '{"message":"Not Found"}\n404');
  assert.equal(gog404.ok, false);
  assert.equal(gog404.retryable, true);
  assert.equal(gog404.error, 'Could not reach GOG');

  const steam404 = Model.httpResultAction('steam', 0, 'not found\n404');
  assert.equal(steam404.ok, false);
  assert.equal(steam404.retryable, true);
  assert.equal(steam404.error, 'Could not reach Steam');

  const epic503 = Model.httpResultAction('epic', 0, 'Service Unavailable\n503');
  assert.equal(epic503.ok, false);
  assert.equal(epic503.retryable, true);
  assert.equal(epic503.error, 'Could not reach Epic Games');

  const ok = Model.httpResultAction('steam', 0, '{"results_html":""}\n200');
  assert.equal(ok.ok, true);
  assert.equal(ok.empty, false);
  assert.equal(ok.body, '{"results_html":""}');

  const amazonOk = Model.httpResultAction('amazon', 0, '<html>ok</html>');
  assert.equal(amazonOk.ok, true);
  assert.equal(amazonOk.body, '<html>ok</html>');
});

test('renderer candidates are fixed absolute Chromium-family paths with Chrome first', () => {
  const list = Model.RENDERER_CANDIDATES;
  assert.ok(Array.isArray(list) && list.length > 0);
  assert.equal(new Set(list).size, list.length, 'candidates must not repeat');
  for (const path of list) {
    assert.match(path, /^\/usr\/bin\/[a-z0-9-]+$/, `candidate must be an absolute /usr/bin path: ${path}`);
  }
  assert.equal(list[0], '/usr/bin/google-chrome-stable');
  assert.ok(list.includes('/usr/bin/chromium'));
  assert.ok(list.includes('/usr/bin/brave'));
  assert.ok(list.includes('/usr/bin/microsoft-edge-stable'));
  for (const path of list) {
    assert.ok(!/firefox|zen|ladybird/i.test(path), `Firefox-family browsers cannot --dump-dom: ${path}`);
  }
});

test('Epic parser strips /home productSlug, guards empty slugs/titles, tags add-ons, and collects upcoming offers', () => {
  const day = 24 * 60 * 60 * 1000;
  const at = days => new Date(Date.now() + days * day).toISOString();
  const payload = {
    data: {
      Catalog: {
        searchStore: {
          elements: [
            {
              id: 'game-home',
              title: 'Celeste',
              offerType: 'BASE_GAME',
              productSlug: 'celeste/home',
              promotions: {
                promotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(-1),
                    endDate: at(5),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
            {
              id: 'game-noslug',
              title: 'Mystery Offer',
              offerType: 'ADD_ON',
              productSlug: '',
              urlSlug: '',
              promotions: {
                promotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(-1),
                    endDate: at(4),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
            {
              id: 'game-notitle',
              title: '   ',
              offerType: 'BASE_GAME',
              productSlug: 'blank',
              promotions: {
                promotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(-1),
                    endDate: at(4),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
            {
              id: 'game-upcoming',
              title: 'Next Week Gem',
              offerType: 'BASE_GAME',
              productSlug: 'next-week-gem/home',
              promotions: {
                promotionalOffers: [],
                upcomingPromotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(3),
                    endDate: at(10),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
          ],
        },
        upcoming: {
          elements: [
            {
              id: 'game-home',
              title: 'Celeste',
              offerType: 'BASE_GAME',
              productSlug: 'celeste/home',
              promotions: {
                upcomingPromotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(5),
                    endDate: at(12),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
            {
              id: 'game-upcoming-pool',
              title: 'Strange Antiquities',
              offerType: 'BASE_GAME',
              catalogNs: { mappings: [{ pageSlug: 'strange-antiquities-e37660', pageType: 'productHome' }] },
              promotions: {
                upcomingPromotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(6),
                    endDate: at(13),
                    discountSetting: { discountPercentage: 0 },
                  }],
                }],
              },
            },
            {
              id: 'game-upcoming-paid',
              title: 'Paid Sale Only',
              offerType: 'BASE_GAME',
              productSlug: 'paid-sale',
              promotions: {
                upcomingPromotionalOffers: [{
                  promotionalOffers: [{
                    startDate: at(6),
                    endDate: at(13),
                    discountSetting: { discountPercentage: 40 },
                  }],
                }],
              },
            },
          ],
        },
      },
    },
  };

  assert.match(JSON.parse(Model.epicQuery('US')).query, /upcoming:searchStore\([^)]*category:"freegames"/);
  const parsed = Model.parseEpic(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.games.length, 2);
  assert.equal(parsed.games[0].url, 'https://store.epicgames.com/p/celeste');
  assert.equal(parsed.games[0].isAddOn, false);
  assert.equal(parsed.games[1].url, '', 'missing slug must yield empty url instead of /p/');
  assert.equal(parsed.games[1].isAddOn, true);
  assert.equal(parsed.games[1].offerType, 'ADD_ON');

  assert.equal(Model.filterEpicAddOns(parsed.games, false).length, 2);
  assert.deepEqual(Model.filterEpicAddOns(parsed.games, true).map(g => g.id), ['game-home']);

  assert.equal(parsed.upcoming.length, 2, 'upcoming must include Catalog.upcoming zero-discount offers and dedupe live games');
  assert.equal(parsed.upcoming[0].id, 'game-upcoming');
  assert.equal(parsed.upcoming[0].url, 'https://store.epicgames.com/p/next-week-gem');
  assert.equal(parsed.upcoming[0].upcoming, true);
  assert.ok(parsed.upcoming[0].startsAt);
  assert.equal(parsed.upcoming[1].id, 'game-upcoming-pool');
  assert.equal(parsed.upcoming[1].url, 'https://store.epicgames.com/p/strange-antiquities-e37660');
});

test('epicAssemblyResult distinguishes PC vs Mobile vs mixed partial failures and carries upcoming', () => {
  const pcGame = { store: 'epic', id: 'pc1', title: 'PC Game', url: '' };
  const mobGame = { store: 'epic', platform: 'android', id: 'mob1', title: 'Mob Game', url: '' };
  const up = [{ store: 'epic', id: 'up1', title: 'Upcoming', upcoming: true }];

  const pcFailed = Model.epicAssemblyResult({
    expected: 2, failed: 1, failedParts: { pc: true, android: false, ios: false },
    pc: [], android: [mobGame], ios: null, upcoming: [],
  });
  assert.equal(pcFailed.mode, 'partial');
  assert.equal(pcFailed.errorLabel, 'Could not reach Epic PC');
  assert.equal(pcFailed.games.length, 1);

  const mobFailed = Model.epicAssemblyResult({
    expected: 2, failed: 1, failedParts: { pc: false, android: true, ios: false },
    pc: [pcGame], android: [], ios: null, upcoming: up,
  });
  assert.equal(mobFailed.mode, 'partial');
  assert.equal(mobFailed.errorLabel, 'Could not reach Epic Mobile');
  assert.deepEqual(mobFailed.upcoming, up);

  const mixedFailed = Model.epicAssemblyResult({
    expected: 3, failed: 2, failedParts: { pc: true, android: true, ios: false },
    pc: [], android: [], ios: [mobGame], upcoming: [],
  });
  assert.equal(mixedFailed.mode, 'partial');
  assert.equal(mixedFailed.errorLabel, 'Could not reach some Epic feeds');

  const allFailed = Model.epicAssemblyResult({
    expected: 2, failed: 2, failedParts: { pc: true, android: true, ios: false },
    pc: [], android: [], ios: null, upcoming: up,
  });
  assert.equal(allFailed.mode, 'fail');
  assert.equal(allFailed.errorLabel, 'Could not reach Epic');
  assert.deepEqual(allFailed.upcoming, []);
});

test('Amazon redemption badges infer storefront from claim slugs', () => {
  assert.equal(Model.amazonRedeemFromSlug('doom-eternal-gog'), 'gog');
  assert.equal(Model.amazonRedeemFromSlug('control-epic'), 'epic');
  assert.equal(Model.amazonRedeemFromSlug('control-egs'), 'epic');
  assert.equal(Model.amazonRedeemFromSlug('tomb-raider-aga'), 'amazon');
  assert.equal(Model.amazonRedeemFromSlug('minecraft-microsoft'), 'microsoft');
  assert.equal(Model.amazonRedeemFromSlug('puzzle-legacy'), 'legacy');
  assert.equal(Model.amazonRedeemFromSlug('star-wars-ea'), 'ea');
  assert.equal(Model.amazonRedeemFromSlug('assassins-ubisoft'), 'ubisoft');
  assert.equal(Model.amazonRedeemFromSlug('plain-game'), '');
  assert.equal(Model.redeemLabel('gog'), 'GOG');
  assert.equal(Model.redeemLabel('microsoft'), 'MS');
  assert.equal(Model.redeemLabel('unknown'), '');

  const html = '<div data-a-target="offer-list-FGWP_FULL">'
    + '<a data-a-target="learn-more-card" href="/claims/bioshock-gog/dp/amzn1.pg.item.abc123">'
    + '<h3 title="BioShock">BioShock</h3></a></div>';
  const parsed = Model.parseAmazon(html);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.games[0].redeem, 'gog');
});

test('acknowledgeAll marks all listed games across stores without duplicates', () => {
  const perStore = {
    steam: { games: [{ id: '100' }, { id: '200' }] },
    epic: { games: [{ id: 'ep-1' }] },
    gog: { games: [] },
    amazon: { games: [{ id: 'amz-1' }] },
  };
  let state = Model.acknowledgeGame(Model.emptySeen(), 'steam', '100');
  state = Model.acknowledgeAll(state, perStore);
  assert.deepEqual(Model.acknowledgedOf(state, 'steam'), ['100', '200']);
  assert.deepEqual(Model.acknowledgedOf(state, 'epic'), ['ep-1']);
  assert.deepEqual(Model.acknowledgedOf(state, 'amazon'), ['amz-1']);
  assert.equal(Model.hasUnseen(state, perStore), false);
});

test('endingSoonReminders fires once per unseen expiring game and persists reminded ids', () => {
  const now = Date.parse('2026-10-16T12:00:00Z');
  const iso = hours => new Date(now + hours * 3600 * 1000).toISOString();
  const perStore = {
    steam: { games: [] },
    epic: {
      games: [
        { store: 'epic', id: 'soon-unseen', title: 'Urgent Game', url: 'https://store.epicgames.com/p/urgent', endsAt: iso(6) },
        { store: 'epic', id: 'soon-seen', title: 'Already Seen', url: '', endsAt: iso(6) },
        { store: 'epic', id: 'later', title: 'Next Week', url: '', endsAt: iso(72) },
        { store: 'epic', id: 'expired', title: 'Already Ended', url: '', endsAt: iso(-1) },
      ],
    },
    gog: {
      games: [
        { store: 'gog', id: 'muted-gog', title: 'Muted Store', url: '', endsAt: iso(4) },
      ],
    },
    amazon: { games: [] },
  };
  const storesOn = { steam: true, epic: true, gog: true, amazon: false };
  const notifyOn = { steam: true, epic: true, gog: false, amazon: true };
  let state = Model.acknowledgeGame(Model.emptySeen(), 'epic', 'soon-seen');

  // Off by default: no reminders when remindEnabled is false.
  const disabled = Model.endingSoonReminders(state, perStore, storesOn, notifyOn, false, now);
  assert.equal(disabled.changed, false);
  assert.deepEqual(disabled.alertsByStore, {});

  // First pass fires only for soon-unseen on epic (gog is muted, soon-seen is acknowledged,
  // later is >24h away, expired is already past).
  const first = Model.endingSoonReminders(state, perStore, storesOn, notifyOn, true, now);
  assert.equal(first.changed, true);
  assert.deepEqual(Object.keys(first.alertsByStore), ['epic']);
  assert.deepEqual(first.alertsByStore.epic.map(g => g.id), ['soon-unseen']);
  assert.deepEqual(Model.remindedOf(first.state, 'epic'), ['soon-unseen']);

  // Notification args format single reminder with countdown and IPC actions.
  const argv = Model.endingSoonNotificationArgs('epic', first.alertsByStore.epic, now);
  assert.ok(argv.includes('Ending Soon on Epic Games'));
  assert.ok(argv.some(a => a.includes('Urgent Game') && a.includes('Ends in 6h')));
  assert.ok(argv.includes('openGame'));
  assert.ok(argv.includes('markSeen'));

  // Survives serialize/parse round trip and does not re-fire on a second pass.
  const reloaded = Model.parseSeen(Model.serializeSeen(first.state));
  assert.deepEqual(Model.remindedOf(reloaded, 'epic'), ['soon-unseen']);
  const second = Model.endingSoonReminders(reloaded, perStore, storesOn, notifyOn, true, now);
  assert.equal(second.changed, false);
  assert.deepEqual(second.alertsByStore, {});
});

test('shortTimeLeft, startsInLabel, and shortStartsIn format compact row copy', () => {
  const now = Date.parse('2026-10-16T12:00:00Z');
  const iso = hours => new Date(now + hours * 3600 * 1000).toISOString();

  assert.equal(Model.shortTimeLeft(iso(6), now), '6h');
  assert.equal(Model.shortTimeLeft(iso(72), now), '3d');
  assert.equal(Model.shortTimeLeft(iso(-1), now), 'Ended');
  assert.equal(Model.shortTimeLeft('', now), '');

  assert.equal(Model.startsInLabel(iso(48), now), 'Free in 2d');
  assert.equal(Model.startsInLabel(iso(-1), now), 'Starting soon');
  assert.equal(Model.startsInLabel('', now), 'Upcoming');

  assert.equal(Model.shortStartsIn(iso(48), now), 'in 2d');
  assert.equal(Model.shortStartsIn(iso(-1), now), 'Soon');
  assert.equal(Model.shortStartsIn('', now), 'Soon');
});

test('new opt-in manifest settings default to false', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  const defaults = manifest.barWidget.defaults;
  const schemaByKey = Object.fromEntries(manifest.barWidget.schema.map(entry => [entry.key, entry]));
  for (const key of ['endingSoonNotify', 'steamUseClient', 'epicHideAddOns', 'epicShowUpcoming']) {
    assert.equal(defaults[key], false, `${key} barWidget.defaults must be false`);
    assert.equal(schemaByKey[key]?.defaultValue, false, `${key} schema defaultValue must be false`);
  }
});

