import { t } from './i18n';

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
  /** 0..1 — cup tilted, actually drinking. */
  sipTilt: number;
  /** 0..1 — blissful satisfied squint while sipping. */
  satisfy: number;
  /** Dream-mumble bubble text, or null when hidden. */
  dream: string | null;
  /** Pause the floating Zzz particles (eyes are open / drinking). */
  suppressZzz: boolean;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const PEEK_DUR = 4.6;
const SIP_DUR = 6.5;
const DREAM_DUR = 7.0;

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
  ) {
    this.dozeFor = fast ? 3.5 : 9;
  }

  public reset(): void {
    this.id = 'doze';
    this.t = 0;
    this.dozeFor = this.fast ? 3.5 : 9;
    this.lastSkit = 'doze';
  }

  public update(dt: number, active: boolean): MoyuSkitFrame {
    if (!active) {
      if (this.id !== 'doze' || this.t !== 0) this.reset();
      return { id: 'doze', peek: 0, look: 0, sip: 0, sipTilt: 0, satisfy: 0, dream: null, suppressZzz: false };
    }

    this.t += dt;
    if (this.id === 'doze' && this.t >= this.dozeFor) {
      const pool: MoyuSkitId[] = (['peek', 'sip', 'dream'] as const).filter((s) => s !== this.lastSkit);
      const next = pool[Math.floor(Math.random() * pool.length)];
      this.lastSkit = next;
      this.id = next;
      this.t = 0;
      if (next === 'dream') {
        this.dreamIndex = Math.floor(Math.random() * 4);
        this.dreamLine = this.dreamLines?.[this.dreamIndex] ?? t(`moyu.dream_${this.dreamIndex + 1}`);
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
      return { id: 'peek', peek, look, sip: 0, sipTilt: 0, satisfy: 0, dream: null, suppressZzz: peek > 0.2 };
    }

    if (this.id === 'sip') {
      const u = this.t / SIP_DUR;
      if (u >= 1) return this.finishSkit();
      const sip = smooth(0.10, 0.30, u) * (1 - smooth(0.78, 1, u));
      const sipTilt = smooth(0.24, 0.36, u) * (1 - smooth(0.58, 0.72, u));
      const satisfy = smooth(0.24, 0.38, u) * (1 - smooth(0.64, 0.8, u));
      return { id: 'sip', peek: 0, look: 0, sip, sipTilt, satisfy, dream: null, suppressZzz: sip > 0.1 };
    }

    if (this.id === 'dream') {
      const u = this.t / DREAM_DUR;
      if (u >= 1) return this.finishSkit();
      const dream = u >= 0.06 && u <= 0.94 ? this.dreamLine : null;
      return { id: 'dream', peek: 0, look: 0, sip: 0, sipTilt: 0, satisfy: 0, dream, suppressZzz: false };
    }

    return { id: 'doze', peek: 0, look: 0, sip: 0, sipTilt: 0, satisfy: 0, dream: null, suppressZzz: false };
  }

  private finishSkit(): MoyuSkitFrame {
    this.id = 'doze';
    this.t = 0;
    this.dozeFor = this.fast ? 4 + Math.random() * 4 : 15 + Math.random() * 13;
    return { id: 'doze', peek: 0, look: 0, sip: 0, sipTilt: 0, satisfy: 0, dream: null, suppressZzz: false };
  }
}
