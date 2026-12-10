export type MonologueBubbleSide = 'left' | 'right';
export type MonologueBubbleDensity = 'mini' | 'compact' | 'regular';

export interface MonologueHeadAnchor {
  /** Projected center of the pet's head in stage CSS pixels. */
  centerX: number;
  /** Projected top of the pet's ears / crown / tangerine in stage CSS pixels. */
  topY: number;
  /** Projected upper cheek / temple vertical center in stage CSS pixels. */
  cheekY: number;
  /** Projected outer-left edge of the pet's head in stage CSS pixels. */
  leftX: number;
  /** Projected outer-right edge of the pet's head in stage CSS pixels. */
  rightX: number;
}

export interface MonologueBubbleLayoutInput {
  stageWidth: number;
  stageHeight: number;
  peekEdge: 'none' | 'left' | 'right';
  headAnchor?: MonologueHeadAnchor | null;
  bubbleWidth?: number;
  bubbleHeight?: number;
}

export interface MonologueBubbleLayoutResult {
  leftPx: number;
  topPx: number;
  maxWidthPx: number;
  side: MonologueBubbleSide;
  density: MonologueBubbleDensity;
  /** Horizontal offset of the speech tail from the bubble's left edge in px. */
  tailOffsetPx: number;
  /** True when the bubble sits noticeably above the ear line (tight horizontal clearance). */
  elevated: boolean;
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
 * Computes an unobtrusive, head-hugging position for the pet's self-talk bubble.
 * - Keeps eyes, ears, and desk props clear on compact desktop windows (300–440px).
 * - Stays intimately anchored near the head on wide web / preview viewports (600–1200px)
 *   instead of drifting off to the far corner of the canvas.
 * - Mirrors cleanly to the left side when the pet peeks from the right screen edge.
 */
export function computeMonologueBubbleLayout(
  input: MonologueBubbleLayoutInput,
): MonologueBubbleLayoutResult {
  const stageW = Math.max(120, Number.isFinite(input.stageWidth) ? input.stageWidth : 360);
  const stageH = Math.max(100, Number.isFinite(input.stageHeight) ? input.stageHeight : 320);

  const density: MonologueBubbleDensity =
    stageW < 270 ? 'mini' : stageW < 470 ? 'compact' : 'regular';

  const edgePad = density === 'mini' ? 6 : density === 'compact' ? 8 : 14;
  const side: MonologueBubbleSide = input.peekEdge === 'right' ? 'left' : 'right';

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

  const gapX = density === 'mini' ? 5 : density === 'compact' ? 8 : 14;
  const availableBeside =
    side === 'right'
      ? Math.max(0, stageW - edgePad - (head.rightX + gapX))
      : Math.max(0, head.leftX - gapX - edgePad);

  const minMaxW = density === 'mini' ? 108 : density === 'compact' ? 132 : 158;
  const capMaxW = density === 'mini' ? 148 : density === 'compact' ? 184 : 226;

  // Prefer the clear open pocket beside the head; if too narrow, allow a controlled maxWidth
  // and lift the bubble slightly above the ear line so it never covers eyes or ears.
  const preferredMaxW =
    availableBeside >= minMaxW
      ? clamp(Math.round(availableBeside), minMaxW, capMaxW)
      : clamp(Math.round(stageW * (density === 'mini' ? 0.56 : 0.46)), minMaxW, capMaxW);
  const maxWidthPx = Math.min(preferredMaxW, Math.max(96, Math.round(stageW - edgePad * 2)));

  const estW =
    typeof input.bubbleWidth === 'number' && Number.isFinite(input.bubbleWidth) && input.bubbleWidth > 8
      ? Math.min(maxWidthPx, input.bubbleWidth)
      : Math.min(maxWidthPx, density === 'mini' ? 130 : density === 'compact' ? 166 : 204);
  const estH =
    typeof input.bubbleHeight === 'number' && Number.isFinite(input.bubbleHeight) && input.bubbleHeight > 8
      ? input.bubbleHeight
      : density === 'mini'
        ? 34
        : density === 'compact'
          ? 42
          : 48;

  // Horizontal placement: hug the side of the head rather than flying to the far viewport edge.
  let rawLeft: number;
  if (side === 'right') {
    rawLeft = head.rightX + gapX;
  } else {
    rawLeft = head.leftX - gapX - estW;
  }
  const maxLeft = Math.max(edgePad, stageW - edgePad - estW);
  const leftPx = Math.round(clamp(rawLeft, edgePad, maxLeft));

  // Check if horizontal clamping pulled the bubble over the head's outer silhouette.
  const horizOverlapPx =
    side === 'right'
      ? Math.max(0, head.rightX + 4 - leftPx)
      : Math.max(0, leftPx + estW - (head.leftX - 4));
  const elevated = horizOverlapPx > 6;

  // Vertical placement:
  // - When beside the head cleanly: align its lower third near the ear/temple height so the tail
  //   naturally points right at the pet's upper cheek/ear.
  // - When horizontally tight (compact desktop window): float cleanly above the ear tip so it
  //   frames the head without covering the ear or eyes.
  const tailHeight = 8;
  let rawTop: number;
  if (elevated) {
    rawTop = head.topY - estH - tailHeight + 6;
  } else {
    rawTop = head.cheekY - estH - 4;
  }
  const maxTop = Math.max(edgePad, stageH - edgePad - estH - tailHeight);
  const topPx = Math.round(clamp(rawTop, edgePad, maxTop));

  // Aim the speech tail toward the pet's upper ear/temple while staying comfortably inside the
  // rounded bubble corners (at least 16px from each corner).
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
  const tailOffsetPx = Math.round(clamp(preferredTail, minTail, maxTail));

  return {
    leftPx,
    topPx,
    maxWidthPx,
    side,
    density,
    tailOffsetPx,
    elevated,
  };
}
