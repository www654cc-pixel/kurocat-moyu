import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAgentBubbleAnchor,
  computeMonologueBubbleLayout,
  computeTopOverlayPlacement,
} from './monologueBubbleLayout';

function assertZeroFaceOverlap(
  layout: ReturnType<typeof computeMonologueBubbleLayout>,
  head: { leftX: number; rightX: number; topY: number; faceTopY?: number; cheekY: number },
  bubbleWidth: number,
  bubbleHeight: number,
): void {
  const actualW = Math.min(layout.maxWidthPx, bubbleWidth);
  const bLeft = layout.leftPx;
  const bRight = layout.leftPx + actualW;
  const bTop = layout.topPx;
  const bBottom = layout.topPx + bubbleHeight;
  const faceTop = head.faceTopY ?? Math.min(head.cheekY - 10, head.topY + 18);
  const faceBottom = head.cheekY + 42;

  const horizOverlap = Math.min(bRight, head.rightX) - Math.max(bLeft, head.leftX);
  const vertOverlap = Math.min(bBottom, faceBottom) - Math.max(bTop, faceTop);
  assert.ok(
    horizOverlap <= 0 || vertOverlap <= 0,
    `bubble [${bLeft}..${bRight}, ${bTop}..${bBottom}] overlaps face [${head.leftX}..${head.rightX}, ${faceTop}..${faceBottom}]`,
  );
}

test('wide viewport anchors bubble beside the cat head instead of far corner', () => {
  const head = {
    centerX: 440,
    topY: 96,
    cheekY: 192,
    leftX: 300,
    rightX: 580,
    faceTopY: 132,
  };
  const layout = computeMonologueBubbleLayout({
    stageWidth: 960,
    stageHeight: 720,
    peekEdge: 'none',
    headAnchor: head,
    bubbleWidth: 196,
    bubbleHeight: 46,
  });

  assert.equal(layout.side, 'right');
  assert.equal(layout.density, 'regular');
  assert.equal(layout.placement, 'beside');
  assert.equal(layout.elevated, false);
  // Intimately placed near head rightX (580 + 14 = 594), NOT stranded at right edge (~750)
  assert.equal(layout.leftPx, 594);
  assert.ok(layout.topPx >= 120 && layout.topPx <= 165, `expected near temple, got ${layout.topPx}`);
  assert.ok(layout.tailOffsetPx >= 14 && layout.tailOffsetPx <= 32);
  assertZeroFaceOverlap(layout, head, 196, 46);
});

test('compact desktop window expands headroom and centers bubble strictly above ears', () => {
  const head = {
    centerX: 166,
    topY: 42,
    cheekY: 94,
    leftX: 102,
    rightX: 230,
    faceTopY: 66,
  };

  // Pass 1 (before headroom expands): requests upward headroom while keeping face clear
  const initial = computeMonologueBubbleLayout({
    stageWidth: 340,
    stageHeight: 300,
    peekEdge: 'none',
    headAnchor: head,
    bubbleWidth: 164,
    bubbleHeight: 44,
    headroomTopPx: 0,
    canExpandHeadroom: true,
  });
  assert.ok(initial.neededHeadroomPx >= 20, `expected headroom request, got ${initial.neededHeadroomPx}`);
  assertZeroFaceOverlap(initial, head, 164, 44);

  // Pass 2 (after Tauri applies transparent top headroom): floats centered strictly above ears
  const expanded = computeMonologueBubbleLayout({
    stageWidth: 340,
    stageHeight: 300,
    peekEdge: 'none',
    headAnchor: head,
    bubbleWidth: 164,
    bubbleHeight: 44,
    headroomTopPx: initial.neededHeadroomPx,
    canExpandHeadroom: true,
  });
  assert.equal(expanded.placement, 'above');
  assert.equal(expanded.elevated, true);
  assert.ok(
    expanded.topPx + 44 + 9 <= head.topY,
    `bubble+tail bottom (${expanded.topPx + 53}) must clear head.topY (${head.topY})`,
  );
  // Tail points directly toward head.centerX
  assert.ok(Math.abs(expanded.leftPx + expanded.tailOffsetPx - head.centerX) <= 2);
  assertZeroFaceOverlap(expanded, head, 164, 44);
});

test('compact fixed viewport (no headroom) tucks bubble into clear side pocket with zero face overlap', () => {
  const head = {
    centerX: 166,
    topY: 42,
    cheekY: 94,
    leftX: 102,
    rightX: 230,
    faceTopY: 66,
  };
  const layout = computeMonologueBubbleLayout({
    stageWidth: 340,
    stageHeight: 300,
    peekEdge: 'none',
    headAnchor: head,
    bubbleWidth: 164,
    bubbleHeight: 48,
    headroomTopPx: 0,
    canExpandHeadroom: false,
  });

  assert.equal(layout.density, 'compact');
  assert.equal(layout.placement, 'beside');
  assert.ok(layout.leftPx >= head.rightX + 5, `expected leftPx (${layout.leftPx}) right of head (${head.rightX})`);
  assert.ok(layout.leftPx + layout.maxWidthPx <= 340 - 8);
  assertZeroFaceOverlap(layout, head, layout.maxWidthPx, 48);
});

test('tall witch hat keeps bubble clear of hat tip and face in both desktop and web viewports', () => {
  const witchHead = {
    centerX: 180,
    topY: 8,
    cheekY: 102,
    leftX: 112,
    rightX: 248,
    faceTopY: 64,
  };

  // Desktop: requests headroom tall enough to clear the witch hat tip at y=8
  const desktopReq = computeMonologueBubbleLayout({
    stageWidth: 360,
    stageHeight: 320,
    peekEdge: 'none',
    headAnchor: witchHead,
    bubbleWidth: 168,
    bubbleHeight: 44,
    headroomTopPx: 0,
    canExpandHeadroom: true,
  });
  assert.ok(desktopReq.neededHeadroomPx >= 55, `expected tall headroom request, got ${desktopReq.neededHeadroomPx}`);

  const desktopExpanded = computeMonologueBubbleLayout({
    stageWidth: 360,
    stageHeight: 320,
    peekEdge: 'none',
    headAnchor: witchHead,
    bubbleWidth: 168,
    bubbleHeight: 44,
    headroomTopPx: desktopReq.neededHeadroomPx,
    canExpandHeadroom: true,
  });
  assert.equal(desktopExpanded.placement, 'above');
  assert.ok(desktopExpanded.topPx + 44 + 9 <= witchHead.topY);

  // Fixed web viewport: stays cleanly beside the right cheek outside the hat brim & face
  const webLayout = computeMonologueBubbleLayout({
    stageWidth: 360,
    stageHeight: 320,
    peekEdge: 'none',
    headAnchor: witchHead,
    bubbleWidth: 168,
    bubbleHeight: 48,
    headroomTopPx: 0,
    canExpandHeadroom: false,
  });
  assert.equal(webLayout.placement, 'beside');
  assert.ok(webLayout.leftPx >= witchHead.rightX + 5);
  assertZeroFaceOverlap(webLayout, witchHead, webLayout.maxWidthPx, 48);
});

test('right screen-edge peek mirrors bubble to the left side of the pet', () => {
  const head = {
    centerX: 335,
    topY: 110,
    cheekY: 165,
    leftX: 278,
    rightX: 392,
    faceTopY: 132,
  };
  const layout = computeMonologueBubbleLayout({
    stageWidth: 420,
    stageHeight: 360,
    peekEdge: 'right',
    headAnchor: head,
    bubbleWidth: 168,
    bubbleHeight: 42,
  });

  assert.equal(layout.side, 'left');
  assert.equal(layout.placement, 'beside');
  assert.equal(layout.elevated, false);
  // Placed cleanly to the left of leftX (278 - 7 - 168 = 103)
  assert.equal(layout.leftPx, 103);
  assert.ok(layout.tailOffsetPx >= 168 - 32 && layout.tailOffsetPx <= 168 - 12);
  assertZeroFaceOverlap(layout, head, 168, 42);
});

test('mini scale window stays inside safe bounds without covering face', () => {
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
  assertZeroFaceOverlap(
    layout,
    { leftX: 210 * 0.3, rightX: 210 * 0.6, topY: 190 * 0.14, cheekY: 190 * 0.27 },
    layout.maxWidthPx,
    36,
  );
});

test('computeTopOverlayPlacement docks tall wellness card to bottom when headroom cannot expand, and lifts above head when expanded', () => {
  // Fixed viewport (headroom = 0): 96px tall wellness card would cover face (faceTopY = 66) -> dock bottom
  const webFixed = computeTopOverlayPlacement({
    stageHeight: 320,
    windowHeight: 320,
    appliedHeadroomPx: 0,
    desiredBottomPx: 286,
    overlayHeight: 96,
    faceTopYInStagePx: 66,
    canExpandHeadroom: false,
  });
  assert.equal(webFixed.dock, 'bottom');
  assert.equal(webFixed.bottomPx, 10);

  // Desktop before expansion: docks bottom safely for frame 0 AND requests needed headroom
  const desktopPre = computeTopOverlayPlacement({
    stageHeight: 320,
    windowHeight: 320,
    appliedHeadroomPx: 0,
    desiredBottomPx: 286,
    overlayHeight: 96,
    faceTopYInStagePx: 66,
    canExpandHeadroom: true,
  });
  assert.equal(desktopPre.dock, 'bottom');
  assert.ok(desktopPre.neededHeadroomLog >= 65);

  // Desktop after expansion: floats cleanly at top strictly above the pet's ears/face
  const desktopExpanded = computeTopOverlayPlacement({
    stageHeight: 320,
    windowHeight: 320 + desktopPre.neededHeadroomLog,
    appliedHeadroomPx: desktopPre.neededHeadroomLog,
    desiredBottomPx: 286,
    overlayHeight: 96,
    faceTopYInStagePx: 66,
    canExpandHeadroom: true,
  });
  assert.equal(desktopExpanded.dock, 'top');
  assert.equal(desktopExpanded.bottomPx, 286);
});

test('computeAgentBubbleAnchor lifts above live projected tall hat and Capybara tangerine', () => {
  const regular = computeAgentBubbleAnchor({
    stageHeight: 320,
    peekEdge: 'none',
    is3D: true,
    keyboardLayout: '75',
    headphonesOn: false,
    catBreed: 'kuro',
    headwear: 'none',
  });
  const capy = computeAgentBubbleAnchor({
    stageHeight: 320,
    peekEdge: 'none',
    is3D: true,
    keyboardLayout: '75',
    headphonesOn: false,
    catBreed: 'capybara',
    headwear: 'none',
  });
  assert.ok(
    capy.desiredBottomPx > regular.desiredBottomPx,
    'capybara tangerine should anchor bubbles higher than standard cat',
  );

  const projectedTallHat = computeAgentBubbleAnchor({
    stageHeight: 320,
    peekEdge: 'none',
    is3D: true,
    keyboardLayout: '75',
    headphonesOn: false,
    catBreed: 'kuro',
    headwear: 'tall',
    projectedHeadTopY: -12,
  });
  assert.ok(
    projectedTallHat.desiredBottomPx >= 320 + 12 + 7,
    `expected anchor to clear projected topY=-12, got bottom=${projectedTallHat.desiredBottomPx}`,
  );
});
