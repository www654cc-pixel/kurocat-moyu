import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMonologueBubbleLayout } from './monologueBubbleLayout';

test('wide viewport anchors bubble beside the cat head instead of far corner', () => {
  const layout = computeMonologueBubbleLayout({
    stageWidth: 960,
    stageHeight: 720,
    peekEdge: 'none',
    headAnchor: {
      centerX: 440,
      topY: 96,
      cheekY: 192,
      leftX: 300,
      rightX: 580,
    },
    bubbleWidth: 196,
    bubbleHeight: 46,
  });

  assert.equal(layout.side, 'right');
  assert.equal(layout.density, 'regular');
  assert.equal(layout.elevated, false);
  // Intimately placed near head rightX (580 + 14 = 594), NOT stranded at right edge (~750)
  assert.equal(layout.leftPx, 594);
  assert.ok(layout.topPx >= 120 && layout.topPx <= 165, `expected near temple, got ${layout.topPx}`);
  assert.ok(layout.tailOffsetPx >= 14 && layout.tailOffsetPx <= 32);
});

test('compact desktop window lifts bubble clear of ears when horizontal pocket is tight', () => {
  const layout = computeMonologueBubbleLayout({
    stageWidth: 340,
    stageHeight: 300,
    peekEdge: 'none',
    headAnchor: {
      centerX: 166,
      topY: 42,
      cheekY: 94,
      leftX: 102,
      rightX: 230,
    },
    bubbleWidth: 164,
    bubbleHeight: 44,
  });

  assert.equal(layout.side, 'right');
  assert.equal(layout.density, 'compact');
  assert.equal(layout.elevated, true);
  assert.ok(layout.leftPx >= 8);
  assert.ok(layout.leftPx + layout.maxWidthPx <= 340 - 8);
  assert.ok(layout.topPx >= 8);
  assert.ok(layout.topPx <= 16, `expected elevated near top edge, got ${layout.topPx}`);
});

test('right screen-edge peek mirrors bubble to the left side of the pet', () => {
  const layout = computeMonologueBubbleLayout({
    stageWidth: 420,
    stageHeight: 360,
    peekEdge: 'right',
    headAnchor: {
      centerX: 335,
      topY: 110,
      cheekY: 165,
      leftX: 278,
      rightX: 392,
    },
    bubbleWidth: 168,
    bubbleHeight: 42,
  });

  assert.equal(layout.side, 'left');
  assert.equal(layout.elevated, false);
  // Placed cleanly to the left of leftX (278 - 8 - 168 = 102)
  assert.equal(layout.leftPx, 102);
  assert.ok(layout.tailOffsetPx >= 168 - 32 && layout.tailOffsetPx <= 168 - 12);
});

test('mini scale window stays inside safe bounds without clipping', () => {
  const layout = computeMonologueBubbleLayout({
    stageWidth: 210,
    stageHeight: 190,
    peekEdge: 'none',
    bubbleWidth: 132,
    bubbleHeight: 36,
  });

  assert.equal(layout.density, 'mini');
  assert.ok(layout.leftPx >= 6);
  assert.ok(layout.leftPx + layout.maxWidthPx <= 210 - 6);
  assert.ok(layout.topPx >= 6);
});
