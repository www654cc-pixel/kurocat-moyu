export type MonologueBubbleSide = 'left' | 'right';
export type MonologueBubbleDensity = 'mini' | 'compact' | 'regular';
export type MonologueBubblePlacement = 'beside' | 'above' | 'corner';

export interface MonologueHeadAnchor {
  /** Projected center of the pet's head in stage CSS pixels. */
  centerX: number;
  /** Projected top of the pet's ears / hat / crown / tangerine in stage CSS pixels. */
  topY: number;
  /** Projected upper cheek / temple vertical center in stage CSS pixels. */
  cheekY: number;
  /** Projected outer-left edge of the pet's head in stage CSS pixels. */
  leftX: number;
  /** Projected outer-right edge of the pet's head in stage CSS pixels. */
  rightX: number;
  /** Optional projected upper forehead / eye-line protected zone in stage CSS pixels. */
  faceTopY?: number;
  /** Optional projected chin / lower face protected zone in stage CSS pixels. */
  faceBottomY?: number;
}

export interface MonologueBubbleLayoutInput {
  stageWidth: number;
  stageHeight: number;
  peekEdge: 'none' | 'left' | 'right';
  headAnchor?: MonologueHeadAnchor | null;
  bubbleWidth?: number;
  bubbleHeight?: number;
  /** Transparent headroom already expanded above `#pet-stage` (CSS px, >= 0). */
  headroomTopPx?: number;
  /** Transparent horizontal apron already expanded to the left of `#pet-stage` (CSS px, >= 0). */
  headroomLeftPx?: number;
  /** Transparent horizontal apron already expanded to the right of `#pet-stage` (CSS px, >= 0). */
  headroomRightPx?: number;
  /** True when the host desktop window can expand transparent headroom above the stage. */
  canExpandHeadroom?: boolean;
}

export interface MonologueBubbleLayoutResult {
  leftPx: number;
  topPx: number;
  maxWidthPx: number;
  side: MonologueBubbleSide;
  density: MonologueBubbleDensity;
  /** Placement strategy chosen to keep the pet's face, eyes, ears, and hats completely clear. */
  placement: MonologueBubblePlacement;
  /** Horizontal offset of the speech tail from the bubble's left edge in px. */
  tailOffsetPx: number;
  /** True when the bubble sits above the ear/hat line rather than beside the cheek. */
  elevated: boolean;
  /** Extra top headroom (px above `#pet-stage`) requested so an elevated bubble clears hats/ears. */
  neededHeadroomPx: number;
  /** Extra horizontal apron width (total px) requested when stage is very narrow. */
  neededHorizPx: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isValidHeadAnchor(a: MonologueHeadAnchor | null | undefined): a is MonologueHeadAnchor {
  return Boolean(
    a &&
      Number.isFinite(a.centerX) &&
      Number.isFinite(a.topY) &&
      Number.isFinite(a.cheekY) &&
      Number.isFinite(a.leftX) &&
      Number.isFinite(a.rightX) &&
      a.rightX >= a.leftX,
  );
}

/**
 * Computes a refined, face-safe position for the pet's self-talk speech bubble:
 * 1. `beside` (comfortable clear pocket): hugs right/left of the head with the tail pointing at
 *    the upper cheek/ear — never drifting off to a far corner on wide viewports.
 * 2. `above` (centered above ears/headwear): on compact desktop windows where horizontal pockets
 *    are tight, smoothly requests native transparent top headroom so the bubble floats cleanly
 *    above ears, headphones, crowns, and tall hats with a centered downward pointer.
 * 3. `beside` (slim clear pocket fallback): when top headroom cannot expand (fixed web viewports
 *    or window parked at top monitor bezel), tucks into the wider clear side pocket beside the
 *    head so the bubble has ZERO overlap with the eyes, nose, face, or hats.
 * 4. `corner` (ultra-tiny viewport fallback): hugs the highest outer corner with tightened width
 *    so the eyes and center face stay clear even in extreme aspect ratios.
 */
export function computeMonologueBubbleLayout(
  input: MonologueBubbleLayoutInput,
): MonologueBubbleLayoutResult {
  const stageW = Math.max(120, Number.isFinite(input.stageWidth) ? input.stageWidth : 360);
  const stageH = Math.max(100, Number.isFinite(input.stageHeight) ? input.stageHeight : 320);

  const headroomTop = Math.max(0, Number.isFinite(input.headroomTopPx) ? input.headroomTopPx! : 0);
  const headroomLeft = Math.max(0, Number.isFinite(input.headroomLeftPx) ? input.headroomLeftPx! : 0);
  const headroomRight = Math.max(0, Number.isFinite(input.headroomRightPx) ? input.headroomRightPx! : 0);
  const canExpandHeadroom = Boolean(input.canExpandHeadroom);

  const density: MonologueBubbleDensity =
    stageW < 270 ? 'mini' : stageW < 470 ? 'compact' : 'regular';

  const edgePad = density === 'mini' ? 6 : density === 'compact' ? 8 : 14;
  const gapX = density === 'mini' ? 5 : density === 'compact' ? 7 : 14;
  const gapAboveHead = density === 'mini' ? 5 : density === 'compact' ? 7 : 9;
  const tailHeight = density === 'mini' ? 7 : 9;

  const minTop = -headroomTop + edgePad;
  const minLeftBound = -headroomLeft + edgePad;
  const maxRightBound = stageW + headroomRight - edgePad;
  const totalAvailW = Math.max(90, maxRightBound - minLeftBound);

  // Fallback normalized head geometry when 3D projection isn't available yet.
  const head: MonologueHeadAnchor = isValidHeadAnchor(input.headAnchor)
    ? input.headAnchor
    : {
        centerX:
          input.peekEdge === 'left'
            ? stageW * 0.24
            : input.peekEdge === 'right'
              ? stageW * 0.76
              : stageW * 0.45,
        topY: stageH * (input.peekEdge === 'none' ? 0.14 : 0.26),
        cheekY: stageH * (input.peekEdge === 'none' ? 0.27 : 0.39),
        leftX:
          input.peekEdge === 'left'
            ? stageW * 0.08
            : input.peekEdge === 'right'
              ? stageW * 0.62
              : stageW * 0.30,
        rightX:
          input.peekEdge === 'left'
            ? stageW * 0.40
            : input.peekEdge === 'right'
              ? stageW * 0.92
              : stageW * 0.60,
      };

  const faceTopY =
    typeof head.faceTopY === 'number' && Number.isFinite(head.faceTopY)
      ? head.faceTopY
      : Math.min(head.cheekY - 10, head.topY + Math.max(12, (head.cheekY - head.topY) * 0.44));

  const availRight = Math.max(0, maxRightBound - (head.rightX + gapX));
  const availLeft = Math.max(0, head.leftX - gapX - minLeftBound);

  let preferredSide: MonologueBubbleSide;
  if (input.peekEdge === 'right') {
    preferredSide = 'left';
  } else if (input.peekEdge === 'left') {
    preferredSide = 'right';
  } else {
    // Default to right side for consistency; switch to left if left pocket is clearly wider.
    preferredSide = availLeft >= availRight + 14 ? 'left' : 'right';
  }

  const preferredAvail = preferredSide === 'right' ? availRight : availLeft;
  const comfortableSideW = density === 'mini' ? 106 : density === 'compact' ? 124 : 156;
  const slimSideW = density === 'mini' ? 70 : density === 'compact' ? 84 : 112;
  const capMaxW = density === 'mini' ? 152 : density === 'compact' ? 196 : 232;

  const estHDefault = density === 'mini' ? 34 : density === 'compact' ? 42 : 48;
  const estH =
    typeof input.bubbleHeight === 'number' && Number.isFinite(input.bubbleHeight) && input.bubbleHeight > 8
      ? input.bubbleHeight
      : estHDefault;

  const computeBesideTail = (side: MonologueBubbleSide, leftPx: number, estW: number): number => {
    const targetAimX =
      side === 'right'
        ? head.rightX - Math.min(18, (head.rightX - head.centerX) * 0.25)
        : head.leftX + Math.min(18, (head.centerX - head.leftX) * 0.25);
    const minTail = Math.min(18, Math.max(12, Math.round(estW * 0.16)));
    const maxTail = Math.max(minTail, Math.round(estW - minTail));
    const preferredTail =
      side === 'right'
        ? Math.min(minTail + 6, Math.max(minTail, Math.round(targetAimX - leftPx)))
        : Math.max(maxTail - 6, Math.min(maxTail, Math.round(targetAimX - leftPx)));
    return Math.round(clamp(preferredTail, minTail, maxTail));
  };

  // --- Tier 1: Comfortable clear pocket beside the head ---
  if (preferredAvail >= comfortableSideW) {
    const maxWidthPx = clamp(Math.round(preferredAvail), comfortableSideW, capMaxW);
    const estW =
      typeof input.bubbleWidth === 'number' && Number.isFinite(input.bubbleWidth) && input.bubbleWidth > 8
        ? Math.min(maxWidthPx, input.bubbleWidth)
        : Math.min(maxWidthPx, density === 'mini' ? 124 : density === 'compact' ? 160 : 204);
    const rawLeft =
      preferredSide === 'right' ? head.rightX + gapX : head.leftX - gapX - estW;
    const maxLeft = Math.max(minLeftBound, maxRightBound - estW);
    const leftPx = Math.round(clamp(rawLeft, minLeftBound, maxLeft));

    const rawTop = head.cheekY - estH - 4;
    const maxTop = Math.max(minTop, stageH - edgePad - estH - tailHeight);
    const topPx = Math.round(clamp(rawTop, minTop, maxTop));
    const neededHeadroomPx = canExpandHeadroom ? Math.max(0, Math.ceil(edgePad - rawTop)) : 0;

    return {
      leftPx,
      topPx,
      maxWidthPx,
      side: preferredSide,
      density,
      placement: 'beside',
      tailOffsetPx: computeBesideTail(preferredSide, leftPx, estW),
      elevated: false,
      neededHeadroomPx,
      neededHorizPx: 0,
    };
  }

  // --- Evaluate Tier 2: Centered cleanly ABOVE ears / hats ---
  const aboveMinW = density === 'mini' ? 132 : 164;
  const abovePreferredW = clamp(
    Math.round(stageW * (density === 'mini' ? 0.80 : 0.72)),
    aboveMinW,
    capMaxW,
  );
  const aboveMaxW = Math.min(Math.round(totalAvailW), abovePreferredW);
  const aboveEstW =
    typeof input.bubbleWidth === 'number' && Number.isFinite(input.bubbleWidth) && input.bubbleWidth > 8
      ? Math.min(aboveMaxW, input.bubbleWidth)
      : Math.min(aboveMaxW, density === 'mini' ? 136 : 172);
  const idealAboveTop = head.topY - gapAboveHead - tailHeight - estH;
  const reqHeadroomForAbove = Math.max(0, Math.ceil(edgePad - idealAboveTop));
  const fitsAboveRightNow = idealAboveTop >= minTop - 2;
  const neededHorizForAbove =
    canExpandHeadroom && stageW < 230 ? Math.max(0, Math.ceil(236 - stageW)) : 0;

  if (fitsAboveRightNow) {
    const maxLeft = Math.max(minLeftBound, maxRightBound - aboveEstW);
    const leftPx = Math.round(clamp(head.centerX - aboveEstW * 0.5, minLeftBound, maxLeft));
    const maxTop = Math.max(minTop, stageH - edgePad - estH - tailHeight);
    const topPx = Math.round(clamp(idealAboveTop, minTop, maxTop));

    const minTail = Math.min(18, Math.max(12, Math.round(aboveEstW * 0.16)));
    const maxTail = Math.max(minTail, Math.round(aboveEstW - minTail));
    const tailOffsetPx = Math.round(clamp(head.centerX - leftPx, minTail, maxTail));

    return {
      leftPx,
      topPx,
      maxWidthPx: aboveMaxW,
      side: preferredSide,
      density,
      placement: 'above',
      tailOffsetPx,
      elevated: true,
      neededHeadroomPx: canExpandHeadroom ? reqHeadroomForAbove : 0,
      neededHorizPx: neededHorizForAbove,
    };
  }

  // --- Tier 3: Slim clear side-pocket fallback (zero face/hat overlap when headroom can't expand) ---
  let bestSide: MonologueBubbleSide = preferredSide;
  let bestSideAvail = preferredAvail;
  if (input.peekEdge === 'none') {
    if (availLeft > availRight) {
      bestSide = 'left';
      bestSideAvail = availLeft;
    } else {
      bestSide = 'right';
      bestSideAvail = availRight;
    }
  }

  if (bestSideAvail >= slimSideW) {
    const maxWidthPx = clamp(Math.round(bestSideAvail), slimSideW, capMaxW);
    const estW =
      typeof input.bubbleWidth === 'number' && Number.isFinite(input.bubbleWidth) && input.bubbleWidth > 8
        ? Math.min(maxWidthPx, input.bubbleWidth)
        : maxWidthPx;
    const rawLeft =
      bestSide === 'right' ? head.rightX + gapX : head.leftX - gapX - estW;
    const maxLeft = Math.max(minLeftBound, maxRightBound - estW);
    const leftPx = Math.round(clamp(rawLeft, minLeftBound, maxLeft));

    // Tuck beside the upper cheek / temple so the bubble stays cleanly clear of keyboard & face.
    const rawTop = head.cheekY - estH * 0.68;
    const maxTop = Math.max(minTop, stageH - edgePad - estH - tailHeight);
    const topPx = Math.round(clamp(rawTop, minTop, maxTop));

    return {
      leftPx,
      topPx,
      maxWidthPx,
      side: bestSide,
      density,
      placement: 'beside',
      tailOffsetPx: computeBesideTail(bestSide, leftPx, estW),
      elevated: false,
      // When native desktop can expand headroom, still signal desired headroom so next frame
      // smoothly upgrades to centered `above` if the OS monitor work-area permits it.
      neededHeadroomPx: canExpandHeadroom && reqHeadroomForAbove <= 180 ? reqHeadroomForAbove : 0,
      neededHorizPx: neededHorizForAbove,
    };
  }

  // --- Tier 4: Ultra-tight fixed viewport corner fallback (keep eyes & center face clear) ---
  // Push hard to the wider outer edge and tighten maxWidth so it never sits across the eyes.
  const cornerMaxW = Math.min(
    Math.round(totalAvailW),
    Math.max(
      density === 'mini' ? 84 : 104,
      Math.round(Math.min(stageW * 0.44, Math.max(bestSideAvail + 20, density === 'mini' ? 96 : 124))),
    ),
  );
  const cornerEstW =
    typeof input.bubbleWidth === 'number' && Number.isFinite(input.bubbleWidth) && input.bubbleWidth > 8
      ? Math.min(cornerMaxW, input.bubbleWidth)
      : cornerMaxW;
  const maxLeft = Math.max(minLeftBound, maxRightBound - cornerEstW);
  const leftPx = Math.round(
    bestSide === 'right' ? maxLeft : minLeftBound,
  );
  const maxTop = Math.max(minTop, stageH - edgePad - estH - tailHeight);
  // Keep above the forehead/eye-line as high as possible.
  const rawCornerTop = Math.min(minTop, faceTopY - estH - tailHeight);
  const topPx = Math.round(clamp(rawCornerTop, minTop, maxTop));

  return {
    leftPx,
    topPx,
    maxWidthPx: cornerMaxW,
    side: bestSide,
    density,
    placement: 'corner',
    tailOffsetPx: computeBesideTail(bestSide, leftPx, cornerEstW),
    elevated: true,
    neededHeadroomPx: canExpandHeadroom && reqHeadroomForAbove <= 180 ? reqHeadroomForAbove : 0,
    neededHorizPx: neededHorizForAbove,
  };
}

export interface TopOverlayPlacementInput {
  stageHeight: number;
  windowHeight: number;
  appliedHeadroomPx: number;
  /** Desired bottom distance (px from viewport bottom) to clear the pet head + lower stacked bubbles. */
  desiredBottomPx: number;
  /** Measured height of this overlay element in CSS px. */
  overlayHeight: number;
  /** Projected forehead/eye-line Y inside `#pet-stage` CSS px (smaller Y = higher). */
  faceTopYInStagePx: number;
  /** Top viewport margin (px). Defaults to 6. */
  topMargin?: number;
  /** True when native desktop window can expand transparent headroom upward. */
  canExpandHeadroom?: boolean;
}

export interface TopOverlayPlacementResult {
  /** 'top' floats cleanly above the head/hat; 'bottom' docks over the desk bottom edge to keep face clear. */
  dock: 'top' | 'bottom';
  /** CSS `bottom` distance (px from viewport bottom). */
  bottomPx: number;
  /** Extra top headroom (px above `#pet-stage`) requested to float cleanly above the pet. */
  neededHeadroomLog: number;
}

/**
 * Computes anti-face-occlusion placement for floating notification overlays
 * (`#moyu-wellness-bubble`, `#moyu-offwork-banner`, `#update-toast`).
 * - Requests transparent upward headroom on desktop so cards float cleanly above the pet's ears/hats.
 * - Whenever the viewport cannot expand upward enough (fixed web viewport or window parked against
 *   the top monitor bezel) and clamping at the top edge would push the card over the pet's forehead
 *   or eyes, automatically docks neatly at the bottom edge (`dock: 'bottom'`) so the face stays 100% clear.
 */
export function computeTopOverlayPlacement(
  input: TopOverlayPlacementInput,
): TopOverlayPlacementResult {
  const stageH = Math.max(1, Number.isFinite(input.stageHeight) ? input.stageHeight : 320);
  const windowH = Math.max(1, Number.isFinite(input.windowHeight) ? input.windowHeight : stageH);
  const appliedHeadroom = Math.max(
    0,
    Number.isFinite(input.appliedHeadroomPx) ? input.appliedHeadroomPx : 0,
  );
  const topMargin = Math.max(0, Number.isFinite(input.topMargin) ? input.topMargin! : 6);
  const overlayH = Math.max(0, Number.isFinite(input.overlayHeight) ? input.overlayHeight : 0);
  const desiredBottom = Math.max(
    0,
    Number.isFinite(input.desiredBottomPx) ? input.desiredBottomPx : 0,
  );
  const faceTopY = Number.isFinite(input.faceTopYInStagePx)
    ? input.faceTopYInStagePx
    : Math.round(stageH * 0.24);

  const builtInAboveDesired = stageH - desiredBottom - topMargin;
  const neededHeadroomLog =
    input.canExpandHeadroom && overlayH > 0
      ? Math.max(0, Math.ceil(overlayH - builtInAboveDesired))
      : 0;

  const effectiveWinH = Math.max(stageH, windowH, stageH + appliedHeadroom);
  const maxSafeBottom = Math.max(0, Math.floor(effectiveWinH - overlayH - topMargin));
  const clampedBottom = Math.min(desiredBottom, maxSafeBottom);
  const overlayBottomYInStage = stageH - clampedBottom;

  // If clamping at the top edge pushes the card down into the protected forehead/eye zone,
  // dock neatly at the bottom keyboard edge so the pet's face stays 100% unobstructed.
  if (overlayH > 0 && overlayBottomYInStage > faceTopY) {
    return {
      dock: 'bottom',
      bottomPx: 10,
      neededHeadroomLog,
    };
  }

  return {
    dock: 'top',
    bottomPx: Math.max(0, Math.round(clampedBottom)),
    neededHeadroomLog,
  };
}

export type AgentBubbleHeadwearTier = 'none' | 'crown' | 'hat' | 'tall';

export interface AgentBubbleAnchorInput {
  stageHeight: number;
  peekEdge: 'none' | 'left' | 'right';
  is3D: boolean;
  keyboardLayout: string;
  headphonesOn: boolean;
  catBreed: string;
  /** Top-of-head accessory clearance tier (Golden Crown, Plaza hats, fishing straw hat, tall wizard/chef/halo hats). */
  headwear?: AgentBubbleHeadwearTier;
  /** Optional live 3D projected top of ears/hat/crown/tangerine in `#pet-stage` CSS px. */
  projectedHeadTopY?: number | null;
}

export interface AgentBubbleAnchorResult {
  /** Desired CSS `bottom` distance from the window bottom edge so the lowest bubble hugs right above the pet/hat. */
  desiredBottomPx: number;
  /** Space already available inside the un-extended pet stage above the bottom-most bubble anchor (can be negative for tall hats). */
  builtInHeadroomPx: number;
}

/**
 * Computes the vertical bottom-anchor for the upward-stacking agent bubble container.
 * - Normal mode: clears ears / Naiwa's tall standing silhouette / headphones / Golden Crown / Plaza hats with comfortable breathing room.
 * - Edge-peek mode (`left` / `right`): hugs just above the peeking head + any active headwear.
 * - When a live 3D `projectedHeadTopY` is provided, uses the higher (smaller Y) of the live projection and
 *   heuristic so tall hats, horns, and Capybara's tangerine are never grazed even at extreme scales.
 * - When tall headwear reaches near the top of `#pet-stage`, `builtInHeadroomPx` may go negative so the native window
 *   transparently expands upward via `bubble_headroom` while keeping the pet anchored at the same screen bottom (#177).
 */
export function computeAgentBubbleAnchor(input: AgentBubbleAnchorInput): AgentBubbleAnchorResult {
  const stageH = Math.max(1, input.stageHeight);
  const topMargin = 6;
  const gapAbovePet = Math.max(7, Math.min(12, Math.round(stageH * 0.024)));
  const isDafeiyu = input.catBreed === 'dafeiyu';
  const isNaiwa = input.catBreed === 'naiwa';
  const isCapybara = input.catBreed === 'capybara';
  const isCaodiniu = input.catBreed === 'caodiniu';
  const layout = input.keyboardLayout;
  const headwear: AgentBubbleHeadwearTier = input.headwear ?? 'none';

  let headTopFrac: number;
  if (input.peekEdge === 'left' || input.peekEdge === 'right') {
    headTopFrac = isDafeiyu ? 0.285 : isNaiwa ? 0.235 : 0.268;
  } else if (isDafeiyu) {
    headTopFrac = layout === '108' ? 0.195 : layout === '98' ? 0.205 : 0.215;
  } else if (isNaiwa) {
    // Standing 3D Naiwa frog reaches noticeably higher than a seated cat
    headTopFrac = layout === '108' ? 0.166 : layout === '98' ? 0.142 : 0.118;
  } else if (input.is3D) {
    if (layout === '108') headTopFrac = input.headphonesOn ? 0.165 : 0.188;
    else if (layout === '98') headTopFrac = input.headphonesOn ? 0.142 : 0.164;
    else headTopFrac = input.headphonesOn ? 0.120 : 0.142;
    if (isCapybara) headTopFrac -= 0.045;
    else if (isCaodiniu) headTopFrac -= 0.026;
  } else {
    if (layout === '108') headTopFrac = input.headphonesOn ? 0.105 : 0.135;
    else if (layout === '98') headTopFrac = input.headphonesOn ? 0.120 : 0.152;
    else headTopFrac = input.headphonesOn ? 0.136 : 0.172;
  }

  // Lift bubble cleanly above Golden Crown / Plaza hats / fishing straw hat so headwear is never obscured
  if (headwear === 'crown') {
    headTopFrac -= isNaiwa ? 0.078 : 0.074;
  } else if (headwear === 'hat') {
    headTopFrac -= isNaiwa ? 0.098 : 0.092;
  } else if (headwear === 'tall') {
    headTopFrac -= isNaiwa ? 0.145 : 0.140;
  }

  let effectiveHeadTopPx = Math.round(stageH * headTopFrac);
  if (
    typeof input.projectedHeadTopY === 'number' &&
    Number.isFinite(input.projectedHeadTopY) &&
    input.projectedHeadTopY > -stageH * 0.45 &&
    input.projectedHeadTopY < stageH * 0.78
  ) {
    // Respect whichever silhouette reaches higher (smaller Y) so bubbles never graze tall hats or ears.
    effectiveHeadTopPx = Math.min(effectiveHeadTopPx, Math.round(input.projectedHeadTopY));
  }

  const rawAnchorTopPx = effectiveHeadTopPx - gapAbovePet;
  return {
    desiredBottomPx: Math.max(0, Math.round(stageH - rawAnchorTopPx)),
    builtInHeadroomPx: rawAnchorTopPx - topMargin,
  };
}


