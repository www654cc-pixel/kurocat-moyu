export type EyeGazeMode = 'window' | 'screen';

export interface EyeGazeInput {
  mode: EyeGazeMode;
  /** Cursor X normalized to the pet canvas: 0 = canvas left, 1 = canvas right (unclamped outside window). */
  cursorRelX: number;
  /** Cursor Y normalized to the pet canvas: 0 = canvas top, 1 = canvas bottom (unclamped outside window). */
  cursorRelY: number;
  /** Cat eye midpoint X in normalized canvas coordinates (typically ~0.49). */
  eyeRefX: number;
  /** Cat eye midpoint Y in normalized canvas coordinates (typically ~0.37). */
  eyeRefY: number;
  /** Pet canvas CSS pixel width (used to preserve true physical angle on non-square layouts). */
  canvasW: number;
  /** Pet canvas CSS pixel height (used to preserve true physical angle on non-square layouts). */
  canvasH: number;
  /** True for 3D engines where +Y is up; false for 2D canvas where +Y is down. */
  yUp: boolean;
  /** Optional screen-normalized cursor X (0..1), used only when `mode === 'screen'`. */
  screenNX?: number;
  /** Optional screen-normalized cursor Y (0..1), used only when `mode === 'screen'`. */
  screenNY?: number;
  /** Whether screen-normalized coordinates are live (desktop global hook). */
  hasGlobalScreenCursor?: boolean;
  /** Embedded demo mode always uses direct canvas-relative tracking. */
  embedded?: boolean;
  /** True when the cursor is currently over the cat silhouette. */
  cursorOverCat?: boolean;
}

export interface EyeGazeVector {
  gx: number;
  gy: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/**
 * Computes natural eye-gaze direction `(gx, gy)` in `[-1, 1]`.
 *
 * Default `'window'` mode computes the true aspect-preserving physical ray from the cat's actual
 * eyes on screen to the real cursor position (works accurately in any screen corner or multi-monitor
 * layout), with gentle upward comfort damping so looking high above the pet never rolls the eyes back.
 */
export function computeEyeGaze(input: EyeGazeInput): EyeGazeVector {
  const safeW = Number.isFinite(input.canvasW) && input.canvasW > 1 ? input.canvasW : 400;
  const safeH = Number.isFinite(input.canvasH) && input.canvasH > 1 ? input.canvasH : 400;
  // Minimum 120px half-span keeps small-scaled pets responsive without twitchy snapping
  const refSpan = Math.max(120, Math.min(safeW, safeH) * 0.5);

  const dx = ((input.cursorRelX - input.eyeRefX) * safeW) / refSpan;
  const dyDown = ((input.cursorRelY - input.eyeRefY) * safeH) / refSpan;
  const dy = input.yUp ? -dyDown : dyDown;

  const dist = Math.hypot(dx, dy);
  const mag = dist > 1e-4 ? Math.tanh(dist * 0.92) : 0;
  const ux = dist > 1e-4 ? dx / dist : 0;
  const uy = dist > 1e-4 ? dy / dist : 0;

  const localGx = ux * mag;
  const lookingUp = input.yUp ? uy > 0 : uy < 0;
  const localGy = uy * mag * (lookingUp ? 0.82 : 1.0);

  if (input.mode === 'screen' && input.hasGlobalScreenCursor && !input.embedded) {
    const nx = input.screenNX ?? 0.5;
    const ny = input.screenNY ?? 0.5;
    const screenDx = clamp((nx - 0.5) * 2, -1, 1);
    const screenDy = input.yUp ? clamp((0.5 - ny) * 2, -1, 1) : clamp((ny - 0.5) * 2, -1, 1);
    const screenGx = Math.tanh(screenDx * 1.15);
    const screenLookingUp = input.yUp ? screenDy > 0 : screenDy < 0;
    const screenGy = Math.tanh(screenDy * (screenLookingUp ? 0.82 : 1.05));
    const localDist = Math.hypot(input.cursorRelX - input.eyeRefX, input.cursorRelY - input.eyeRefY);
    const localBlend = input.cursorOverCat ? 1 : 1 - smoothstep(0.38, 0.82, localDist);
    return {
      gx: screenGx * (1 - localBlend) + localGx * localBlend,
      gy: screenGy * (1 - localBlend) + localGy * localBlend,
    };
  }

  return { gx: localGx, gy: localGy };
}
