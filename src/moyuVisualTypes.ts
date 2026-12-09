import type { MoyuPiggyScreenMode } from './moyuCountdown';

export type MoyuDeskPropId = 'piggy' | 'coffee' | 'todo';

export const MOYU_COFFEE_CUP_STYLES = [
  'classic',
  'iced',
  'matcha',
  'catmug',
  'thermos',
] as const;
export type MoyuCoffeeCupStyle = (typeof MOYU_COFFEE_CUP_STYLES)[number];

export const MOYU_PIGGY_BANK_STYLES = [
  'classic',
  'sakura',
  'maneki',
  'gold',
  'cyber',
] as const;
export type MoyuPiggyBankStyle = (typeof MOYU_PIGGY_BANK_STYLES)[number];

export const MOYU_SLEEP_MASK_STYLES = [
  'classic',
  'sakura',
  'cloud',
  'frog',
  'cyber',
] as const;
export type MoyuSleepMaskStyle = (typeof MOYU_SLEEP_MASK_STYLES)[number];

export const MOYU_TODO_STAND_STYLES = [
  'classic',
  'wood',
  'sakura',
  'cat',
  'cyber',
] as const;
export type MoyuTodoStandStyle = (typeof MOYU_TODO_STAND_STYLES)[number];

export function normalizeSleepMaskStyle(raw: unknown): MoyuSleepMaskStyle {
  if (typeof raw === 'string') {
    const key = raw.trim().toLowerCase();
    for (const s of MOYU_SLEEP_MASK_STYLES) {
      if (s === key) return s;
    }
  }
  return 'classic';
}

export function normalizeCoffeeCupStyle(raw: unknown): MoyuCoffeeCupStyle {
  if (typeof raw === 'string') {
    const key = raw.trim().toLowerCase();
    for (const s of MOYU_COFFEE_CUP_STYLES) {
      if (s === key) return s;
    }
  }
  return 'classic';
}

export function normalizePiggyBankStyle(raw: unknown): MoyuPiggyBankStyle {
  if (typeof raw === 'string') {
    const key = raw.trim().toLowerCase();
    for (const s of MOYU_PIGGY_BANK_STYLES) {
      if (s === key) return s;
    }
  }
  return 'classic';
}

export function normalizeTodoStandStyle(raw: unknown): MoyuTodoStandStyle {
  if (typeof raw === 'string') {
    const key = raw.trim().toLowerCase();
    for (const s of MOYU_TODO_STAND_STYLES) {
      if (s === key) return s;
    }
  }
  return 'classic';
}

export interface MoyuPropClientRects {
  piggy: DOMRect | null;
  coffee: DOMRect | null;
  todo: DOMRect | null;
}

export interface MoyuPiggyDisplayState {
  visible: boolean;
  hasSalary: boolean;
  isFishing: boolean;
  inPaidWindow: boolean;
  earnedTotalCents: number;
  fishEarnedCents: number;
  progressWorkPct: number;
  progressFishPct: number;
  setupLabel?: string;
  milestoneFlashText?: string | null;
  screenMode?: MoyuPiggyScreenMode;
  offWorkRemainingSec?: number | null;
  offWorkPhase?: 'before_work' | 'working' | 'lunch' | 'pre_offwork' | 'offwork';
  paydayDaysLeft?: number;
  paydayDay?: number;
  paydayIsToday?: boolean;
  breakRemainingSec?: number | null;
  isEnglish?: boolean;
}

export interface MoyuTodoDisplayState {
  visible: boolean;
  totalCount: number;
  doneCount: number;
  pendingCount: number;
  allDone: boolean;
  topLines: ReadonlyArray<{ text: string; pinned: boolean }>;
  hiddenPendingCount: number;
  isEnglish?: boolean;
}

export interface MoyuVisualOptions {
  /** Whether the companion is actively in Slacking ("摸鱼中") mode. */
  active: boolean;
  /** Optional override for relaxed idle/slacking posture takeover. */
  forcedIdle?: boolean;
  /** Whether to show the plush velvet sleep mask prop (defaults to `active`). */
  sleepMask?: boolean;
  /** Selectable visual style for the sleep mask prop. */
  sleepMaskStyle?: MoyuSleepMaskStyle;
  /** Whether to show the desk coffee cup prop (defaults to `active`). */
  coffeeCup?: boolean;
  /** Whether the desk coffee cup shows steaming hot latte art (defaults to `active`). */
  coffeeSteaming?: boolean;
  /** Selectable visual style for the desk coffee cup prop. */
  coffeeCupStyle?: MoyuCoffeeCupStyle;
  /** Selectable visual style for the desk electronic piggy bank prop. */
  piggyBankStyle?: MoyuPiggyBankStyle;
  /** Optional live state for the desk electronic piggy bank prop. */
  piggyBank?: MoyuPiggyDisplayState;
  /** Selectable visual style for the desk angled Todo memo stand prop. */
  todoStandStyle?: MoyuTodoStandStyle;
  /** Optional live state for the desk Today Todo memo stand prop. */
  todoDisplay?: MoyuTodoDisplayState;
  /** Whether to temporarily override the collar tag with gold `"摸鱼中"` (defaults to `active`). */
  collarTagOverride?: boolean;
  /** Custom text for the temporary collar override (defaults to `'摸鱼中'`). */
  collarText?: string;
  /** Snap props, posture, and Moyu particles immediately (used by Boss Key). */
  instant?: boolean;
}
