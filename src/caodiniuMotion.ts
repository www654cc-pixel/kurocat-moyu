/**
 * Pure Caodiniu ("草地牛") kinematics, deadpan expression envelopes,
 * and meme-authentic idle/reaction curves.
 *
 * Kept strictly DOM/Three.js-free so every motion curve and safety clamp is
 * deterministically verified via `node:test`.
 */

export type CaodiniuIdleKind =
  | 'emoSigh'
  | 'sideGlare'
  | 'ruminate'
  | 'earWiggle'
  | 'slowBlink'
  | 'tilt'
  | 'look'
  | 'stretch';

export interface CaodiniuSighSample {
  /** 0..1 body slump / shoulder drop ("摆烂牛 / emo牛"). */
  slump: number;
  /** 0..1 deepened brow furrow weight. */
  furrow: number;
  /** -1..1 gentle inhale-then-exhale chest swell. */
  breath: number;
  /** Subtle chin dip pitch offset (radians). */
  headPitch: number;
}

export interface CaodiniuGlareSample {
  /** 0..1 intensity of suspicious side-eye glare ("谁在说我坏话"). */
  intensity: number;
  /** -1..1 horizontal gaze offset toward glare side. */
  gazeX: number;
  /** -1..1 head yaw toward glare side. */
  headYaw: number;
  /** 0..1 extra narrowed brow furrow on glare. */
  furrow: number;
  /** -1..1 slight skeptical asymmetry on the outer brow. */
  asymBrow: number;
}

export interface CaodiniuRuminateSample {
  /** 0..1 unbothered grass-cud chew amount. */
  chewAmt: number;
  /** -1..1 gentle lateral jaw sway. */
  jawShiftX: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Heavy deadpan "emo牛 / 我哪敢说话" sigh envelope (`actU` in 0..1):
 * Brief solemn inhale -> slow heavy shoulder slump & deeper brow furrow -> calm recovery.
 */
export function sampleCaodiniuSigh(actU: number): CaodiniuSighSample {
  const u = clamp(actU, 0, 1);
  const inhale = smoothstep(0.0, 0.22, u) * (1 - smoothstep(0.22, 0.42, u));
  const slump = smoothstep(0.24, 0.56, u) * (1 - smoothstep(0.76, 1.0, u));
  const furrow = clamp(inhale * 0.25 + slump * 0.85, 0, 1);
  const breath = inhale * 0.75 - slump * 0.65;
  const headPitch = -inhale * 0.045 + slump * 0.11;
  return { slump, furrow, breath, headPitch };
}

/**
 * Signature suspicious sideways glare ("谁在说我坏话 / 你看你又急") (`actU` in 0..1):
 * Eyes dart to `side` first, followed by a subtle serious head turn & sharpened brow angle.
 */
export function sampleCaodiniuGlare(actU: number, side: -1 | 1): CaodiniuGlareSample {
  const u = clamp(actU, 0, 1);
  const envIn = smoothstep(0.0, 0.16, u);
  const envOut = 1 - smoothstep(0.80, 1.0, u);
  const intensity = envIn * envOut;
  const headEnv = smoothstep(0.10, 0.30, u) * (1 - smoothstep(0.76, 1.0, u));
  return {
    intensity,
    gazeX: side * intensity * 0.92,
    headYaw: side * headEnv * 0.20,
    furrow: intensity * 0.78,
    asymBrow: side * intensity * 0.45,
  };
}

/**
 * Unbothered cow rumination / grass chew (`actU` in 0..1) while maintaining
 * 100% serious furrowed eyebrows.
 */
export function sampleCaodiniuRuminate(actU: number): CaodiniuRuminateSample {
  const u = clamp(actU, 0, 1);
  const env = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.84, 1.0, u));
  const phase = u * 4.0 * Math.PI * 2;
  const chewAmt = env * (0.5 - 0.5 * Math.cos(phase));
  const jawShiftX = env * Math.sin(phase * 0.5) * 0.65;
  return { chewAmt, jawShiftX };
}

/**
 * Authentic 草地牛 idle vignette pool:
 * Replaces feline paw-grooming & bread-kneading with emo sighs, suspicious side-glares,
 * deadpan grass rumination, cow ear flicks, and slow solemn blinks.
 */
export function getCaodiniuIdlePool(idleSec: number): readonly CaodiniuIdleKind[] {
  if (idleSec > 7.5) {
    return ['emoSigh', 'sideGlare', 'sideGlare', 'ruminate', 'earWiggle', 'slowBlink', 'tilt', 'stretch'];
  }
  return ['sideGlare', 'emoSigh', 'ruminate', 'earWiggle', 'slowBlink', 'tilt', 'look'];
}

/**
 * Shapes feline head pose into 草地牛's weighted, stubborn-yet-earnest deadpan poise.
 */
export function shapeCaodiniuHeadPose(raw: {
  yaw: number;
  pitch: number;
  roll: number;
  crossAmt: number;
  petActive: boolean;
  sleepAmt: number;
}): { yaw: number; pitch: number; roll: number } {
  const yaw = raw.yaw * 0.86;
  // Slightly chin-tucked serious stare ("严肃盯人") that softens gently when petted
  const pitch =
    raw.pitch * 0.88 +
    0.025 +
    (raw.petActive ? 0.032 : 0) +
    raw.sleepAmt * 0.035 -
    raw.crossAmt * 0.05;
  const roll = raw.roll * 0.82;
  return { yaw, pitch, roll };
}
