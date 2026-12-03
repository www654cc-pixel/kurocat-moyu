import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEB_DEFAULT_MOYU_SETTINGS,
  buildMoyuDailyReport,
  buildMoyuSnapshot,
  classifyMoyuRank,
  computeMoyuAmounts,
  createDefaultWebSettings,
  createMoyuDayRecord,
  isInPaidWindow,
  mapDomCodeToVk,
  mergeWebSettings,
  normalizeMoyuSettings,
  scheduledPaidSecondsTotal,
} from './webRuntimeState';

test('mergeWebSettings clamps scale, opacity, and volume safely', () => {
  const base = createDefaultWebSettings(false);
  const next = mergeWebSettings(base, {
    scale: 4.5,
    opacity: 10,
    soundVolume: 50,
    catBreed: 'ragdoll',
    tailKeyIds: ['enter', 'enter', 'space'],
  });
  assert.equal(next.scale, 1.5);
  assert.equal(next.opacity, 0.2);
  assert.equal(next.soundVolume, 0.5);
  assert.equal(next.catBreed, 'ragdoll');
  assert.deepEqual(next.tailKeyIds, ['enter', 'space']);
});

test('paid window segments exclude lunch break accurately', () => {
  assert.equal(scheduledPaidSecondsTotal(WEB_DEFAULT_MOYU_SETTINGS), 8 * 3600);
  assert.equal(isInPaidWindow(10 * 3600, WEB_DEFAULT_MOYU_SETTINGS), true);
  assert.equal(isInPaidWindow(12 * 3600 + 30 * 60, WEB_DEFAULT_MOYU_SETTINGS), false);
  assert.equal(isInPaidWindow(19 * 3600, WEB_DEFAULT_MOYU_SETTINGS), false);
});

test('Moyu earnings, rank classification, and daily report match ledger rules', () => {
  const settings = normalizeMoyuSettings({
    annualSalaryCents: 26_100_000, // 261,000 yuan/yr -> 1000 yuan/day @ 21.75 days/mo
    monthlyPaidDaysHundredths: 2175,
    dailyStandardSeconds: 28_800,
  });
  const day = createMoyuDayRecord('2026-12-02', settings);
  day.workSeconds = 14_400; // 4h
  day.fishSeconds = 14_400; // 4h

  const amounts = computeMoyuAmounts(day);
  assert.equal(amounts.dailySalaryCents, 100_000);
  assert.equal(amounts.earnedTotalCents, 100_000);
  assert.equal(amounts.fishEarnedCents, 50_000);
  assert.equal(amounts.workEarnedCents, 50_000);

  const rank = classifyMoyuRank(day.workSeconds, day.fishSeconds);
  assert.equal(rank.rankId, 'master');
  assert.equal(rank.fishRatioPct, 50);

  const snap = buildMoyuSnapshot({
    settings,
    day,
    mode: 'fishing_manual',
    bossConcealed: false,
    secOfDay: 15 * 3600,
  });
  assert.equal(snap.isFishing, true);
  assert.equal(snap.progressWorkPct, 50);
  assert.equal(snap.progressFishPct, 50);

  const report = buildMoyuDailyReport(day, 0);
  assert.equal(report.date, '2026-12-02');
  assert.equal(report.earnedTotalCents, 100_000);
  assert.equal(report.rankId, 'master');
});

test('mapDomCodeToVk maps standard keys and numpad enter cleanly', () => {
  assert.equal(mapDomCodeToVk('KeyA'), 0x41);
  assert.equal(mapDomCodeToVk('Space'), 0x20);
  assert.equal(mapDomCodeToVk('Enter'), 0x0d);
  assert.equal(mapDomCodeToVk('NumpadEnter'), 0x10d);
  assert.equal(mapDomCodeToVk('UnknownKey', 65), 65);
  assert.equal(mapDomCodeToVk('UnknownKey'), null);
});
