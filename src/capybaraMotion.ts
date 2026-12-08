/**
 * Pure Capybara ("卡皮巴拉") kinematics, tangerine head-balance spring physics,
 * and species-authentic idle/reaction envelopes.
 *
 * Kept strictly DOM/Three.js-free so every motion curve and safety clamp is
 * deterministically verified via `node:test`.
 */

export type CapybaraIdleKind =
  | 'zenChew'
  | 'earWiggle'
  | 'slowBlink'
  | 'tilt'
  | 'look'
  | 'doze'
  | 'yawn'
  | 'stretch';

export interface TangerinePhysicsState {
  /** Horizontal slide along crown X (headMount local units, clamped to crown shelf). */
  offsetX: number;
  velX: number;
  /** Forward/back slide along crown Z (headMount local units). */
  offsetZ: number;
  velZ: number;
  /** Vertical bounce hop above resting crown contact (>= 0). */
  hopY: number;
  velY: number;
  /** Visual roll/pitch tilt induced by inertial slip (radians). */
  tiltZ: number;
  tiltX: number;
  /** Subtle leaf flutter phase (radians). */
  leafPhase: number;
}

export interface TangerinePhysicsInput {
  dt: number;
  headRoll: number;
  headPitch: number;
  headYaw: number;
  /** Transient impulse on keystroke, petting rub, celebrate hop, or boop. */
  bounceImpulse: number;
  /** Sideways swing velocity during scruff drag or dizzy wobble. */
  lateralAccel: number;
  /** True while petting/scratching head for gentle playful wobble. */
  petting: boolean;
  /** True when angry/mildly huffed so tangerine tilts stubbornly. */
  crossAmt: number;
  /** Sleep/Moyu calm damping (0..1). */
  sleepAmt: number;
}

export interface CapybaraChewSample {
  /** 0..1 cyclic jaw/muzzle munch openness. */
  chewAmt: number;
  /** Subtle cheek puff expansion (0..1). */
  cheekPuff: number;
  /** Micro vertical mouth bob (-1..1). */
  mouthBob: number;
}

export interface CapybaraEarWiggleSample {
  leftFlutter: number;
  rightFlutter: number;
}

export const CAPYBARA_MAX_CROWN_OFFSET_X = 0.075;
export const CAPYBARA_MAX_CROWN_OFFSET_Z = 0.055;
export const CAPYBARA_MAX_HOP_Y = 0.14;

export function createInitialTangerinePhysics(): TangerinePhysicsState {
  return {
    offsetX: 0,
    velX: 0,
    offsetZ: 0,
    velZ: 0,
    hopY: 0,
    velY: 0,
    tiltZ: 0,
    tiltX: 0,
    leafPhase: 0,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Steps 2nd-order damped balance physics for the head-perched tangerine.
 * Guarantees finite, smoothly bounded offsets so the tangerine wobbles
 * expressively with head motion without ever detaching or clipping into ears.
 */
export function stepTangerinePhysics(
  state: TangerinePhysicsState,
  input: TangerinePhysicsInput,
): TangerinePhysicsState {
  const dt = clamp(Number.isFinite(input.dt) ? input.dt : 0, 0, 0.05);
  if (dt <= 0) return state;

  const sleepCalm = clamp(input.sleepAmt, 0, 1);
  const cross = clamp(input.crossAmt, 0, 1);

  // Target equilibrium shifts slightly down-slope when the head tilts, while
  // spring stiffness keeps it seated cleanly on the flat capybara crown.
  const targetX = clamp(
    -input.headRoll * 0.085 + cross * 0.018 + (input.petting ? Math.sin(state.leafPhase * 2.4) * 0.012 : 0),
    -CAPYBARA_MAX_CROWN_OFFSET_X * 0.85,
    CAPYBARA_MAX_CROWN_OFFSET_X * 0.85,
  );
  const targetZ = clamp(
    input.headPitch * 0.068,
    -CAPYBARA_MAX_CROWN_OFFSET_Z * 0.85,
    CAPYBARA_MAX_CROWN_OFFSET_Z * 0.85,
  );

  // Sub-step integration for numerical stability even at low FPS
  const steps = dt > 0.018 ? 2 : 1;
  const h = dt / steps;

  let offsetX = state.offsetX;
  let velX = state.velX + clamp(input.lateralAccel, -4, 4) * dt * 0.42;
  let offsetZ = state.offsetZ;
  let velZ = state.velZ;
  let hopY = state.hopY;
  let velY = state.velY + clamp(input.bounceImpulse, 0, 2.2) * 0.42;

  const kSlide = 34;
  const dSlide = 7.4 + sleepCalm * 2.2;
  const gravity = 3.8;

  for (let i = 0; i < steps; i++) {
    const ax = (targetX - offsetX) * kSlide - velX * dSlide;
    velX += ax * h;
    offsetX += velX * h;

    if (offsetX > CAPYBARA_MAX_CROWN_OFFSET_X) {
      offsetX = CAPYBARA_MAX_CROWN_OFFSET_X;
      if (velX > 0) velX *= -0.25;
    } else if (offsetX < -CAPYBARA_MAX_CROWN_OFFSET_X) {
      offsetX = -CAPYBARA_MAX_CROWN_OFFSET_X;
      if (velX < 0) velX *= -0.25;
    }

    const az = (targetZ - offsetZ) * kSlide - velZ * dSlide;
    velZ += az * h;
    offsetZ += velZ * h;

    if (offsetZ > CAPYBARA_MAX_CROWN_OFFSET_Z) {
      offsetZ = CAPYBARA_MAX_CROWN_OFFSET_Z;
      if (velZ > 0) velZ *= -0.25;
    } else if (offsetZ < -CAPYBARA_MAX_CROWN_OFFSET_Z) {
      offsetZ = -CAPYBARA_MAX_CROWN_OFFSET_Z;
      if (velZ < 0) velZ *= -0.25;
    }

    // Vertical hop with soft cushion landing on fuzzy forehead
    if (hopY > 0 || velY > 0) {
      velY -= gravity * h;
      hopY += velY * h;
      if (hopY <= 0) {
        hopY = 0;
        velY = velY < -0.18 ? -velY * 0.24 : 0;
      } else if (hopY > CAPYBARA_MAX_HOP_Y) {
        hopY = CAPYBARA_MAX_HOP_Y;
        if (velY > 0) velY *= -0.2;
      }
    }
  }

  // Rolling angle matches lateral displacement on spherical orange radius (~0.13)
  const tiltZ = clamp(-offsetX * 3.4 - velX * 0.22 + cross * 0.08, -0.34, 0.34);
  const tiltX = clamp(offsetZ * 3.2 + velZ * 0.20, -0.26, 0.26);

  const leafRate = 1.6 + (input.petting ? 2.4 : 0) + Math.min(2.5, Math.abs(velX) * 6 + hopY * 14);
  const leafPhase = (state.leafPhase + dt * leafRate) % (Math.PI * 200);

  return {
    offsetX,
    velX,
    offsetZ,
    velZ,
    hopY,
    velY,
    tiltZ,
    tiltX,
    leafPhase,
  };
}

/**
 * Calm, rhythmic Capybara grass-chewing / munching envelope (`actU` in 0..1).
 * Produces 4–5 gentle unhurried chews with soft ease-in and ease-out.
 */
export function sampleCapybaraZenChew(actU: number): CapybaraChewSample {
  const u = clamp(actU, 0, 1);
  const envIn = u < 0.12 ? u / 0.12 : 1;
  const envOut = u > 0.86 ? (1 - u) / 0.14 : 1;
  const env = envIn * envOut;
  const cycles = 4.5;
  const phase = u * cycles * Math.PI * 2;
  const wave = 0.5 - 0.5 * Math.cos(phase);
  const chewAmt = env * wave;
  const cheekPuff = env * (0.35 + 0.65 * Math.max(0, Math.sin(phase - 0.5)));
  const mouthBob = env * Math.sin(phase);
  return { chewAmt, cheekPuff, mouthBob };
}

/**
 * Authentic quick capybara double ear-flutter (`actU` in 0..1).
 * Real capybaras do a crisp little side-ear shake while keeping their face 100% stoic.
 */
export function sampleCapybaraEarWiggle(actU: number, side: -1 | 1): CapybaraEarWiggleSample {
  const u = clamp(actU, 0, 1);
  const env = Math.sin(u * Math.PI);
  const flutter = Math.sin(u * Math.PI * 6) * env;
  if (side < 0) {
    return { leftFlutter: flutter, rightFlutter: flutter * 0.35 };
  }
  return { leftFlutter: flutter * 0.35, rightFlutter: flutter };
}

/**
 * Capybara-authentic idle vignette pool.
 * Deliberately excludes cat-only behaviors (paw ear-grooming, bread kneading, tail wag)
 * and replaces them with zen chewing, ear wiggles, slow serene blinks, dozing, and stretches.
 */
export function getCapybaraIdlePool(idleSec: number): readonly CapybaraIdleKind[] {
  if (idleSec > 7.5) {
    return ['zenChew', 'zenChew', 'earWiggle', 'slowBlink', 'slowBlink', 'tilt', 'look', 'stretch', 'yawn'];
  }
  return ['zenChew', 'earWiggle', 'slowBlink', 'slowBlink', 'tilt', 'look'];
}

/**
 * Damps feline head/body responsiveness into Capybara's famously unbothered,
 * heavy-centered zen posture without making typing or interaction feel sluggish.
 */
export function shapeCapybaraHeadPose(raw: {
  yaw: number;
  pitch: number;
  roll: number;
  crossAmt: number;
  petActive: boolean;
  sleepAmt: number;
}): { yaw: number; pitch: number; roll: number } {
  // Slightly calmer lateral swivel & roll, gentle dignified chin angle,
  // and serene melted head drop when petted or dozing.
  const calmMul = 0.78;
  const yaw = raw.yaw * calmMul;
  const pitch =
    raw.pitch * 0.84 +
    (raw.petActive ? 0.045 : 0) +
    raw.sleepAmt * 0.03 -
    raw.crossAmt * 0.04;
  const roll = raw.roll * 0.72;
  return { yaw, pitch, roll };
}
