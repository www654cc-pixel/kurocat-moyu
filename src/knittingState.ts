/**
 * Lightweight global-shared knitting progress & wearable Santa Hat persistence.
 * Zero external dependencies, ~150-byte localStorage footprint, 30s write throttling.
 */

export const KNITTING_STORAGE_KEY = 'kurocat_knitting_v1';
export const KNITTING_TARGET_SECONDS = 90 * 60; // 1.5 hours (90 minutes) = 5,400 seconds
export const KNITTING_MAX_SESSION_SECONDS = 18 * 60; // 18 min post-unlock fun-knitting cap -> then 0-FPS sleep (never cuts off before unlock!)

export type KnittingStage = 0 | 1 | 2 | 3;

export interface KnittingPersistedState {
  /** Whether resting cat knits before sleeping (default true). */
  enabled: boolean;
  /** Cumulative seconds spent knitting across all cats (shared globally). */
  totalSeconds: number;
  /** Unlocked automatically when totalSeconds >= KNITTING_TARGET_SECONDS. */
  santaHatUnlocked: boolean;
  /** Whether the handmade Santa Hat is currently worn on the cat's head. */
  wearSantaHat: boolean;
  /** Whether the user has explicitly closed the one-time unlock bubble (never repeats once true). */
  santaHatBubbleDismissed: boolean;
  /** Total knitting sessions started (for subtle cozy stats). */
  sessionsCount: number;
}

export interface KnittingSnapshot extends KnittingPersistedState {
  targetSeconds: number;
  /** Normalized progress in [0, 1]. */
  progress: number;
  /** Visual growth stage: 0=brim cast-on, 1=crimson body, 2=curved cone tip, 3=finished Santa hat. */
  stage: KnittingStage;
  /** True while the cat is actively knitting right now. */
  active: boolean;
  /** Seconds knitted in the current uninterrupted rest session. */
  sessionSeconds: number;
}

export const DEFAULT_KNITTING_PERSISTED: KnittingPersistedState = {
  enabled: true,
  totalSeconds: 0,
  santaHatUnlocked: false,
  wearSantaHat: false,
  santaHatBubbleDismissed: false,
  sessionsCount: 0,
};

export function resolveKnittingStage(progress: number, unlocked: boolean): KnittingStage {
  if (unlocked || progress >= 1) return 3;
  if (progress >= 0.65) return 2;
  if (progress >= 0.25) return 1;
  return 0;
}

export function normalizeKnittingPersisted(raw: unknown): KnittingPersistedState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_KNITTING_PERSISTED };
  }
  const obj = raw as Record<string, unknown>;
  const enabled = obj.enabled === undefined ? true : Boolean(obj.enabled);
  const rawSec = Number(obj.totalSeconds);
  const totalSeconds = Number.isFinite(rawSec) && rawSec > 0 ? Math.min(KNITTING_TARGET_SECONDS * 99, rawSec) : 0;
  const santaHatUnlocked = Boolean(obj.santaHatUnlocked) || totalSeconds >= KNITTING_TARGET_SECONDS;
  const wearSantaHat = santaHatUnlocked && Boolean(obj.wearSantaHat);
  const santaHatBubbleDismissed = santaHatUnlocked && Boolean(obj.santaHatBubbleDismissed);
  const rawSessions = Number(obj.sessionsCount);
  const sessionsCount = Number.isFinite(rawSessions) && rawSessions > 0 ? Math.floor(rawSessions) : 0;
  return {
    enabled,
    totalSeconds,
    santaHatUnlocked,
    wearSantaHat,
    santaHatBubbleDismissed,
    sessionsCount,
  };
}

/**
 * Monotonic merge for cross-window / host knitting state sync:
 * - `totalSeconds` & `sessionsCount` never regress backwards
 * - `santaHatUnlocked` is sticky true once unlocked
 * - `santaHatBubbleDismissed` is one-time sticky true once dismissed
 * - `wearSantaHat` & `enabled` honor explicit incoming updates (gated by unlock)
 */
export function mergeKnittingPersisted(
  base: KnittingPersistedState,
  incoming: unknown,
): KnittingPersistedState {
  const cur = normalizeKnittingPersisted(base);
  if (!incoming || typeof incoming !== 'object') {
    return cur;
  }
  const obj = incoming as Record<string, unknown>;
  const rawSec = Number(obj.totalSeconds);
  const incSec = Number.isFinite(rawSec) && rawSec > 0 ? Math.min(KNITTING_TARGET_SECONDS * 99, rawSec) : 0;
  const totalSeconds = Math.max(cur.totalSeconds, incSec);
  const rawSessions = Number(obj.sessionsCount);
  const incSessions = Number.isFinite(rawSessions) && rawSessions > 0 ? Math.floor(rawSessions) : 0;
  const sessionsCount = Math.max(cur.sessionsCount, incSessions);
  const santaHatUnlocked =
    cur.santaHatUnlocked || Boolean(obj.santaHatUnlocked) || totalSeconds >= KNITTING_TARGET_SECONDS;
  const santaHatBubbleDismissed =
    santaHatUnlocked && (cur.santaHatBubbleDismissed || Boolean(obj.santaHatBubbleDismissed));
  const wearSantaHat =
    santaHatUnlocked && (obj.wearSantaHat !== undefined ? Boolean(obj.wearSantaHat) : cur.wearSantaHat);
  const enabled = obj.enabled !== undefined ? Boolean(obj.enabled) : cur.enabled;
  return {
    enabled,
    totalSeconds,
    santaHatUnlocked,
    wearSantaHat,
    santaHatBubbleDismissed,
    sessionsCount,
  };
}

export function buildKnittingSnapshot(
  persisted: KnittingPersistedState,
  runtime: { active?: boolean; sessionSeconds?: number; targetSeconds?: number } = {},
): KnittingSnapshot {
  const targetSeconds = Math.max(1, runtime.targetSeconds ?? KNITTING_TARGET_SECONDS);
  const progress = Math.max(0, Math.min(1, persisted.totalSeconds / targetSeconds));
  const unlocked = persisted.santaHatUnlocked || progress >= 1;
  return {
    ...persisted,
    santaHatUnlocked: unlocked,
    wearSantaHat: unlocked && persisted.wearSantaHat,
    santaHatBubbleDismissed: unlocked && persisted.santaHatBubbleDismissed,
    targetSeconds,
    progress,
    stage: resolveKnittingStage(progress, unlocked),
    active: Boolean(runtime.active),
    sessionSeconds: Math.max(0, runtime.sessionSeconds ?? 0),
  };
}

export function loadKnittingPersisted(storageKey = KNITTING_STORAGE_KEY): KnittingPersistedState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...DEFAULT_KNITTING_PERSISTED };
    return normalizeKnittingPersisted(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_KNITTING_PERSISTED };
  }
}

export function saveKnittingPersisted(state: KnittingPersistedState, storageKey = KNITTING_STORAGE_KEY): void {
  try {
    const clean = normalizeKnittingPersisted(state);
    window.localStorage.setItem(storageKey, JSON.stringify(clean));
  } catch {
    // Ignore restricted/private storage environments
  }
}

export function formatKnittingDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  if (m > 0) {
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface KnittingPoseTargets {
  pawL: Vec3Like;
  pawR: Vec3Like;
  stitchCenter: Vec3Like;
  yarnHome: Vec3Like;
  yarnCtrl: Vec3Like;
}

/**
 * Computes world-space 3D knitting paw targets, needle stitch center, and collision-free
 * yarn-ball placement for a given cat home position and stitch phase.
 *
 * Keeps both paws visibly animated above the keyboard and in front of the torso, places the
 * stitch crossing cleanly below the collar fish tag, and seats the yarn ball clear of both
 * the cat's left hip and MoyuBox's left-side desk coffee cup across all keyboard layouts.
 */
export function computeKnittingPoseTargets(
  homePos: Vec3Like,
  knitPhase: number,
  opts: { coffeeCupVisible?: boolean } = {},
): KnittingPoseTargets {
  const s1 = Math.sin(knitPhase);
  const c1 = Math.cos(knitPhase);
  const s2 = Math.sin(knitPhase * 2.0);
  const scoopLift = Math.max(0, -c1);
  const pullDip = Math.max(0, s1);

  // Left paw steadies the working needle at chest height with rhythmic counterweight bob
  const pawL: Vec3Like = {
    x: homePos.x - 0.305 + c1 * 0.028,
    y: 0.565 + s2 * 0.022 - pullDip * 0.020,
    z: homePos.z + 0.840 + s1 * 0.028,
  };

  // Right paw drives the active looping stitch motion: dip -> scoop yarn -> lift & pull through
  const pawR: Vec3Like = {
    x: homePos.x + 0.305 - s1 * 0.068 + s2 * 0.020,
    y: 0.575 + s1 * 0.074 + scoopLift * 0.036,
    z: homePos.z + 0.855 + c1 * 0.052,
  };

  // Needle X-crossing sits cleanly above the WIP hat, below the collar tag, and well above the keyboard
  const stitchCenter: Vec3Like = {
    x: homePos.x + Math.sin(knitPhase * 0.5) * 0.016,
    y: 0.695 + s1 * 0.018,
    z: homePos.z + 0.900,
  };

  // Place yarn ball beside the cat's left hip with clean air gap from both dark fur and coffee cup (-1.18, 0.44)
  const yarnZOffset = opts.coffeeCupVisible ? 0.04 : 0.16;
  const yarnXOffset = opts.coffeeCupVisible ? -0.95 : -0.98;
  const yarnHome: Vec3Like = {
    x: homePos.x + yarnXOffset,
    y: 0.185,
    z: homePos.z + yarnZOffset,
  };

  // Forward catenary control point routes the yarn strand cleanly in front of the left forearm without clipping
  const yarnCtrl: Vec3Like = {
    x: homePos.x - 0.56,
    y: 0.42,
    z: homePos.z + 0.74,
  };

  return { pawL, pawR, stitchCenter, yarnHome, yarnCtrl };
}

export interface SantaHatBubbleLayoutInput {
  stageHeight: number;
  windowHeight: number;
  appliedHeadroomPx: number;
  desiredAnchorBottomPx: number;
  builtInHeadroomPx: number;
  agentVisible: boolean;
  agentStackHeight: number;
  bubbleHeight: number;
  stageWidth: number;
  minStageWidthForBubble: number;
  handoverActive: boolean;
  topMargin?: number;
  stackGap?: number;
}

export interface SantaHatBubbleLayoutResult {
  stackedAboveAgent: boolean;
  bottomPx: number;
  neededHeadroomLog: number;
  neededHorizLog: number;
}

/**
 * Computes the vertical bottom-anchor and required native window headroom for the
 * Santa Hat unlock bubble so it:
 * 1. Sits cleanly above the cat (or stacks cleanly above active AI companion bubbles).
 * 2. NEVER clips past the top edge of the viewport even on compact pet windows or
 *    when the window is parked against the top monitor bezel.
 * 3. Requests enough horizontal/vertical apron headroom on narrow windows so the text
 *    never collapses into a narrow vertical column.
 */
export function computeSantaHatBubbleLayout(
  input: SantaHatBubbleLayoutInput,
): SantaHatBubbleLayoutResult {
  const topMargin = Math.max(2, input.topMargin ?? 6);
  const stackGap = Math.max(2, input.stackGap ?? 6);
  const stageH = Math.max(1, input.stageHeight);
  const effectiveWinH = Math.max(
    stageH,
    input.windowHeight,
    stageH + Math.max(0, input.appliedHeadroomPx),
  );
  const bubbleH = Math.max(0, Math.ceil(input.bubbleHeight));
  const agentH = input.agentVisible ? Math.max(0, Math.ceil(input.agentStackHeight)) : 0;
  const stackedAboveAgent = input.agentVisible && agentH > 0;
  const stackOffset = stackedAboveAgent ? agentH + stackGap : 0;

  const desiredBottom = Math.max(0, Math.round(input.desiredAnchorBottomPx + stackOffset));
  const maxSafeBottom = Math.max(0, Math.floor(effectiveWinH - bubbleH - topMargin));
  const bottomPx = Math.min(desiredBottom, maxSafeBottom);

  const totalHeightAboveAnchor = bubbleH + stackOffset;
  const neededHeadroomLog =
    bubbleH > 0 ? Math.max(0, Math.ceil(totalHeightAboveAnchor - input.builtInHeadroomPx)) : 0;
  const neededHorizLog =
    !input.handoverActive
      ? Math.max(0, Math.ceil(input.minStageWidthForBubble - Math.max(1, input.stageWidth)))
      : 0;

  return {
    stackedAboveAgent,
    bottomPx,
    neededHeadroomLog,
    neededHorizLog,
  };
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * Normalizes a fixed-position overlay element's client bounding box into full-window
 * `[x0, y0, x1, y1]` coordinates in `[0, 1]` matching Rust's cursor hit-test space.
 */
export function normalizeOverlayRectForWindow(
  rect: RectLike | null | undefined,
  viewportWidth: number,
  viewportHeight: number,
  padPx = 6,
): [number, number, number, number] | null {
  if (!rect || rect.width < 4 || rect.height < 4) return null;
  const vw = Math.max(1, viewportWidth);
  const vh = Math.max(1, viewportHeight);
  const pad = Math.max(0, padPx);
  const x0 = Math.max(0, Math.min(1, (rect.left - pad) / vw));
  const y0 = Math.max(0, Math.min(1, (rect.top - pad) / vh));
  const x1 = Math.max(0, Math.min(1, (rect.right + pad) / vw));
  const y1 = Math.max(0, Math.min(1, (rect.bottom + pad) / vh));
  if (x1 <= x0 || y1 <= y0) return null;
  return [x0, y0, x1, y1];
}

/**
 * Merges a snapshot emitted by `KuroCatEngine3D.onKnittingChange` into the host's
 * persisted knitting state while guaranteeing that a user-dismissed Santa Hat bubble
 * can never be resurrected by a stale progress/hat/stop callback.
 */
export function applyKnittingEngineSnapshot(
  current: KnittingPersistedState,
  snap: KnittingPersistedState,
  reason: string,
): KnittingPersistedState {
  const cur = normalizeKnittingPersisted(current);
  const next = normalizeKnittingPersisted(snap);
  const isFirstUnlock = reason === 'unlock' && !cur.santaHatUnlocked && next.santaHatUnlocked;
  const santaHatUnlocked = cur.santaHatUnlocked || next.santaHatUnlocked;
  const santaHatBubbleDismissed =
    santaHatUnlocked &&
    (isFirstUnlock ? next.santaHatBubbleDismissed : cur.santaHatBubbleDismissed || next.santaHatBubbleDismissed);
  return {
    enabled: next.enabled,
    totalSeconds: Math.max(cur.totalSeconds, next.totalSeconds),
    santaHatUnlocked,
    wearSantaHat: santaHatUnlocked && next.wearSantaHat,
    santaHatBubbleDismissed,
    sessionsCount: Math.max(cur.sessionsCount, next.sessionsCount),
  };
}

