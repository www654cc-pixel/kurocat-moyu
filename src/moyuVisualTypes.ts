export interface MoyuVisualOptions {
  /** Whether the companion is actively in Slacking ("摸鱼中") mode. */
  active: boolean;
  /** Optional override for relaxed idle/slacking posture takeover. */
  forcedIdle?: boolean;
  /** Whether to show the plush velvet sleep mask prop (defaults to `active`). */
  sleepMask?: boolean;
  /** Whether to show the steaming desk coffee cup prop (defaults to `active`). */
  coffeeCup?: boolean;
  /** Whether to temporarily override the collar tag with gold `"摸鱼中"` (defaults to `active`). */
  collarTagOverride?: boolean;
  /** Custom text for the temporary collar override (defaults to `'摸鱼中'`). */
  collarText?: string;
  /** Snap props, posture, and Moyu particles immediately (used by Boss Key). */
  instant?: boolean;
}
