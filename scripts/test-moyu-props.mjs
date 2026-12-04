import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTooltipPosition,
  formatPiggyScreenDisplay,
  normalizePropRectsForStage,
} from '../src/moyuPropFormat.ts';
import {
  MOYU_COFFEE_CUP_STYLES,
  MOYU_PIGGY_BANK_STYLES,
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
} from '../src/moyuVisualTypes.ts';

test('piggy bank OLED formats working, fishing, compact, setup, and milestone states', () => {
  const working = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: true,
      isFishing: false,
      inPaidWindow: true,
      earnedTotalCents: 11788,
      fishEarnedCents: 0,
      progressWorkPct: 45,
      progressFishPct: 0,
    },
    false,
  );
  assert.equal(working.primary, '¥117.88');
  assert.equal(working.sub, '');
  assert.equal(working.mode, 'working');

  const fishing = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: true,
      isFishing: true,
      inPaidWindow: true,
      earnedTotalCents: 11788,
      fishEarnedCents: 1240,
      progressWorkPct: 40,
      progressFishPct: 80, // exceeds remaining 60% -> must clamp
    },
    false,
  );
  assert.equal(fishing.primary, '¥117.88');
  assert.equal(fishing.sub, '🐟 ¥12.40');
  assert.equal(fishing.mode, 'fishing');
  assert.equal(fishing.workPct, 40);
  assert.equal(fishing.fishPct, 60);

  const compactSmall = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: true,
      isFishing: true,
      inPaidWindow: true,
      earnedTotalCents: 11788,
      fishEarnedCents: 1240,
      progressWorkPct: 40,
      progressFishPct: 15,
    },
    true,
  );
  assert.equal(compactSmall.primary, '¥118');
  assert.equal(compactSmall.sub, '');

  const compactTenK = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: true,
      isFishing: false,
      inPaidWindow: true,
      earnedTotalCents: 1234500,
      fishEarnedCents: 0,
      progressWorkPct: 80,
      progressFishPct: 0,
    },
    true,
  );
  assert.equal(compactTenK.primary, '¥1.2w');

  const setup = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: false,
      isFishing: false,
      inPaidWindow: false,
      earnedTotalCents: 0,
      fishEarnedCents: 0,
      progressWorkPct: 0,
      progressFishPct: 0,
      setupLabel: '设年薪',
    },
    false,
  );
  assert.equal(setup.mode, 'setup');
  assert.equal(setup.primary, '设年薪');
  assert.equal(setup.workPct, 0);
  assert.equal(setup.fishPct, 0);

  const milestone = formatPiggyScreenDisplay(
    {
      visible: true,
      hasSalary: true,
      isFishing: true,
      inPaidWindow: true,
      earnedTotalCents: 11788,
      fishEarnedCents: 1240,
      progressWorkPct: 40,
      progressFishPct: 15,
      milestoneFlashText: '+¥10',
    },
    false,
  );
  assert.equal(milestone.mode, 'milestone');
  assert.equal(milestone.primary, '+¥10');
});

test('normalizePropRectsForStage pads, clamps, and filters desk prop rects', () => {
  const stage = { left: 10, top: 20, right: 430, bottom: 460, width: 420, height: 440 };
  const rects = normalizePropRectsForStage(
    {
      coffee: { left: 8, top: 240, right: 50, bottom: 290, width: 42, height: 50 },
      piggy: { left: 310, top: 220, right: 410, bottom: 295, width: 100, height: 75 },
    },
    stage,
    4,
  );
  assert.equal(rects.length, 2);
  assert.equal(rects[0][0], 0); // clamped at left stage boundary
  assert.ok(Math.abs(rects[0][1] - (240 - 4 - 20) / 440) < 1e-12);
  assert.ok(Math.abs(rects[1][2] - (410 + 4 - 10) / 420) < 1e-12);

  const filtered = normalizePropRectsForStage(
    {
      coffee: null,
      piggy: { left: 10, top: 20, right: 12, bottom: 22, width: 2, height: 2 },
    },
    stage,
    4,
  );
  assert.deepEqual(filtered, []);
});

test('coffee cup and piggy bank style normalizers accept all 5 styles and fall back to classic', () => {
  assert.deepEqual(MOYU_COFFEE_CUP_STYLES, ['classic', 'iced', 'matcha', 'catmug', 'thermos']);
  assert.deepEqual(MOYU_PIGGY_BANK_STYLES, ['classic', 'sakura', 'maneki', 'gold', 'cyber']);

  for (const s of MOYU_COFFEE_CUP_STYLES) {
    assert.equal(normalizeCoffeeCupStyle(s), s);
  }
  for (const s of MOYU_PIGGY_BANK_STYLES) {
    assert.equal(normalizePiggyBankStyle(s), s);
  }

  assert.equal(normalizeCoffeeCupStyle('unknown'), 'classic');
  assert.equal(normalizeCoffeeCupStyle(undefined), 'classic');
  assert.equal(normalizePiggyBankStyle('invalid'), 'classic');
  assert.equal(normalizePiggyBankStyle(null), 'classic');
});

test('computeTooltipPosition centers, clamps edges, and flips below near top edge', () => {
  const centered = computeTooltipPosition(
    { left: 280, top: 180, right: 360, bottom: 240, width: 80, height: 60 },
    100,
    24,
    420,
    440,
    8,
  );
  assert.deepEqual(centered, { left: 270, top: 148 });

  const leftClamped = computeTooltipPosition(
    { left: 4, top: 180, right: 44, bottom: 230, width: 40, height: 50 },
    120,
    24,
    420,
    440,
    8,
  );
  assert.deepEqual(leftClamped, { left: 6, top: 148 });

  const rightClamped = computeTooltipPosition(
    { left: 370, top: 180, right: 416, bottom: 230, width: 46, height: 50 },
    120,
    24,
    420,
    440,
    8,
  );
  assert.deepEqual(rightClamped, { left: 294, top: 148 });

  const flippedBelow = computeTooltipPosition(
    { left: 180, top: 12, right: 240, bottom: 62, width: 60, height: 50 },
    100,
    24,
    420,
    440,
    8,
  );
  assert.deepEqual(flippedBelow, { left: 160, top: 70 });
});
