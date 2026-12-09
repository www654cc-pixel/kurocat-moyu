import type { MoyuPiggyDisplayState, MoyuTodoDisplayState } from './moyuVisualTypes';

function formatCompactCountdown(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${h}h${String(m).padStart(2, '0')}m`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMinSec(totalSeconds: number): string {
  const sec = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface PiggyScreenDisplay {
  primary: string;
  sub: string;
  mode: 'setup' | 'milestone' | 'fishing' | 'working' | 'idle';
  workPct: number;
  fishPct: number;
  compact: boolean;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function formatPiggyScreenDisplay(
  state: MoyuPiggyDisplayState,
  compact: boolean,
): PiggyScreenDisplay {
  const workPct = Math.max(0, Math.min(100, Number.isFinite(state.progressWorkPct) ? state.progressWorkPct : 0));
  const fishPct = Math.max(
    0,
    Math.min(100 - workPct, Number.isFinite(state.progressFishPct) ? state.progressFishPct : 0),
  );

  const flash = typeof state.milestoneFlashText === 'string' ? state.milestoneFlashText.trim() : '';
  if (flash) {
    return {
      primary: flash,
      sub: '',
      mode: 'milestone',
      workPct,
      fishPct,
      compact,
    };
  }

  const screenMode = state.screenMode ?? 'earnings';
  const activeBreakSec =
    typeof state.breakRemainingSec === 'number' && state.breakRemainingSec > 0
      ? Math.ceil(state.breakRemainingSec)
      : 0;

  const en = Boolean(state.isEnglish);

  if (screenMode === 'offwork') {
    const phase = state.offWorkPhase ?? 'working';
    if (phase === 'offwork') {
      return {
        primary: en ? 'Off Work!' : '下班啦!',
        sub: compact ? '' : en ? '🎉 Log Off' : '🎉 准点撤退',
        mode: 'milestone',
        workPct: 100,
        fishPct: 0,
        compact,
      };
    }
    const rem = Math.max(0, state.offWorkRemainingSec ?? 0);
    const primary = formatCompactCountdown(rem);
    const sub = compact
      ? ''
      : activeBreakSec > 0
        ? en
          ? `☕ Break ${formatMinSec(activeBreakSec)}`
          : `☕ 休息 ${formatMinSec(activeBreakSec)}`
        : phase === 'pre_offwork'
          ? en
            ? '⏰ Almost!'
            : '⏰ 准备撤退!'
          : phase === 'lunch'
            ? en
              ? '🍱 Lunch'
              : '🍱 午休中'
            : phase === 'before_work'
              ? en
                ? '🌅 Pre-Shift'
                : '🌅 距上班'
              : en
                ? '⏳ Off-Work'
                : '⏳ 距下班';
    return {
      primary,
      sub,
      mode: phase === 'pre_offwork' || state.isFishing ? 'fishing' : phase === 'before_work' ? 'idle' : 'working',
      workPct,
      fishPct,
      compact,
    };
  }

  if (screenMode === 'payday') {
    const paydayDay = state.paydayDay ?? 15;
    if (state.paydayIsToday) {
      return {
        primary: en ? 'Payday!' : '发薪日!',
        sub: compact ? '' : en ? '💸 Cha-ching' : '💸 快乐到账',
        mode: 'milestone',
        workPct,
        fishPct,
        compact,
      };
    }
    const daysLeft = Math.max(0, Math.floor(state.paydayDaysLeft ?? 0));
    return {
      primary: compact ? `${daysLeft}d` : en ? `${daysLeft} Days` : `剩 ${daysLeft} 天`,
      sub: compact ? '' : en ? `💳 Day ${paydayDay}` : `💳 ${paydayDay}日发薪`,
      mode: state.isFishing ? 'fishing' : 'working',
      workPct,
      fishPct,
      compact,
    };
  }

  if (!state.hasSalary) {
    return {
      primary: (state.setupLabel || '设年薪').trim(),
      sub: '',
      mode: 'setup',
      workPct: 0,
      fishPct: 0,
      compact,
    };
  }

  const earnedYuan = Math.max(0, Number.isFinite(state.earnedTotalCents) ? state.earnedTotalCents : 0) / 100;
  const fishYuan = Math.max(0, Number.isFinite(state.fishEarnedCents) ? state.fishEarnedCents : 0) / 100;

  let primary: string;
  let sub = '';
  if (compact) {
    if (earnedYuan >= 10_000) {
      primary = `¥${(earnedYuan / 10_000).toFixed(1).replace(/\.0$/, '')}w`;
    } else {
      primary = `¥${Math.round(earnedYuan)}`;
    }
  } else {
    if (earnedYuan >= 100_000) {
      primary = `¥${(earnedYuan / 10_000).toFixed(1).replace(/\.0$/, '')}w`;
    } else if (earnedYuan >= 10_000) {
      primary = `¥${Math.round(earnedYuan)}`;
    } else {
      primary = `¥${earnedYuan.toFixed(2)}`;
    }
    if (activeBreakSec > 0) {
      sub = `☕ ${formatMinSec(activeBreakSec)}`;
    } else if (state.isFishing) {
      sub = `🐟 ¥${fishYuan.toFixed(2)}`;
    } else if (state.fishEarnedCents > 0) {
      sub = `🐟 ¥${fishYuan.toFixed(1)}`;
    }
  }

  const mode: PiggyScreenDisplay['mode'] = state.isFishing
    ? 'fishing'
    : state.inPaidWindow
      ? 'working'
      : 'idle';

  return {
    primary,
    sub,
    mode,
    workPct,
    fishPct,
    compact,
  };
}

export interface TodoStandDisplay {
  mode: 'empty' | 'active' | 'done';
  header: string;
  badge: string;
  compactText: string;
  lines: ReadonlyArray<{ text: string; pinned: boolean }>;
  footer: string;
  progressPct: number;
  compact: boolean;
}

export function formatTodoStandDisplay(
  state: MoyuTodoDisplayState,
  compact: boolean,
): TodoStandDisplay {
  const en = Boolean(state.isEnglish);
  const total = Math.max(0, Math.floor(state.totalCount));
  const done = Math.max(0, Math.min(total, Math.floor(state.doneCount)));
  const pending = Math.max(0, total - done);
  const allDone = total > 0 && pending === 0;
  const header = en ? 'TODAY' : '今日清单';
  const progressPct = total > 0 ? Math.round((done / total) * 100) : 0;

  if (total === 0) {
    return {
      mode: 'empty',
      header,
      badge: '0',
      compactText: 'TODO',
      lines: [],
      footer: en ? 'Tap to add' : '点此记一条',
      progressPct: 0,
      compact,
    };
  }

  if (allDone) {
    return {
      mode: 'done',
      header,
      badge: `✓ ${done}/${total}`,
      compactText: `✓ ${done}`,
      lines: [],
      footer: en ? 'All done today!' : '今日全部清空!',
      progressPct: 100,
      compact,
    };
  }

  const lines = state.topLines.slice(0, 3);
  const hidden = Math.max(0, pending - lines.length);
  return {
    mode: 'active',
    header,
    badge: `${done}/${total}`,
    compactText: `${pending}`,
    lines,
    footer: hidden > 0 ? (en ? `+${hidden} more` : `+${hidden} 项待办`) : '',
    progressPct,
    compact,
  };
}

export function normalizePropRectsForStage(
  rects: { piggy: RectLike | null; coffee: RectLike | null; todo?: RectLike | null },
  stageRect: RectLike,
  padPx = 4,
): [number, number, number, number][] {
  const stageW = Math.max(1, Number.isFinite(stageRect.width) ? stageRect.width : 1);
  const stageH = Math.max(1, Number.isFinite(stageRect.height) ? stageRect.height : 1);
  const out: [number, number, number, number][] = [];

  for (const r of [rects.coffee, rects.piggy, rects.todo ?? null]) {
    if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top) || r.width < 4 || r.height < 4) {
      continue;
    }
    const x0 = Math.max(0, Math.min(1, (r.left - padPx - stageRect.left) / stageW));
    const y0 = Math.max(0, Math.min(1, (r.top - padPx - stageRect.top) / stageH));
    const x1 = Math.max(0, Math.min(1, (r.right + padPx - stageRect.left) / stageW));
    const y1 = Math.max(0, Math.min(1, (r.bottom + padPx - stageRect.top) / stageH));
    if (x1 > x0 && y1 > y0) {
      out.push([x0, y0, x1, y1]);
    }
  }

  return out;
}

export function computeTooltipPosition(
  propRect: RectLike,
  tipW: number,
  tipH: number,
  vw: number,
  vh: number,
  gap = 8,
): { left: number; top: number } {
  const centerX = propRect.left + propRect.width * 0.5;
  const maxLeft = Math.max(6, vw - tipW - 6);
  const left = Math.max(6, Math.min(maxLeft, Math.round(centerX - tipW * 0.5)));

  const aboveTop = Math.round(propRect.top - tipH - gap);
  if (aboveTop >= 6) {
    return { left, top: aboveTop };
  }
  const maxTop = Math.max(6, vh - tipH - 6);
  const belowTop = Math.round(Math.min(maxTop, propRect.bottom + gap));
  return { left, top: belowTop };
}
