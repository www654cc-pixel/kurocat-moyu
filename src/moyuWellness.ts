export type WellnessReminderKind = 'hydrate' | 'eyes' | 'stretch';
export type WellnessPhase = 'working' | 'prompting' | 'on_break';

export const WELLNESS_REMINDER_ORDER: readonly WellnessReminderKind[] = [
  'hydrate',
  'eyes',
  'stretch',
] as const;

export interface WellnessConfig {
  enabled: boolean;
  intervalMinutes: number;
  breakMinutes: number;
}

export interface WellnessState {
  phase: WellnessPhase;
  elapsedWorkSeconds: number;
  snoozeRemainingSeconds: number;
  breakRemainingSeconds: number;
  breakTotalSeconds: number;
  autoStartedMoyu: boolean;
  reminderIndex: number;
  currentKind: WellnessReminderKind;
  completedBreaksToday: number;
  date: string;
}

export type WellnessTickEvent =
  | { type: 'none' }
  | { type: 'prompt_due'; kind: WellnessReminderKind }
  | { type: 'break_finished'; shouldRestoreWorking: boolean; completedBreaksToday: number };

export function normalizeWellnessConfig(
  raw: Partial<WellnessConfig> | null | undefined,
): WellnessConfig {
  const intervalRaw = Number(raw?.intervalMinutes);
  const breakRaw = Number(raw?.breakMinutes);
  return {
    enabled: raw?.enabled === undefined ? true : Boolean(raw.enabled),
    intervalMinutes: Number.isFinite(intervalRaw)
      ? Math.max(15, Math.min(120, Math.round(intervalRaw)))
      : 45,
    breakMinutes: Number.isFinite(breakRaw)
      ? Math.max(1, Math.min(15, Math.round(breakRaw)))
      : 5,
  };
}

export function createInitialWellnessState(date: string): WellnessState {
  return {
    phase: 'working',
    elapsedWorkSeconds: 0,
    snoozeRemainingSeconds: 0,
    breakRemainingSeconds: 0,
    breakTotalSeconds: 0,
    autoStartedMoyu: false,
    reminderIndex: 0,
    currentKind: WELLNESS_REMINDER_ORDER[0],
    completedBreaksToday: 0,
    date,
  };
}

export function formatMmSs(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function tickWellnessState(
  state: WellnessState,
  config: WellnessConfig,
  opts: {
    dtSeconds: number;
    todayIso: string;
    isWorkingNow: boolean;
    suppressed: boolean;
  },
): { next: WellnessState; event: WellnessTickEvent } {
  const dt = Math.max(0, Math.floor(opts.dtSeconds));
  let cur: WellnessState = state;

  // Roll over daily break counter cleanly at midnight
  if (opts.todayIso && cur.date !== opts.todayIso) {
    cur = {
      ...cur,
      date: opts.todayIso,
      completedBreaksToday: 0,
    };
  }

  if (dt <= 0) {
    return { next: cur, event: { type: 'none' } };
  }

  if (cur.phase === 'on_break') {
    const nextRem = Math.max(0, cur.breakRemainingSeconds - dt);
    if (nextRem <= 0) {
      const completed = cur.completedBreaksToday + 1;
      const shouldRestore = cur.autoStartedMoyu;
      const nextIdx = (cur.reminderIndex + 1) % WELLNESS_REMINDER_ORDER.length;
      return {
        next: {
          ...cur,
          phase: 'working',
          elapsedWorkSeconds: 0,
          snoozeRemainingSeconds: 0,
          breakRemainingSeconds: 0,
          breakTotalSeconds: 0,
          autoStartedMoyu: false,
          reminderIndex: nextIdx,
          currentKind: WELLNESS_REMINDER_ORDER[nextIdx],
          completedBreaksToday: completed,
        },
        event: {
          type: 'break_finished',
          shouldRestoreWorking: shouldRestore,
          completedBreaksToday: completed,
        },
      };
    }
    return {
      next: {
        ...cur,
        breakRemainingSeconds: nextRem,
      },
      event: { type: 'none' },
    };
  }

  if (!config.enabled || opts.suppressed) {
    return { next: cur, event: { type: 'none' } };
  }

  if (cur.phase === 'prompting') {
    return { next: cur, event: { type: 'none' } };
  }

  // Working phase
  if (!opts.isWorkingNow) {
    return { next: cur, event: { type: 'none' } };
  }

  if (cur.snoozeRemainingSeconds > 0) {
    const nextSnooze = Math.max(0, cur.snoozeRemainingSeconds - dt);
    if (nextSnooze <= 0) {
      return {
        next: {
          ...cur,
          phase: 'prompting',
          snoozeRemainingSeconds: 0,
          currentKind: WELLNESS_REMINDER_ORDER[cur.reminderIndex % WELLNESS_REMINDER_ORDER.length],
        },
        event: {
          type: 'prompt_due',
          kind: WELLNESS_REMINDER_ORDER[cur.reminderIndex % WELLNESS_REMINDER_ORDER.length],
        },
      };
    }
    return {
      next: {
        ...cur,
        snoozeRemainingSeconds: nextSnooze,
      },
      event: { type: 'none' },
    };
  }

  const targetSec = Math.max(60, config.intervalMinutes * 60);
  const nextElapsed = cur.elapsedWorkSeconds + dt;
  if (nextElapsed >= targetSec) {
    const kind = WELLNESS_REMINDER_ORDER[cur.reminderIndex % WELLNESS_REMINDER_ORDER.length];
    return {
      next: {
        ...cur,
        phase: 'prompting',
        elapsedWorkSeconds: targetSec,
        currentKind: kind,
      },
      event: {
        type: 'prompt_due',
        kind,
      },
    };
  }

  return {
    next: {
      ...cur,
      elapsedWorkSeconds: nextElapsed,
    },
    event: { type: 'none' },
  };
}

export function startWellnessBreak(
  state: WellnessState,
  config: WellnessConfig,
  alreadyFishing: boolean,
): WellnessState {
  const breakSec = Math.max(60, config.breakMinutes * 60);
  return {
    ...state,
    phase: 'on_break',
    elapsedWorkSeconds: 0,
    snoozeRemainingSeconds: 0,
    breakRemainingSeconds: breakSec,
    breakTotalSeconds: breakSec,
    autoStartedMoyu: !alreadyFishing,
  };
}

export function snoozeWellnessPrompt(state: WellnessState, snoozeMinutes = 10): WellnessState {
  return {
    ...state,
    phase: 'working',
    snoozeRemainingSeconds: Math.max(60, Math.round(snoozeMinutes * 60)),
  };
}

export function dismissWellnessPrompt(state: WellnessState): WellnessState {
  const nextIdx = (state.reminderIndex + 1) % WELLNESS_REMINDER_ORDER.length;
  return {
    ...state,
    phase: 'working',
    elapsedWorkSeconds: 0,
    snoozeRemainingSeconds: 0,
    reminderIndex: nextIdx,
    currentKind: WELLNESS_REMINDER_ORDER[nextIdx],
  };
}

export function endWellnessBreakEarly(
  state: WellnessState,
): { next: WellnessState; shouldRestoreWorking: boolean } {
  const shouldRestore = state.phase === 'on_break' && state.autoStartedMoyu;
  const nextIdx = (state.reminderIndex + 1) % WELLNESS_REMINDER_ORDER.length;
  return {
    next: {
      ...state,
      phase: 'working',
      elapsedWorkSeconds: 0,
      snoozeRemainingSeconds: 0,
      breakRemainingSeconds: 0,
      breakTotalSeconds: 0,
      autoStartedMoyu: false,
      reminderIndex: nextIdx,
      currentKind: WELLNESS_REMINDER_ORDER[nextIdx],
    },
    shouldRestoreWorking: shouldRestore,
  };
}

export function triggerWellnessPromptNow(state: WellnessState): WellnessState {
  const kind = WELLNESS_REMINDER_ORDER[state.reminderIndex % WELLNESS_REMINDER_ORDER.length];
  return {
    ...state,
    phase: 'prompting',
    snoozeRemainingSeconds: 0,
    currentKind: kind,
  };
}
