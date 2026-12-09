import badgeMasterUrl from './assets/moyu/badge-master.png';
import badgePunctualUrl from './assets/moyu/badge-punctual.png';
import badgeRollKingUrl from './assets/moyu/badge-roll-king.png';
import badgeWellnessUrl from './assets/moyu/badge-wellness.png';
import type {
  MoyuCoffeeCupStyle,
  MoyuPiggyBankStyle,
  MoyuSleepMaskStyle,
  MoyuTodoStandStyle,
} from './moyuVisualTypes';
import type { MoyuPiggyScreenMode } from './moyuCountdown';
import type { MoyuPriceAnchorId } from './moyuSummary';

export type MoyuMode = 'working' | 'fishing_manual' | 'fishing_auto';
export type MoyuSalaryBasis = 'pre_tax' | 'post_tax';

export interface MoyuSettings {
  annualSalaryCents: number;
  salaryBasis: MoyuSalaryBasis;
  monthlyPaidDaysHundredths: number;
  dailyStandardSeconds: number;
  workStartMinute: number;
  workEndMinute: number;
  lunchEnabled: boolean;
  lunchStartMinute: number;
  lunchEndMinute: number;
  autoIdleEnabled: boolean;
  autoIdleMinutes: number;
  toggleHotkey: string;
  bossHotkey: string;
  milestoneYuan: number;
  propSleepMask: boolean;
  propCoffeeCup: boolean;
  propTodoStand: boolean;
  propCollarTagSync: boolean;
  trayFishIconEnabled: boolean;
  sfxEnabled: boolean;
  sfxMilestoneEnabled: boolean;
  hudVisible: boolean;
  coffeeCupStyle: MoyuCoffeeCupStyle;
  piggyBankStyle: MoyuPiggyBankStyle;
  sleepMaskStyle: MoyuSleepMaskStyle;
  todoStandStyle: MoyuTodoStandStyle;
  piggyScreenMode: MoyuPiggyScreenMode;
  paydayDay: number;
  offWorkCelebrationEnabled: boolean;
  priceAnchorId: MoyuPriceAnchorId;
  customAnchorName: string;
  customAnchorPriceYuan: number;
  wellnessEnabled: boolean;
  wellnessIntervalMinutes: number;
  wellnessBreakMinutes: number;
}

export interface MoyuSnapshot {
  settings: MoyuSettings;
  mode: MoyuMode;
  isFishing: boolean;
  bossConcealed: boolean;
  date: string;
  inPaidWindow: boolean;
  workSeconds: number;
  fishSeconds: number;
  accruedSeconds: number;
  dailyStandardSeconds: number;
  unloggedSeconds: number;
  scheduledPaidSecondsTotal: number;
  scheduleMismatchSeconds: number;
  dailySalaryCents: number;
  earnedTotalCents: number;
  workEarnedCents: number;
  fishEarnedCents: number;
  perSecondMicroYuan: number;
  fishRatioPct: number;
  progressWorkPct: number;
  progressFishPct: number;
  rankId: string;
  rankTitle: string;
  toggleHotkeyStatus: string;
  bossHotkeyStatus: string;
  ratePendingNextDay: boolean;
}

export interface MoyuDailyReport {
  date: string;
  dailySalaryCents: number;
  earnedTotalCents: number;
  workEarnedCents: number;
  fishEarnedCents: number;
  workSeconds: number;
  fishSeconds: number;
  unloggedSeconds: number;
  dailyStandardSeconds: number;
  fishRatioPct: number;
  rankId: string;
  rankTitle: string;
}

export interface MoyuMilestoneEvent {
  yuan: number;
  fishEarnedCents: number;
  fishSeconds: number;
}

export interface MoyuBossEvent {
  concealed: boolean;
}

export const DEFAULT_MOYU_SETTINGS: MoyuSettings = {
  annualSalaryCents: 0,
  salaryBasis: 'pre_tax',
  monthlyPaidDaysHundredths: 2175,
  dailyStandardSeconds: 28_800,
  workStartMinute: 9 * 60,
  workEndMinute: 18 * 60,
  lunchEnabled: true,
  lunchStartMinute: 12 * 60,
  lunchEndMinute: 13 * 60,
  autoIdleEnabled: false,
  autoIdleMinutes: 5,
  toggleHotkey: 'Alt+Shift+M',
  bossHotkey: 'Alt+Shift+B',
  milestoneYuan: 10,
  propSleepMask: true,
  propCoffeeCup: true,
  propTodoStand: true,
  propCollarTagSync: true,
  trayFishIconEnabled: true,
  sfxEnabled: true,
  sfxMilestoneEnabled: true,
  hudVisible: true,
  coffeeCupStyle: 'classic',
  piggyBankStyle: 'classic',
  sleepMaskStyle: 'classic',
  todoStandStyle: 'classic',
  piggyScreenMode: 'earnings',
  paydayDay: 15,
  offWorkCelebrationEnabled: true,
  priceAnchorId: 'americano',
  customAnchorName: '',
  customAnchorPriceYuan: 20,
  wellnessEnabled: true,
  wellnessIntervalMinutes: 45,
  wellnessBreakMinutes: 5,
};

export function rankBadgeUrl(rankId: string): string {
  switch (rankId) {
    case 'roll_king':
      return badgeRollKingUrl;
    case 'punctual':
      return badgePunctualUrl;
    case 'wellness':
      return badgeWellnessUrl;
    case 'master':
    default:
      return badgeMasterUrl;
  }
}

export function rankLabelKey(rankId: string): string {
  switch (rankId) {
    case 'roll_king':
      return 'moyu.rank_roll_king';
    case 'punctual':
      return 'moyu.rank_punctual';
    case 'wellness':
      return 'moyu.rank_wellness';
    case 'master':
    default:
      return 'moyu.rank_master';
  }
}

export function rankQuoteKey(rankId: string): string {
  switch (rankId) {
    case 'roll_king':
      return 'moyu.rank_quote_roll_king';
    case 'punctual':
      return 'moyu.rank_quote_punctual';
    case 'wellness':
      return 'moyu.rank_quote_wellness';
    case 'master':
    default:
      return 'moyu.rank_quote_master';
  }
}

export function formatYuanFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.max(0, cents) : 0;
  return (safe / 100).toFixed(2);
}

export function formatDurationHm(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (safe === 0) return '0m';
  if (safe < 60) return '<1m';
  const totalMins = Math.floor(safe / 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function minutesToHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function hhmmToMinutes(str: string, fallback: number): number {
  const parts = str.trim().split(':');
  if (parts.length !== 2) return fallback;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return fallback;
  }
  return hh * 60 + mm;
}

export function computeRatePreview(
  annualYuan: number,
  monthlyDays: number,
  dailyHours: number,
): { daily: string; hourly: string; perSec: string } {
  const safeAnnual = Number.isFinite(annualYuan) && annualYuan > 0 ? annualYuan : 0;
  const safeDays = Number.isFinite(monthlyDays) ? Math.max(1, Math.min(31, monthlyDays)) : 21.75;
  const safeHours = Number.isFinite(dailyHours) ? Math.max(0.5, Math.min(24, dailyHours)) : 8;
  const daily = safeAnnual / (12 * safeDays);
  const hourly = daily / safeHours;
  const perSec = daily / (safeHours * 3600);
  return {
    daily: daily.toFixed(2),
    hourly: hourly.toFixed(2),
    perSec: perSec.toFixed(4),
  };
}
