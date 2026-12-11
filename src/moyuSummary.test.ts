import test from 'node:test';
import assert from 'node:assert/strict';
import type { MoyuDailyReport } from './moyuTypes';
import {
  aggregateMoyuPeriodReport,
  computePriceAnchorEquivalence,
  getMonthDateRange,
  getWeekDateRange,
  parseIsoDateParts,
} from './moyuSummary';

function makeDay(overrides: Partial<MoyuDailyReport> & { date: string }): MoyuDailyReport {
  return {
    dailySalaryCents: 91954,
    earnedTotalCents: 91954,
    workEarnedCents: 70000,
    fishEarnedCents: 21954,
    workSeconds: 21600,
    fishSeconds: 7200,
    unloggedSeconds: 0,
    dailyStandardSeconds: 28800,
    fishRatioPct: 25,
    rankId: 'wellness',
    rankTitle: '带薪养生家',
    ...overrides,
  };
}

test('week and month date ranges resolve cleanly', () => {
  // 2026-12-07 is a Monday
  assert.deepEqual(getWeekDateRange('2026-12-07'), {
    startDate: '2026-12-07',
    endDate: '2026-12-13',
  });
  // 2026-12-06 is a Sunday -> week Mon 2026-11-30 .. Sun 2026-12-06
  assert.deepEqual(getWeekDateRange('2026-12-06'), {
    startDate: '2026-11-30',
    endDate: '2026-12-06',
  });
  assert.deepEqual(getMonthDateRange('2026-02-15'), {
    startDate: '2026-02-01',
    endDate: '2026-02-28',
    monthKey: '2026-02',
  });
});

test('aggregateMoyuPeriodReport computes weekly totals, streak, and best fishing day', () => {
  const reports: MoyuDailyReport[] = [
    makeDay({ date: '2026-12-01', fishEarnedCents: 15000, fishSeconds: 4500, workSeconds: 24300 }),
    makeDay({ date: '2026-12-02', fishEarnedCents: 32000, fishSeconds: 9600, workSeconds: 19200 }),
    makeDay({ date: '2026-12-03', fishEarnedCents: 18000, fishSeconds: 5400, workSeconds: 23400 }),
    makeDay({ date: '2026-12-04', fishEarnedCents: 21000, fishSeconds: 6300, workSeconds: 22500 }),
    // Outside week of 2026-12-03 (Mon 11-30..Sun 12-06):
    makeDay({ date: '2026-11-28', fishEarnedCents: 99900, fishSeconds: 20000 }),
  ];

  const weekly = aggregateMoyuPeriodReport(reports, 'week', '2026-12-03');
  assert.equal(weekly.period, 'week');
  assert.equal(weekly.activeDays, 4);
  assert.equal(weekly.streakDays, 4);
  assert.equal(weekly.fishEarnedCents, 15000 + 32000 + 18000 + 21000);
  assert.equal(weekly.bestFishDay?.date, '2026-12-02');
  assert.equal(weekly.bestFishDay?.fishEarnedCents, 32000);
  assert.equal(weekly.dailyPoints.length, 4);
  assert.equal(weekly.rankId, 'wellness');
});

test('computePriceAnchorEquivalence formats preset and custom anchors accurately', () => {
  const coffee = computePriceAnchorEquivalence({
    cents: 3600,
    anchorId: 'americano',
    locale: 'zh-CN',
  });
  assert.equal(coffee.count, 2);
  assert.equal(coffee.summaryText, '☕ 已摸出 2.0 杯冰美式');

  const blindbox = computePriceAnchorEquivalence({
    cents: 6900,
    anchorId: 'blindbox',
    locale: 'en-US',
  });
  assert.equal(blindbox.count, 1);
  assert.equal(blindbox.summaryText, '🎁 ≈ 1.0 x Blind Box');

  const custom = computePriceAnchorEquivalence({
    cents: 5000,
    anchorId: 'custom',
    customName: '猪脚饭',
    customPriceYuan: 25,
    locale: 'zh-CN',
  });
  assert.equal(custom.count, 2);
  assert.equal(custom.summaryText, '🏷️ 已摸出 2.0 份猪脚饭');

  // Unicode-safe truncation must never split surrogate-pair emojis
  const emojiCustom = computePriceAnchorEquivalence({
    cents: 2000,
    anchorId: 'custom',
    customName: '🧋☕🍰🍪🍩🍨🍧🍦🥧🧁🍫🍬🍭',
    customPriceYuan: 20,
    locale: 'zh-CN',
  });
  assert.equal(Array.from(emojiCustom.name).length, 12);
  assert.equal(emojiCustom.name.includes('\uFFFD'), false);
  assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(emojiCustom.name), false);

  // Non-existent calendar dates must be rejected instead of rolling over into March
  assert.equal(parseIsoDateParts('2026-02-31'), null);
  assert.equal(parseIsoDateParts('2026-02-29'), null);
  assert.deepEqual(parseIsoDateParts('2024-02-29'), { year: 2024, month: 2, day: 29 });
});
