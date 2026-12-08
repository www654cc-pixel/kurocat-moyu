export const DEFAULT_HOVER_FADE_OPACITY = 0.22;
export const HOVER_FADE_OPACITY_MIN = 0.10;
export const HOVER_FADE_OPACITY_MAX = 0.65;

export function normalizeHoverFadeOpacity(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_HOVER_FADE_OPACITY;
  const norm = n > 1 ? n / 100 : n;
  return Math.max(HOVER_FADE_OPACITY_MIN, Math.min(HOVER_FADE_OPACITY_MAX, norm));
}

export interface HoverFadeInput {
  baseOpacity: number;
  hoverFadeEnabled: boolean;
  hoverFadeOpacity: number;
  isCursorOverPet: boolean;
  altHeld: boolean;
  /** True when user is actively interacting (dragging, treat feeding, fishing, report modal, tail picker, inline menu). */
  interactiveBypass: boolean;
}

export interface HoverFadeResult {
  faded: boolean;
  clickThrough: boolean;
  effectiveOpacity: number;
}

export function computeHoverFadeState(input: HoverFadeInput): HoverFadeResult {
  const base = Number.isFinite(input.baseOpacity)
    ? Math.max(0.2, Math.min(1.0, input.baseOpacity > 1 ? input.baseOpacity / 100 : input.baseOpacity))
    : 1.0;

  if (
    !input.hoverFadeEnabled ||
    !input.isCursorOverPet ||
    input.altHeld ||
    input.interactiveBypass
  ) {
    return {
      faded: false,
      clickThrough: false,
      effectiveOpacity: base,
    };
  }

  const fadeTarget = normalizeHoverFadeOpacity(input.hoverFadeOpacity);
  return {
    faded: true,
    clickThrough: true,
    effectiveOpacity: Math.min(base, fadeTarget),
  };
}
