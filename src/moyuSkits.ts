import { t } from './i18n';
import type { MoyuCoffeeCupStyle } from './moyuVisualTypes';

/**
 * Moyu skit director — while slacking, the cat no longer just sleeps forever:
 * it randomly cycles doze → peek (lifts the sleep mask to check for the boss),
 * sip (raises the coffee for a blissful sip), dream (mumbles in its sleep).
 * Pure timeline logic shared by the 2D and 3D engines; each engine maps the
 * frame's parameters onto its own rigs.
 */

export type MoyuSkitId = 'doze' | 'peek' | 'sip' | 'dream';

export interface MoyuSkitFrame {
  id: MoyuSkitId;
  /** 0..1 — sleep mask pushed up onto the forehead & eyes opened. */
  peek: number;
  /** -1..1 — pupils scanning left/right for the boss during a peek. */
  look: number;
  /** 0..1 — coffee cup raised toward the mouth. */
  sip: number;
  /** 0..1 — left paw reach & cup-cradle blend (starts slightly before lift, releases after set-down). */
  sipGrip: number;
  /** 0..1 — cup tilted, actually drinking. */
  sipTilt: number;
  /** 0..1 — blissful satisfied squint while sipping. */
  satisfy: number;
  /** Dream-mumble bubble text, or null when hidden. */
  dream: string | null;
  /** Pause the floating Zzz particles (eyes are open / drinking). */
  suppressZzz: boolean;
}

export interface MoyuSkitOptions {
  /** Whether the coffee cup prop is currently enabled/visible on the desk. Defaults to true. */
  allowSip?: boolean;
}

export interface CoffeeCupSipProfile {
  /** Outer radius of the vessel body around grip height (in visual-local space). */
  vesselRadius: number;
  /** Local contact point on the cup rim / straw tip that meets the cat's lips. */
  drinkLocal: readonly [number, number, number];
  /** Local contact point on the cup handle/wall exterior where the left palm presses. */
  gripLocal: readonly [number, number, number];
  /** Unit outward normal from the cup surface at `gripLocal` (visual-local space). */
  gripNormal: readonly [number, number, number];
  /** Target cup rotation offsets [rx, ry, rz] (rad) at full sipTilt/sip. */
  tiltEuler: readonly [number, number, number];
}

const COFFEE_CUP_SIP_PROFILES: Record<MoyuCoffeeCupStyle, CoffeeCupSipProfile> = {
  // Classic ceramic mug: grip outside the -X loop handle; sip from smooth +X/-Z rim
  classic: {
    vesselRadius: 0.118,
    drinkLocal: [0.098, 0.244, -0.048],
    gripLocal: [-0.164, 0.132, 0.022],
    gripNormal: [-0.958, 0, 0.287],
    tiltEuler: [-0.22, 0, -0.44],
  },
  // Iced cold brew: cradle kraft sleeve exterior; gentle tilt so mint straw tip meets lips
  iced: {
    vesselRadius: 0.106,
    drinkLocal: [0.060, 0.436, 0.0],
    gripLocal: [-0.102, 0.134, 0.030],
    gripNormal: [-0.959, 0, 0.282],
    tiltEuler: [-0.12, 0, -0.15],
  },
  // Matcha chawan bowl: cradle wide outer waist; sip from smooth celadon rim
  matcha: {
    vesselRadius: 0.136,
    drinkLocal: [0.100, 0.208, -0.070],
    gripLocal: [-0.134, 0.118, 0.036],
    gripNormal: [-0.966, 0, 0.260],
    tiltEuler: [-0.24, 0, -0.36],
  },
  // Pink cat-ear mug: yaw counters visual rotY +0.26 & modest tilt keeps front rim ears well clear of nose
  catmug: {
    vesselRadius: 0.115,
    drinkLocal: [0.042, 0.234, -0.094],
    gripLocal: [-0.162, 0.128, 0.022],
    gripNormal: [-0.958, 0, 0.287],
    tiltEuler: [-0.14, -0.24, -0.28],
  },
  // Insulated thermos: cradle sleek anodized barrel; sip from front-back flip rim
  thermos: {
    vesselRadius: 0.108,
    drinkLocal: [0.062, 0.296, -0.072],
    gripLocal: [-0.102, 0.136, 0.030],
    gripNormal: [-0.959, 0, 0.282],
    tiltEuler: [-0.22, 0, -0.32],
  },
};

export function getCoffeeCupSipProfile(style: MoyuCoffeeCupStyle): CoffeeCupSipProfile {
  return COFFEE_CUP_SIP_PROFILES[style] ?? COFFEE_CUP_SIP_PROFILES.classic;
}

export function computeSipLiftArc(sip: number, height = 0.085): number {
  const s = Math.max(0, Math.min(1, sip));
  return Math.sin(s * Math.PI) * height;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

const PEEK_DUR = 4.6;
const SIP_DUR = 6.5;
const DREAM_DUR = 7.0;

const IDLE_FRAME: MoyuSkitFrame = {
  id: 'doze',
  peek: 0,
  look: 0,
  sip: 0,
  sipGrip: 0,
  sipTilt: 0,
  satisfy: 0,
  dream: null,
  suppressZzz: false,
};

export class MoyuSkitDirector {
  private id: MoyuSkitId = 'doze';
  private t = 0;
  private dozeFor: number;
  private lastSkit: MoyuSkitId = 'doze';
  private dreamLine = '';
  private dreamIndex = 0;

  /** `fast` shortens doze gaps for the dev preview so skits are easy to review. */
  constructor(
    private readonly fast = false,
    private readonly dreamLines?: readonly string[],
    private readonly pickDreamLine?: () => string | null,
  ) {
    this.dozeFor = fast ? 3.5 : 9;
  }

  public reset(): void {
    this.id = 'doze';
    this.t = 0;
    this.dozeFor = this.fast ? 3.5 : 9;
    this.lastSkit = 'doze';
  }

  public update(dt: number, active: boolean, options?: MoyuSkitOptions): MoyuSkitFrame {
    if (!active) {
      if (this.id !== 'doze' || this.t !== 0) this.reset();
      return { ...IDLE_FRAME };
    }

    const allowSip = options?.allowSip ?? true;
    if (this.id === 'sip' && !allowSip) {
      return this.finishSkit();
    }

    this.t += dt;
    if (this.id === 'doze' && this.t >= this.dozeFor) {
      const candidates: readonly MoyuSkitId[] = allowSip ? ['peek', 'sip', 'dream'] : ['peek', 'dream'];
      const filtered = candidates.filter((s) => s !== this.lastSkit);
      const pool = filtered.length > 0 ? filtered : candidates;
      const next = pool[Math.floor(Math.random() * pool.length)];
      this.lastSkit = next;
      this.id = next;
      this.t = 0;
      if (next === 'dream') {
        const custom = this.pickDreamLine?.();
        if (custom) {
          this.dreamLine = custom;
        } else {
          this.dreamIndex = Math.floor(Math.random() * 4);
          this.dreamLine = this.dreamLines?.[this.dreamIndex] ?? t(`moyu.dream_${this.dreamIndex + 1}`);
        }
      }
    }

    if (this.id === 'peek') {
      const u = this.t / PEEK_DUR;
      if (u >= 1) return this.finishSkit();
      const peek = smooth(0, 0.16, u) * (1 - smooth(0.84, 1, u));
      // Glance left… then right… then pull the mask back down
      const look =
        -1 * (smooth(0.18, 0.32, u) - smooth(0.40, 0.52, u)) +
        1 * (smooth(0.52, 0.64, u) - smooth(0.74, 0.86, u));
      return {
        id: 'peek',
        peek,
        look,
        sip: 0,
        sipGrip: 0,
        sipTilt: 0,
        satisfy: 0,
        dream: null,
        suppressZzz: peek > 0.2,
      };
    }

    if (this.id === 'sip') {
      const u = this.t / SIP_DUR;
      if (u >= 1) return this.finishSkit();
      const sipGrip = smooth(0.0, 0.12, u) * (1 - smooth(0.86, 1.0, u));
      const sip = smooth(0.10, 0.30, u) * (1 - smooth(0.78, 1.0, u));
      const sipTilt = smooth(0.24, 0.36, u) * (1 - smooth(0.58, 0.72, u));
      const satisfy = smooth(0.24, 0.38, u) * (1 - smooth(0.64, 0.8, u));
      return {
        id: 'sip',
        peek: 0,
        look: 0,
        sip,
        sipGrip,
        sipTilt,
        satisfy,
        dream: null,
        suppressZzz: sip > 0.1,
      };
    }

    if (this.id === 'dream') {
      const u = this.t / DREAM_DUR;
      if (u >= 1) return this.finishSkit();
      const dream = u >= 0.06 && u <= 0.94 ? this.dreamLine : null;
      return {
        id: 'dream',
        peek: 0,
        look: 0,
        sip: 0,
        sipGrip: 0,
        sipTilt: 0,
        satisfy: 0,
        dream,
        suppressZzz: false,
      };
    }

    return { ...IDLE_FRAME };
  }

  private finishSkit(): MoyuSkitFrame {
    this.id = 'doze';
    this.t = 0;
    this.dozeFor = this.fast ? 4 + Math.random() * 4 : 15 + Math.random() * 13;
    return { ...IDLE_FRAME };
  }
}
