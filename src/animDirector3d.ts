import { approach, clamp, mix, smoothstep, Spring1D } from './keyboard3d';

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const x = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutElasticSoft(t: number): number {
  const x = clamp(t, 0, 1);
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * ((Math.PI * 2) / 3)) + 1;
}

export function anticipatePop(t: number, antFrac = 0.18, antDepth = 0.14): number {
  const x = clamp(t, 0, 1);
  if (x < antFrac) {
    const u = x / antFrac;
    return -antDepth * Math.sin(u * Math.PI);
  }
  const u = (x - antFrac) / Math.max(1e-4, 1 - antFrac);
  return easeOutBack(u, 1.35);
}

/**
 * 3D Secondary Physics & Living Motion Choreographer:
 * - Independent L/R inertial ear lag springs + acoustic ear radar flicks
 * - Per-paw keystrike / kneading impact compression springs
 * - 2-phase asymmetric chest & shoulder breathing (incremental phase accumulation)
 * - Calm micro-saccade eye darts & asymmetric single/double-blink scheduler
 * - Whisker fan spring + Moyu celebration hop
 */
export class AnimDirector3D {
  public readonly earLagL = new Spring1D(0, 6.2, 0.48);
  public readonly earLagR = new Spring1D(0, 6.2, 0.48);
  public readonly earPitchLagL = new Spring1D(0, 5.8, 0.52);
  public readonly earPitchLagR = new Spring1D(0, 5.8, 0.52);

  public readonly pawSquashL = new Spring1D(0, 9.5, 0.44);
  public readonly pawSquashR = new Spring1D(0, 9.5, 0.44);

  public readonly whiskerSpring = new Spring1D(0, 7.0, 0.52);
  public readonly celebrateHop = new Spring1D(0, 5.5, 0.42);
  public celebrateUntil = -100;

  private prevYaw = 0;
  private prevPitch = -0.04;
  private prevRoll = 0;
  private hasPrevHead = false;

  private nextAcousticTwitchAt = 5.2;
  private acousticEndAt = -100;
  private acousticSide: -1 | 1 = 1;

  private breathPhase = 0;

  private saccadeTargetX = 0;
  private saccadeTargetY = 0;
  private saccadeX = 0;
  private saccadeY = 0;
  private nextSaccadeAt = 1.6;

  private nextBlinkAt = 2.8;
  private blinkStartAt = -100;
  private blinkDur = 0.17;
  private doubleBlinkQueued = false;

  public kickPawImpact(side: -1 | 1, strength = 1.0): void {
    const s = clamp(strength, 0.1, 2.0);
    if (side < 0) {
      this.pawSquashL.kick(4.6 * s);
    } else {
      this.pawSquashR.kick(4.6 * s);
    }
  }

  public triggerCelebrate(t: number, dur = 1.35): void {
    this.celebrateHop.kick(3.4);
    this.celebrateUntil = Math.max(this.celebrateUntil, t + dur);
    this.earLagL.kick(1.8);
    this.earLagR.kick(-1.8);
  }

  public stepEarSecondary(
    dt: number,
    t: number,
    headPitch: number,
    headYaw: number,
    headRoll: number,
    allowTwitch: boolean,
  ): { rollLagL: number; rollLagR: number; pitchLagL: number; pitchLagR: number } {
    if (!this.hasPrevHead) {
      this.hasPrevHead = true;
      this.prevPitch = headPitch;
      this.prevYaw = headYaw;
      this.prevRoll = headRoll;
    }
    const invDt = 1 / Math.max(0.004, dt);
    const vPitch = clamp((headPitch - this.prevPitch) * invDt, -12, 12);
    const vYaw = clamp((headYaw - this.prevYaw) * invDt, -12, 12);
    const vRoll = clamp((headRoll - this.prevRoll) * invDt, -12, 12);
    this.prevPitch = headPitch;
    this.prevYaw = headYaw;
    this.prevRoll = headRoll;

    if (allowTwitch && t >= this.nextAcousticTwitchAt) {
      this.acousticSide = Math.random() < 0.5 ? -1 : 1;
      this.acousticEndAt = t + 0.24;
      this.nextAcousticTwitchAt = t + 4.8 + Math.random() * 6.5;
    }
    let twitchL = 0;
    let twitchR = 0;
    if (allowTwitch && t < this.acousticEndAt) {
      const u = clamp(1 - (this.acousticEndAt - t) / 0.24, 0, 1);
      const wave = Math.sin(u * Math.PI * 2) * (1 - u * 0.35) * 0.20;
      if (this.acousticSide < 0) twitchL = wave;
      else twitchR = wave;
    }

    const rollTargetL = clamp(-vRoll * 0.036 + vYaw * 0.018 + twitchL, -0.32, 0.32);
    const rollTargetR = clamp(vRoll * 0.036 + vYaw * 0.018 + twitchR, -0.32, 0.32);
    const pitchTargetL = clamp(-vPitch * 0.034 - vYaw * 0.012, -0.26, 0.26);
    const pitchTargetR = clamp(-vPitch * 0.034 + vYaw * 0.012, -0.26, 0.26);

    return {
      rollLagL: clamp(this.earLagL.step(rollTargetL, dt), -0.36, 0.36),
      rollLagR: clamp(this.earLagR.step(rollTargetR, dt), -0.36, 0.36),
      pitchLagL: clamp(this.earPitchLagL.step(pitchTargetL, dt), -0.30, 0.30),
      pitchLagR: clamp(this.earPitchLagR.step(pitchTargetR, dt), -0.30, 0.30),
    };
  }

  public stepPawSquash(dt: number): { l: number; r: number } {
    return {
      l: clamp(this.pawSquashL.step(0, dt), -0.18, 0.42),
      r: clamp(this.pawSquashR.step(0, dt), -0.18, 0.42),
    };
  }

  public sampleBreath(
    dt: number,
    sleepAmt: number,
    excite: number,
    moyuActive: boolean,
  ): { squash: number; bellySwell: number; shoulderLift: number } {
    const rate =
      sleepAmt > 0.45 || moyuActive
        ? 1.50
        : mix(2.09, 3.05, clamp(excite, 0, 1));
    this.breathPhase = (this.breathPhase + dt * rate) % (Math.PI * 2);
    const u = this.breathPhase / (Math.PI * 2);

    // 2-phase asymmetric inhale (0..0.38), soft fullness pause (0.38..0.48), relaxed exhale (0.48..1.0)
    let chest: number;
    if (u < 0.38) {
      chest = Math.pow(Math.sin((u / 0.38) * Math.PI * 0.5), 1.3);
    } else if (u < 0.48) {
      chest = 1.0 - smoothstep(0.38, 0.48, u) * 0.04;
    } else {
      chest = 0.96 * Math.pow(Math.cos(((u - 0.48) / 0.52) * Math.PI * 0.5), 0.95);
    }
    const wave = chest - 0.46; // centered around 0: [-0.46..+0.54]
    const amp = mix(1.0, 1.45, sleepAmt);
    return {
      squash: -wave * 0.022 * amp,
      bellySwell: wave * 0.020 * amp,
      shoulderLift: wave * 0.014 * amp,
    };
  }

  public sampleSaccade(dt: number, t: number, calm: boolean): { x: number; y: number } {
    if (!calm) {
      this.saccadeTargetX = 0;
      this.saccadeTargetY = 0;
    } else if (t >= this.nextSaccadeAt) {
      this.saccadeTargetX = (Math.random() - 0.5) * 0.24;
      this.saccadeTargetY = (Math.random() - 0.5) * 0.14;
      this.nextSaccadeAt = t + 1.4 + Math.random() * 1.9;
    }
    const k = approach(calm ? 12 : 18, dt);
    this.saccadeX += (this.saccadeTargetX - this.saccadeX) * k;
    this.saccadeY += (this.saccadeTargetY - this.saccadeY) * k;
    return { x: this.saccadeX, y: this.saccadeY };
  }

  public sampleBlink(t: number, suppress: boolean): number {
    if (suppress && t > this.nextBlinkAt - 0.25) {
      this.nextBlinkAt = t + 0.65;
      this.doubleBlinkQueued = false;
    }
    if (t >= this.nextBlinkAt) {
      this.blinkStartAt = t;
      const isSecond = this.doubleBlinkQueued;
      this.blinkDur = isSecond ? 0.14 : 0.17;
      if (!isSecond && Math.random() < 0.18) {
        this.doubleBlinkQueued = true;
        this.nextBlinkAt = t + 0.17 + 0.15;
      } else {
        this.doubleBlinkQueued = false;
        this.nextBlinkAt = t + 2.8 + Math.random() * 3.8;
      }
    }
    const age = t - this.blinkStartAt;
    if (age < 0 || age >= this.blinkDur) return 0;
    const closeT = this.blinkDur * 0.32;
    if (age < closeT) {
      return smoothstep(0, closeT, age);
    }
    return 1 - smoothstep(closeT, this.blinkDur, age);
  }

  public stepWhiskerFan(dt: number, target: number): { rotZ: number; scaleX: number } {
    const val = clamp(this.whiskerSpring.step(target, dt), -0.35, 0.55);
    return {
      rotZ: val * 0.16,
      scaleX: 1 + val * 0.14,
    };
  }
}
