// node --test limits.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './limits.js';
import { burn, WEEK_MS } from './pace.js';

const H = 3_600_000, DAY = 86_400_000;
const resets = new Date(2026, 10, 29, 6, 0).getTime(); // Sunday 06:00
const now = new Date(2026, 10, 25, 11, 0).getTime(); // Wednesday 11:00

test('the cache file: the highest of the reading, the peak and the samples of the same window', () => {
  const iso = new Date(resets).toISOString();
  const c = (o) => JSON.stringify({ fiveHour: null, fiveHourResets: null, sevenDay: 50, sevenDayResets: iso, ...o });
  assert.equal(L.fromCache(c({})).pct, 50);
  assert.equal(L.fromCache(c({ week: { resets: iso, peak: 61, samples: [[now, 58]] } })).pct, 61);
  assert.equal(L.fromCache(c({ week: { resets: iso, peak: 52, samples: [[now, 63]] } })).pct, 63);
  assert.equal(L.fromCache(c({ week: { resets: new Date(resets - 7 * DAY).toISOString(), peak: 90, samples: [[now, 95]] } })).pct, 50);
  // A statusline that keeps each session's last reading: its peak is the reading, a reset's too.
  assert.equal(L.fromCache(c({ sevenDay: 96, week: { resets: iso, peak: 71, samples: [[now, 71]], seen: { a: [71, now] } } })).pct, 71);
  assert.deepEqual(L.fromCache(c({ fiveHour: 12, fiveHourResets: iso })).fiveHour, { pct: 12, resets });
  assert.equal(L.fromCache('{'), null);
  assert.equal(L.fromCache('{"sevenDay":null}'), null);
});

test('Codex in the widget: the newest line that is no copy, of the account\'s limit', () => {
  const line = (iso, pct, extra = {}) => JSON.stringify({ timestamp: iso, type: 'event_msg', payload: { type: 'token_count', rate_limits: { primary: { used_percent: pct, window_minutes: 10080, resets_at: resets / 1000 }, secondary: null, limit_id: 'codex', ...extra } } });
  const text = [
    line('2026-11-25T09:00:00.000Z', 20),
    line('2026-11-25T09:05:00.000Z', 21),
    line('2026-11-25T09:06:00.000Z', 9, { limit_id: 'codex_bengalfox', limit_name: 'GPT-5.3-Codex-Spark' }), // Spark's own
    line('2026-11-25T09:07:00.000Z', 31), line('2026-11-25T09:07:00.000Z', 32), // a copied history
  ].join('\n');
  assert.equal(L.codexLast(text).week.pct, 21);
  assert.equal(L.codexLast(''), null);
});

test('Codex in the widget: a lower reading is held, and believed ten minutes on', () => {
  const r = (pct) => ({ pct, resets });
  const M = 60_000;
  let keep = null;
  const pick = (file, snap) => { const x = L.codexPick(file, snap, keep); keep = x.keep; return x.r?.pct ?? null; };
  const snap = { at: now - 60 * M, r: r(60) };
  assert.equal(pick({ at: now, r: r(61) }, snap), 61);
  assert.equal(pick({ at: now, r: r(59) }, snap), 60); // a point under: noise
  assert.equal(pick({ at: now, r: r(10) }, snap), 60); // held
  assert.equal(pick({ at: now + 5 * M, r: r(11) }, snap), 60); // five minutes on
  assert.equal(pick({ at: now + 6 * M, r: r(60) }, snap), 60); // a reading near it lets it go
  assert.equal(pick({ at: now + 7 * M, r: r(10) }, snap), 60); // held again
  assert.equal(pick({ at: now + 17 * M, r: r(12) }, snap), 12); // ten minutes on: a reset
  assert.equal(pick(null, snap), null); // the dialog's, from before it, no longer counts
  assert.equal(pick({ at: now + 18 * M, r: r(12) }, { at: now + 18 * M, r: r(13) }), 13);
  // Three points under is no noise: held, then believed ten minutes on.
  keep = null;
  assert.equal(pick({ at: now, r: r(57) }, snap), 60);
  assert.equal(pick({ at: now + 10 * M, r: r(56) }, snap), 56);
  // Another window: the newer, at once.
  keep = null;
  assert.equal(pick({ at: now, r: { pct: 2, resets: resets + 7 * DAY } }, snap), 2);
});

test('Claude and Codex each get the forecast for their own weekly ruler', () => {
  for (const name of ['Claude', 'Codex']) {
    const forecast = (pct, burst) => L.verdict(name, L.limitBlock(pct, resets, WEEK_MS, now), burst, now);
    assert.match(forecast(20).one, new RegExp('^' + name + ' is heading for '));
    assert.match(forecast(20).two, /Up to [\d.]+% would last/);
    assert.match(forecast(45).two, /^Using [\d.]+% a day\. [\d.]+% would last\./);
    assert.deepEqual(forecast(100), { one: name + "'s week is dry.", two: 'Resets Sunday 06:00, in 3d 19h.' });

    const b = L.limitBlock(70, resets, WEEK_MS, now);
    const r = L.dryAt(b.pace.runsOutAt);
    assert.equal(r % (30 * 60_000), 0);
    assert.ok(Math.abs(r - b.pace.runsOutAt) <= 15 * 60_000);
    assert.equal(forecast(70).one, name + ' runs ' + L.short(b, now) + '.');
    assert.match(forecast(70).two, /before reset\. Using /);
    const burst = burn({ pct: 70, resets, samples: [[now - H, 61]] }, now, now);
    assert.equal(forecast(70, burst).one, forecast(70).one);
    assert.match(forecast(70, burst).two, /Last hour 9%\/h, dry by 14:20/);
  }
});

test('the week\'s first usable day: what was used counts as a whole day, and the second line says so', () => {
  const sunday = new Date(2026, 10, 22, 13, 0).getTime(); // five usable hours into the week
  const b = L.limitBlock(8, resets, WEEK_MS, sunday);
  assert.ok(L.firstDay(resets, sunday));
  assert.ok(b.diff > 0); // over the ruler's even line,
  assert.equal(Math.round(b.pace.projected), 56); // yet 8% × 7: far from dry
  assert.deepEqual(L.verdict('Claude', b, null, sunday), {
    one: 'Claude is heading for 56%.',
    two: "8% so far, counted as a whole day's use. Up to 13% would last.",
  });
  assert.equal(L.short(b, sunday), 'heading for 56%');
  // A usable day on, the week's real average.
  const monday = new Date(2026, 10, 23, 13, 0).getTime();
  assert.ok(!L.firstDay(resets, monday));
  assert.match(L.verdict('Claude', L.limitBlock(8, resets, WEEK_MS, monday), null, monday).two, /^Using [\d.]+% a day\./);
});

test('a block: the even point, the words, the short words', () => {
  const b = L.limitBlock(61, resets, 7 * DAY, now);
  assert.ok(b.even > 40 && b.even < 50);
  assert.equal(L.paceWords(b), `${b.diff} points over pace`);
  assert.equal(L.paceWords({ diff: -36 }), '36 under pace');
  assert.equal(L.paceWords({ diff: -1 }), 'on pace');
  assert.equal(L.paceWords({ diff: 0 }), 'on pace');
  assert.match(L.short(b, now), /^dry \w+ ~\d\d:(00|30)$/);
  assert.equal(L.short(L.limitBlock(100, resets, 7 * DAY, now), now), 'dry until Sun 06:00');
  assert.equal(L.limitBlock(10, now - 1, 7 * DAY, now), null);
  // A five-hour window, by the clock.
  const f = L.limitBlock(30, now + 2.5 * H, 5 * H, now);
  assert.equal(Math.round(f.even), 50);
  assert.equal(f.level, 'ok');
});

test('words for spans', () => {
  assert.equal(L.dur(1.75 * DAY + 20 * 60_000), '1d 18h');
  assert.equal(L.dur(3 * DAY + 2 * H), '3d 2h');
  assert.equal(L.dur(5 * H + 29 * 60_000), '5h');
  assert.equal(L.dur(2 * H + 20 * 60_000), '2h 20m');
  assert.equal(L.dur(40 * 60_000), '40m');
  assert.equal(L.span(3 * DAY + 19 * H + 5 * 60_000), '3d 19h');
});

test('each widget row speaks for its own most urgent window', () => {
  const week = (pct) => ({ pct, resets, at: now });
  const rows = L.widgetRows(week(100), { week: { ...week(70), samples: [[now - H, 60]] } }, now);
  assert.deepEqual(rows.map((r) => [r.agent, r.words, r.rate]), [
    ['claude', 'dry until Sun 06:00', null],
    ['codex', L.short(L.limitBlock(70, resets, WEEK_MS, now), now), '10%/h'],
  ]);
  const five = { pct: 100, resets: now + 2 * H, windowMs: 5 * H };
  const mixed = L.widgetRows({ ...week(20), at: now - 7 * H }, { week: week(20), short: five }, now);
  assert.match(mixed[0].words, /^as of /);
  assert.equal(mixed[1].label, 'Codex 5h');
  assert.equal(mixed[1].words, 'dry until today 13:00');
  assert.ok(!mixed[1].old);
  assert.deepEqual(L.widgetRows(null, { week: week(20) }, now).map((r) => r.agent), ['codex']);
  assert.deepEqual(L.widgetRows(week(20), null, now).map((r) => r.agent), ['claude']);
  assert.deepEqual(L.widgetRows(null, { week: { pct: 70, resets: now } }, now), []);
});

test('the shared widget note previews either agent and restores its default on exit', () => {
  const week = (pct) => ({ pct, resets, at: now });
  const dry = L.widgetRows(week(100), { week: week(20) }, now);
  assert.equal(L.widgetForecast(dry, null), dry[0]);
  assert.equal(L.widgetForecast(dry, 'codex'), dry[1]);
  assert.equal(L.widgetForecast(dry, 'claude'), dry[0]);
  const reversed = L.widgetRows(week(20), { week: week(100) }, now);
  assert.equal(L.widgetForecast(reversed, null), reversed[1]);
  const calm = L.widgetRows(week(20), { week: week(5) }, now);
  assert.equal(L.widgetForecast(calm, null).words, 'both will last');
  assert.equal(L.widgetForecast(calm, 'codex'), calm[1]);
  assert.equal(L.widgetForecast(calm, null).words, 'both will last');
  const single = L.widgetRows(null, { week: week(100) }, now);
  assert.equal(L.widgetForecast(single, 'claude'), single[0]);
});

test('the widget builds a Codex burst from accepted replies and forgets earlier windows and restarts', () => {
  const week = { pct: 70, resets };
  const at = now - H;
  const first = L.sampledCodexWeek({ pct: 60, resets }, at, [], null);
  const saved = { resets: resets + 1000, samples: [[at - H, 10], [at, 60]] };
  const live = L.sampledCodexWeek(week, now, [first, saved], null);
  assert.deepEqual(live.samples, [[at, 60], [now, 70]]);
  assert.equal(burn(live, live.at, now).perHour, 10);
  const newer = L.sampledCodexWeek({ ...week, resets: resets + WEEK_MS }, now, [live], null);
  assert.deepEqual(newer.samples, [[now, 70]]);
  const cut = L.sampledCodexWeek(week, now, [live], { at: now - H / 2, resets });
  assert.equal(burn(cut, cut.at, now), null);
});
