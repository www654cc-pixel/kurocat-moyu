import type { MoyuDailyReport } from './moyuTypes';

export type MoyuReportPeriod = 'day' | 'week' | 'month';

export type MoyuPriceAnchorId = 'americano' | 'milktea' | 'blindbox' | 'kfc' | 'custom';

export interface MoyuPriceAnchorPreset {
  id: Exclude<MoyuPriceAnchorId, 'custom'>;
  emoji: string;
  labelZh: string;
  labelEn: string;
  unitZh: string;
  unitEn: string;
  priceYuan: number;
}

export const MOYU_PRICE_ANCHOR_PRESETS: readonly MoyuPriceAnchorPreset[] = [
  {
    id: 'americano',
    emoji: '☕',
    labelZh: '冰美式',
    labelEn: 'Iced Americano',
    unitZh: '杯',
    unitEn: 'cups of',
    priceYuan: 18,
  },
  {
    id: 'milktea',
    emoji: '🧋',
    labelZh: '霸气奶茶',
    labelEn: 'Milk Tea',
    unitZh: '杯',
    unitEn: 'cups of',
    priceYuan: 22,
  },
  {
    id: 'kfc',
    emoji: '🍗',
    labelZh: '疯狂星期四',
    labelEn: 'KFC Feast',
    unitZh: '顿',
    unitEn: 'meals of',
    priceYuan: 50,
  },
  {
    id: 'blindbox',
    emoji: '🎁',
    labelZh: '潮玩盲盒',
    labelEn: 'Blind Box',
    unitZh: '个',
    unitEn: 'x',
    priceYuan: 69,
  },
] as const;

export function normalizePriceAnchorId(raw: unknown): MoyuPriceAnchorId {
  if (typeof raw === 'string') {
    const k = raw.trim().toLowerCase();
    if (k === 'americano' || k === 'milktea' || k === 'blindbox' || k === 'kfc' || k === 'custom') {
      return k;
    }
  }
  return 'americano';
}

export interface PriceAnchorResult {
  anchorId: MoyuPriceAnchorId;
  emoji: string;
  name: string;
  unitPriceYuan: number;
  count: number;
  countFormatted: string;
  summaryText: string;
}

export function computePriceAnchorEquivalence(params: {
  cents: number;
  anchorId: MoyuPriceAnchorId;
  customName?: string;
  customPriceYuan?: number;
  locale?: string;
}): PriceAnchorResult {
  const isEn = Boolean(params.locale && !params.locale.toLowerCase().startsWith('zh'));
  const anchorId = normalizePriceAnchorId(params.anchorId);
  const yuan = Math.max(0, Number.isFinite(params.cents) ? params.cents : 0) / 100;

  let emoji = '☕';
  let name = isEn ? 'Iced Americano' : '冰美式';
  let unit = isEn ? 'cups of' : '杯';
  let unitPriceYuan = 18;

  if (anchorId === 'custom') {
    emoji = '🏷️';
    const trimmed = Array.from((params.customName ?? '').trim()).slice(0, 12).join('');
    name = trimmed || (isEn ? 'Treat' : '猪脚饭');
    unit = isEn ? 'x' : '份';
    const rawPrice = Number(params.customPriceYuan);
    unitPriceYuan = Number.isFinite(rawPrice) && rawPrice >= 1 ? Math.min(100_000, Math.round(rawPrice)) : 20;
  } else {
    const preset = MOYU_PRICE_ANCHOR_PRESETS.find((p) => p.id === anchorId) ?? MOYU_PRICE_ANCHOR_PRESETS[0];
    emoji = preset.emoji;
    name = isEn ? preset.labelEn : preset.labelZh;
    unit = isEn ? preset.unitEn : preset.unitZh;
    unitPriceYuan = preset.priceYuan;
  }

  const count = unitPriceYuan > 0 ? yuan / unitPriceYuan : 0;
  const countFormatted = count >= 100 ? Math.round(count).toString() : count.toFixed(1);
  const summaryText = isEn
    ? `${emoji} ≈ ${countFormatted} ${unit} ${name}`
    : `${emoji} 已摸出 ${countFormatted} ${unit}${name}`;

  return {
    anchorId,
    emoji,
    name,
    unitPriceYuan,
    count,
    countFormatted,
    summaryText,
  };
}

export interface MoyuPeriodDailyPoint {
  date: string;
  shortLabel: string;
  earnedTotalCents: number;
  fishEarnedCents: number;
  workSeconds: number;
  fishSeconds: number;
  dailyStandardSeconds: number;
  fishRatioPct: number;
}

export interface MoyuBestFishDay {
  date: string;
  fishEarnedCents: number;
  fishSeconds: number;
}

export interface MoyuPeriodReport {
  period: MoyuReportPeriod;
  anchorDate: string;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  code: string;
  activeDays: number;
  fishDays: number;
  streakDays: number;
  targetTotalCents: number;
  earnedTotalCents: number;
  workEarnedCents: number;
  fishEarnedCents: number;
  workSeconds: number;
  fishSeconds: number;
  unloggedSeconds: number;
  standardTotalSeconds: number;
  fishRatioPct: number;
  rankId: string;
  rankTitle: string;
  bestFishDay: MoyuBestFishDay | null;
  dailyPoints: MoyuPeriodDailyPoint[];
}

export function parseIsoDateParts(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toUtcDate(iso: string): Date | null {
  const p = parseIsoDateParts(iso);
  if (!p) return null;
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

function formatUtcDateIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekDateRange(anchorIso: string): { startDate: string; endDate: string } {
  const d = toUtcDate(anchorIso);
  if (!d) return { startDate: anchorIso, endDate: anchorIso };
  // Monday as start of week (0=Sun -> 6, 1=Mon -> 0, ...)
  const dayOfWeek = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - dayOfWeek * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  return {
    startDate: formatUtcDateIso(start),
    endDate: formatUtcDateIso(end),
  };
}

export function getMonthDateRange(anchorIso: string): { startDate: string; endDate: string; monthKey: string } {
  const p = parseIsoDateParts(anchorIso);
  if (!p) return { startDate: anchorIso, endDate: anchorIso, monthKey: anchorIso.slice(0, 7) };
  const lastDay = new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
  const mm = String(p.month).padStart(2, '0');
  return {
    startDate: `${p.year}-${mm}-01`,
    endDate: `${p.year}-${mm}-${String(lastDay).padStart(2, '0')}`,
    monthKey: `${p.year}-${mm}`,
  };
}

function classifyPeriodRank(
  workSeconds: number,
  fishSeconds: number,
): { rankId: string; rankTitle: string; fishRatioPct: number } {
  const total = Math.max(0, workSeconds) + Math.max(0, fishSeconds);
  if (fishSeconds <= 0 || total <= 0) {
    return { rankId: 'roll_king', rankTitle: '纯正卷王', fishRatioPct: 0 };
  }
  const fishRatioPct = (fishSeconds / total) * 100;
  if (fishRatioPct < 20) return { rankId: 'punctual', rankTitle: '精准卡点人', fishRatioPct };
  if (fishRatioPct < 50) return { rankId: 'wellness', rankTitle: '带薪养生家', fishRatioPct };
  return { rankId: 'master', rankTitle: '深海摸鱼大师', fishRatioPct };
}

function computeLongestActiveStreak(sortedIsoDates: string[]): number {
  if (sortedIsoDates.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sortedIsoDates.length; i++) {
    const prev = toUtcDate(sortedIsoDates[i - 1]);
    const next = toUtcDate(sortedIsoDates[i]);
    if (!prev || !next) continue;
    const diffDays = Math.round((next.getTime() - prev.getTime()) / 86_400_000);
    if (diffDays === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else if (diffDays > 1) {
      cur = 1;
    }
  }
  return best;
}

export function aggregateMoyuPeriodReport(
  reports: readonly MoyuDailyReport[],
  period: MoyuReportPeriod,
  anchorDate: string,
): MoyuPeriodReport {
  let startDate = anchorDate;
  let endDate = anchorDate;
  let rangeLabel = anchorDate;
  let code = `#MC-${anchorDate.replace(/-/g, '')}`;

  if (period === 'week') {
    const r = getWeekDateRange(anchorDate);
    startDate = r.startDate;
    endDate = r.endDate;
    rangeLabel = `${startDate.slice(5)} ~ ${endDate.slice(5)}`;
    code = `#MC-W${startDate.replace(/-/g, '').slice(2)}`;
  } else if (period === 'month') {
    const r = getMonthDateRange(anchorDate);
    startDate = r.startDate;
    endDate = r.endDate;
    rangeLabel = r.monthKey;
    code = `#MC-M${r.monthKey.replace(/-/g, '')}`;
  }

  // Deduplicate by date (latest entry wins) and filter into [startDate, endDate]
  const byDate = new Map<string, MoyuDailyReport>();
  for (const r of reports) {
    if (!r || !r.date) continue;
    if (r.date >= startDate && r.date <= endDate) {
      byDate.set(r.date, r);
    }
  }

  const matched = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  let targetTotalCents = 0;
  let earnedTotalCents = 0;
  let workEarnedCents = 0;
  let fishEarnedCents = 0;
  let workSeconds = 0;
  let fishSeconds = 0;
  let unloggedSeconds = 0;
  let standardTotalSeconds = 0;
  let activeDays = 0;
  let fishDays = 0;
  let bestFishDay: MoyuBestFishDay | null = null;
  const fishDates: string[] = [];
  const activeDates: string[] = [];
  const dailyPoints: MoyuPeriodDailyPoint[] = [];

  for (const r of matched) {
    targetTotalCents += Math.max(0, r.dailySalaryCents);
    earnedTotalCents += Math.max(0, r.earnedTotalCents);
    workEarnedCents += Math.max(0, r.workEarnedCents);
    fishEarnedCents += Math.max(0, r.fishEarnedCents);
    workSeconds += Math.max(0, r.workSeconds);
    fishSeconds += Math.max(0, r.fishSeconds);
    unloggedSeconds += Math.max(0, r.unloggedSeconds);
    standardTotalSeconds += Math.max(1, r.dailyStandardSeconds);

    const hasActivity = r.workSeconds + r.fishSeconds > 0 || r.earnedTotalCents > 0;
    if (hasActivity) {
      activeDays += 1;
      activeDates.push(r.date);
    }
    if (r.fishSeconds > 0 || r.fishEarnedCents > 0) {
      fishDays += 1;
      fishDates.push(r.date);
      if (
        !bestFishDay ||
        r.fishEarnedCents > bestFishDay.fishEarnedCents ||
        (r.fishEarnedCents === bestFishDay.fishEarnedCents && r.fishSeconds > bestFishDay.fishSeconds)
      ) {
        bestFishDay = {
          date: r.date,
          fishEarnedCents: r.fishEarnedCents,
          fishSeconds: r.fishSeconds,
        };
      }
    }

    dailyPoints.push({
      date: r.date,
      shortLabel: r.date.slice(5),
      earnedTotalCents: r.earnedTotalCents,
      fishEarnedCents: r.fishEarnedCents,
      workSeconds: r.workSeconds,
      fishSeconds: r.fishSeconds,
      dailyStandardSeconds: Math.max(1, r.dailyStandardSeconds),
      fishRatioPct: r.fishRatioPct,
    });
  }

  const { rankId, rankTitle, fishRatioPct } = classifyPeriodRank(workSeconds, fishSeconds);
  const streakDays = computeLongestActiveStreak(fishDates.length > 0 ? fishDates : activeDates);

  return {
    period,
    anchorDate,
    startDate,
    endDate,
    rangeLabel,
    code,
    activeDays,
    fishDays,
    streakDays,
    targetTotalCents,
    earnedTotalCents,
    workEarnedCents,
    fishEarnedCents,
    workSeconds,
    fishSeconds,
    unloggedSeconds,
    standardTotalSeconds: Math.max(1, standardTotalSeconds),
    fishRatioPct,
    rankId,
    rankTitle,
    bestFishDay,
    dailyPoints,
  };
}
