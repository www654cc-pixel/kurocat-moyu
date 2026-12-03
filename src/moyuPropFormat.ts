import type { MoyuPiggyDisplayState } from './moyuVisualTypes';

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
    if (state.isFishing) {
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

export function normalizePropRectsForStage(
  rects: { piggy: RectLike | null; coffee: RectLike | null },
  stageRect: RectLike,
  padPx = 4,
): [number, number, number, number][] {
  const stageW = Math.max(1, Number.isFinite(stageRect.width) ? stageRect.width : 1);
  const stageH = Math.max(1, Number.isFinite(stageRect.height) ? stageRect.height : 1);
  const out: [number, number, number, number][] = [];

  for (const r of [rects.coffee, rects.piggy]) {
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
