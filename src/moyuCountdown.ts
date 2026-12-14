export type MoyuPiggyScreenMode = 'earnings' | 'offwork' | 'payday';

export const MOYU_PIGGY_SCREEN_MODES: readonly MoyuPiggyScreenMode[] = [
  'earnings',
  'offwork',
  'payday',
] as const;

export function normalizePiggyScreenMode(raw: unknown): MoyuPiggyScreenMode {
  if (typeof raw === 'string') {
    const k = raw.trim().toLowerCase();
    if (k === 'offwork' || k === 'payday' || k === 'earnings') return k;
  }
  return 'earnings';
}

export function nextPiggyScreenMode(current: MoyuPiggyScreenMode): MoyuPiggyScreenMode {
  const idx = MOYU_PIGGY_SCREEN_MODES.indexOf(normalizePiggyScreenMode(current));
  return MOYU_PIGGY_SCREEN_MODES[(idx + 1) % MOYU_PIGGY_SCREEN_MODES.length];
}

export function normalizePaydayDay(raw: unknown, fallback = 15): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(31, Math.round(n)));
}

export interface OffWorkCountdown {
  phase: 'before_work' | 'working' | 'lunch' | 'pre_offwork' | 'offwork';
  remainingSeconds: number;
  /** True when within the last 5 minutes before workEndMinute. */
  isPreOffWork: boolean;
  /** True when current time is at or past workEndMinute. */
  isOffWork: boolean;
  formattedCompact: string;
  formattedFull: string;
}

export function formatCountdownHms(totalSeconds: number): { compact: string; full: string } {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const full = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  const compact =
    h > 0
      ? `${h}h${String(m).padStart(2, '0')}m`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return { compact, full };
}

export function computeOffWorkCountdown(params: {
  secOfDay: number;
  workStartMinute: number;
  workEndMinute: number;
  lunchEnabled?: boolean;
  lunchStartMinute?: number;
  lunchEndMinute?: number;
  preOffWorkWindowSeconds?: number;
}): OffWorkCountdown {
  const nowSec = Math.max(0, Math.min(86_400, Math.floor(params.secOfDay)));
  const startSec = Math.max(0, Math.min(86_399, Math.round(params.workStartMinute * 60)));
  const endSec = Math.max(startSec + 60, Math.min(86_400, Math.round(params.workEndMinute * 60)));
  const preWindow = Math.max(60, Math.min(1800, params.preOffWorkWindowSeconds ?? 300));

  if (nowSec >= endSec) {
    return {
      phase: 'offwork',
      remainingSeconds: 0,
      isPreOffWork: false,
      isOffWork: true,
      formattedCompact: '00:00',
      formattedFull: '00:00:00',
    };
  }

  const remainingToEnd = endSec - nowSec;
  if (nowSec < startSec) {
    const waitStart = startSec - nowSec;
    const fmt = formatCountdownHms(waitStart);
    return {
      phase: 'before_work',
      remainingSeconds: waitStart,
      isPreOffWork: false,
      isOffWork: false,
      formattedCompact: fmt.compact,
      formattedFull: fmt.full,
    };
  }

  const inLunch =
    Boolean(params.lunchEnabled) &&
    typeof params.lunchStartMinute === 'number' &&
    typeof params.lunchEndMinute === 'number' &&
    params.lunchEndMinute > params.lunchStartMinute &&
    nowSec >= params.lunchStartMinute * 60 &&
    nowSec < params.lunchEndMinute * 60;

  const isPreOffWork = remainingToEnd <= preWindow;
  const fmt = formatCountdownHms(remainingToEnd);
  return {
    phase: isPreOffWork ? 'pre_offwork' : inLunch ? 'lunch' : 'working',
    remainingSeconds: remainingToEnd,
    isPreOffWork,
    isOffWork: false,
    formattedCompact: fmt.compact,
    formattedFull: fmt.full,
  };
}

export interface PaydayCountdown {
  paydayDay: number;
  daysLeft: number;
  isPaydayToday: boolean;
  nextPaydayIso: string;
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

export function computePaydayCountdown(now: Date, paydayDayRaw: number): PaydayCountdown {
  const paydayDay = normalizePaydayDay(paydayDayRaw, 15);
  const year = now.getFullYear();
  const month0 = now.getMonth();
  const todayDay = now.getDate();

  const thisMonthLast = daysInMonth(year, month0);
  const thisMonthTargetDay = Math.min(paydayDay, thisMonthLast);

  if (todayDay === thisMonthTargetDay) {
    const iso = `${year}-${String(month0 + 1).padStart(2, '0')}-${String(thisMonthTargetDay).padStart(2, '0')}`;
    return {
      paydayDay,
      daysLeft: 0,
      isPaydayToday: true,
      nextPaydayIso: iso,
    };
  }

  const todayUtc = Date.UTC(year, month0, todayDay);
  let targetYear = year;
  let targetMonth0 = month0;
  let targetDay = thisMonthTargetDay;

  if (todayDay > thisMonthTargetDay) {
    targetMonth0 += 1;
    if (targetMonth0 > 11) {
      targetMonth0 = 0;
      targetYear += 1;
    }
    targetDay = Math.min(paydayDay, daysInMonth(targetYear, targetMonth0));
  }

  const targetUtc = Date.UTC(targetYear, targetMonth0, targetDay);
  const daysLeft = Math.max(0, Math.round((targetUtc - todayUtc) / 86_400_000));
  const nextPaydayIso = `${targetYear}-${String(targetMonth0 + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;

  return {
    paydayDay,
    daysLeft,
    isPaydayToday: daysLeft === 0,
    nextPaydayIso,
  };
}

export interface OffWorkRitualState {
  prevWasOffWork: boolean | null;
  lastWorkEndMinute: number | null;
  lastDateIso: string;
  preOffWorkNotifiedDate: string;
  celebratedDate: string;
}

export interface OffWorkRitualStepResult {
  next: OffWorkRitualState;
  showPreOffWorkToast: boolean;
  triggerOffWorkCelebrate: boolean;
  shouldPersistCelebratedDate: boolean;
}

export function createInitialOffWorkRitualState(celebratedDate = ''): OffWorkRitualState {
  return {
    prevWasOffWork: null,
    lastWorkEndMinute: null,
    lastDateIso: '',
    preOffWorkNotifiedDate: '',
    celebratedDate,
  };
}

export function markOffWorkCelebrated(
  state: OffWorkRitualState,
  todayIso: string,
): OffWorkRitualState {
  return {
    ...state,
    celebratedDate: todayIso,
  };
}

/**
 * Advances the daily off-work ritual state machine by one tick:
 * - Never triggers retroactively on first tick after launch (e.g. opening app at 22:00).
 * - Never fires falsely when user edits `workEndMinute` in settings; if moved forward
 *   into the future (`!isOffWork`), resets today's celebrated/pre-notice flags so the
 *   rescheduled clock-out time still triggers normally.
 * - Preserves pending `false -> true` transitions while `suppressed` is true (e.g. during
 *   password privacy guard or pause) so off-work celebration is never permanently swallowed.
 */
export function stepOffWorkRitualState(
  state: OffWorkRitualState,
  params: {
    todayIso: string;
    workEndMinute: number;
    offwork: Pick<OffWorkCountdown, 'isPreOffWork' | 'isOffWork'>;
    enabled: boolean;
    suppressed: boolean;
  },
): OffWorkRitualStepResult {
  const { todayIso, workEndMinute, offwork, enabled, suppressed } = params;

  // Date rollover or first observation -> establish baseline without retroactive trigger
  if (state.prevWasOffWork === null || state.lastDateIso !== todayIso) {
    const next: OffWorkRitualState = {
      ...state,
      prevWasOffWork: offwork.isOffWork,
      lastWorkEndMinute: workEndMinute,
      lastDateIso: todayIso,
    };
    return {
      next,
      showPreOffWorkToast: false,
      triggerOffWorkCelebrate: false,
      shouldPersistCelebratedDate: false,
    };
  }

  // User changed workEndMinute in settings -> re-baseline without falsely triggering mid-edit
  if (state.lastWorkEndMinute !== null && state.lastWorkEndMinute !== workEndMinute) {
    const next: OffWorkRitualState = {
      ...state,
      prevWasOffWork: offwork.isOffWork,
      lastWorkEndMinute: workEndMinute,
      celebratedDate: !offwork.isOffWork && state.celebratedDate === todayIso ? '' : state.celebratedDate,
      preOffWorkNotifiedDate:
        !offwork.isPreOffWork && !offwork.isOffWork && state.preOffWorkNotifiedDate === todayIso
          ? ''
          : state.preOffWorkNotifiedDate,
    };
    return {
      next,
      showPreOffWorkToast: false,
      triggerOffWorkCelebrate: false,
      shouldPersistCelebratedDate: false,
    };
  }

  if (!enabled) {
    return {
      next: {
        ...state,
        prevWasOffWork: offwork.isOffWork,
        lastWorkEndMinute: workEndMinute,
      },
      showPreOffWorkToast: false,
      triggerOffWorkCelebrate: false,
      shouldPersistCelebratedDate: false,
    };
  }

  // While suppressed (privacy guard / paused), hold `prevWasOffWork = false` if off-work arrived
  // so the celebration fires cleanly as soon as suppression ends.
  if (suppressed) {
    const heldPrev = state.prevWasOffWork === false && offwork.isOffWork ? false : offwork.isOffWork;
    return {
      next: {
        ...state,
        prevWasOffWork: heldPrev,
        lastWorkEndMinute: workEndMinute,
      },
      showPreOffWorkToast: false,
      triggerOffWorkCelebrate: false,
      shouldPersistCelebratedDate: false,
    };
  }

  let preOffWorkNotifiedDate = state.preOffWorkNotifiedDate;
  let celebratedDate = state.celebratedDate;
  let showPreOffWorkToast = false;
  let triggerOffWorkCelebrate = false;
  let shouldPersistCelebratedDate = false;

  if (offwork.isPreOffWork && preOffWorkNotifiedDate !== todayIso) {
    preOffWorkNotifiedDate = todayIso;
    showPreOffWorkToast = true;
  }

  if (state.prevWasOffWork === false && offwork.isOffWork && celebratedDate !== todayIso) {
    celebratedDate = todayIso;
    triggerOffWorkCelebrate = true;
    shouldPersistCelebratedDate = true;
  }

  return {
    next: {
      prevWasOffWork: offwork.isOffWork,
      lastWorkEndMinute: workEndMinute,
      lastDateIso: todayIso,
      preOffWorkNotifiedDate,
      celebratedDate,
    },
    showPreOffWorkToast,
    triggerOffWorkCelebrate,
    shouldPersistCelebratedDate,
  };
}

