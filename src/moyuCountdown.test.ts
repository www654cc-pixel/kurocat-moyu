import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOffWorkCountdown,
  computePaydayCountdown,
  nextPiggyScreenMode,
} from './moyuCountdown';

test('computeOffWorkCountdown handles before work, working, lunch, pre-offwork, and offwork', () => {
  const base = {
    workStartMinute: 9 * 60,
    workEndMinute: 18 * 60,
    lunchEnabled: true,
    lunchStartMinute: 12 * 60,
    lunchEndMinute: 13 * 60,
  };

  const before = computeOffWorkCountdown({ ...base, secOfDay: 8 * 3600 + 30 * 60 });
  assert.equal(before.phase, 'before_work');
  assert.equal(before.isOffWork, false);
  assert.equal(before.remainingSeconds, 1800);
  assert.equal(before.formattedCompact, '30:00');

  const lunch = computeOffWorkCountdown({ ...base, secOfDay: 12 * 3600 + 15 * 60 });
  assert.equal(lunch.phase, 'lunch');
  assert.equal(lunch.isPreOffWork, false);

  const pre = computeOffWorkCountdown({ ...base, secOfDay: 17 * 3600 + 56 * 60 });
  assert.equal(pre.phase, 'pre_offwork');
  assert.equal(pre.isPreOffWork, true);
  assert.equal(pre.remainingSeconds, 240);
  assert.equal(pre.formattedCompact, '04:00');

  const off = computeOffWorkCountdown({ ...base, secOfDay: 18 * 3600 + 5 });
  assert.equal(off.phase, 'offwork');
  assert.equal(off.isOffWork, true);
  assert.equal(off.remainingSeconds, 0);
});

test('computePaydayCountdown handles same day, upcoming day, next month, and Feb clamping', () => {
  const sameDay = computePaydayCountdown(new Date(2026, 11, 15, 10, 0), 15);
  assert.equal(sameDay.isPaydayToday, true);
  assert.equal(sameDay.daysLeft, 0);

  const beforePayday = computePaydayCountdown(new Date(2026, 11, 7, 10, 0), 15);
  assert.equal(beforePayday.daysLeft, 8);
  assert.equal(beforePayday.nextPaydayIso, '2026-12-15');

  // After payday -> rolls to next month
  const afterPayday = computePaydayCountdown(new Date(2026, 11, 20, 10, 0), 10);
  assert.equal(afterPayday.nextPaydayIso, '2027-01-10');
  assert.equal(afterPayday.daysLeft, 21);

  // Payday 31 in Feb 2026 (28 days) clamps to Feb 28
  const febClamp = computePaydayCountdown(new Date(2026, 1, 20, 10, 0), 31);
  assert.equal(febClamp.nextPaydayIso, '2026-02-28');
  assert.equal(febClamp.daysLeft, 8);
});

test('nextPiggyScreenMode cycles cleanly through all three screen modes', () => {
  assert.equal(nextPiggyScreenMode('earnings'), 'offwork');
  assert.equal(nextPiggyScreenMode('offwork'), 'payday');
  assert.equal(nextPiggyScreenMode('payday'), 'earnings');
});
