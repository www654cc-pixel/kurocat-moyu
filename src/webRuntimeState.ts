import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './tailKeyTypes';
import type { KeyboardLayoutId } from './keyboardLayout';
import type { CatNameTagMap } from './catNameTag';
import type { TreatFlavor } from './treatTypes';
import type {
  MoyuDailyReport,
  MoyuMode,
  MoyuSettings,
  MoyuSnapshot,
} from './moyuTypes';
import {
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
  normalizeSleepMaskStyle,
  normalizeTodoStandStyle,
} from './moyuVisualTypes';
import { normalizePaydayDay, normalizePiggyScreenMode } from './moyuCountdown';
import { normalizePriceAnchorId } from './moyuSummary';
import { DEFAULT_HOVER_FADE_OPACITY, normalizeHoverFadeOpacity } from './hoverFade';
import { normalizePetMonologueMode, type PetMonologueMode } from './petMonologue';

export interface WebAppSettings {
  x: number | null;
  y: number | null;
  displayId?: string | null;
  windowsDisplayId?: string | null;
  scale: number;
  opacity?: number;
  hoverFadeEnabled?: boolean;
  hoverFadeOpacity?: number;
  alwaysOnTop: boolean;
  yieldOnFullscreen?: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  soundEnabled: boolean;
  idlePurrEnabled?: boolean;
  typingSoundEnabled?: boolean;
  soundVolume?: number;
  soundMuted?: boolean;
  expressionHotkeys?: boolean;
  pauseHotkey?: string;
  autostart: boolean;
  autostartAdmin?: boolean;
  catBreed: string;
  laoWuHandover?: boolean;
  mcpEnabled: boolean;
  mcpPort: number;
  keyboardLayout: KeyboardLayoutId;
  trackpadEnabled?: boolean;
  whiteKeyboard?: boolean;
  keyboardOrientation: KeyboardOrientation;
  privacyPasswordGuard: boolean;
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  obsEnabled?: boolean;
  obsPort?: number;
  obsHidePet?: boolean;
  obsEyeAnchor?: string;
  liveCaptureEnabled?: boolean;
  liveChromaColor?: 'blue' | 'green' | 'magenta';
  liveHidePet?: boolean;
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  catNameTags?: CatNameTagMap;
  headphoneMode?: 'auto' | 'on' | 'off';
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  gamepadMode?: 'auto' | 'off' | 'on';
  eyeGazeMode?: 'screen' | 'window';
  eyeGazeModeV2?: boolean;
  monologueMode?: PetMonologueMode;
  fpsCap?: number;
  language?: string;
  treatFlavor?: TreatFlavor;
  treatFedCount?: number;
  onboardingSeen?: boolean;
  lastSeenVersion?: string;
  autoCheckUpdate?: boolean;
}

export interface MoyuRateSnapshot {
  annualSalaryCents: number;
  monthlyPaidDaysHundredths: number;
  dailyStandardSeconds: number;
}

export interface MoyuDayRecord {
  date: string;
  rate: MoyuRateSnapshot;
  workSeconds: number;
  fishSeconds: number;
  dayCompleteEmitted: boolean;
}

export interface MoyuAmounts {
  dailySalaryCents: number;
  earnedTotalCents: number;
  workEarnedCents: number;
  fishEarnedCents: number;
  perSecondMicroYuan: number;
}

export const WEB_DEFAULT_MOYU_SETTINGS: MoyuSettings = {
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

export const WEB_DEMO_MOYU_SETTINGS: MoyuSettings = {
  ...WEB_DEFAULT_MOYU_SETTINGS,
  annualSalaryCents: 24_000_000, // ¥240,000/yr default showcase salary (¥20,000/mo @ 12 months)
};

export function createDefaultWebSettings(isMac = false): WebAppSettings {
  return {
    x: null,
    y: null,
    displayId: null,
    windowsDisplayId: null,
    scale: 1,
    opacity: 1,
    hoverFadeEnabled: false,
    hoverFadeOpacity: DEFAULT_HOVER_FADE_OPACITY,
    alwaysOnTop: true,
    yieldOnFullscreen: false,
    clickThroughLocked: false,
    showKeyBubbles: true,
    soundEnabled: true,
    idlePurrEnabled: false,
    typingSoundEnabled: false,
    soundVolume: 1,
    soundMuted: false,
    expressionHotkeys: true,
    pauseHotkey: 'Alt+Shift+P',
    autostart: false,
    autostartAdmin: false,
    catBreed: 'black',
    laoWuHandover: true,
    mcpEnabled: true,
    mcpPort: 27420,
    keyboardLayout: isMac ? 'macbook' : '65',
    trackpadEnabled: false,
    whiteKeyboard: false,
    keyboardOrientation: 'cat',
    privacyPasswordGuard: true,
    tailKeyMode: 'smart',
    tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
    obsEnabled: false,
    obsPort: 27421,
    obsHidePet: false,
    obsEyeAnchor: 'center',
    liveCaptureEnabled: false,
    liveChromaColor: 'blue',
    liveHidePet: false,
    collarColor: 'none',
    catNameTags: {},
    headphoneMode: 'off',
    tabletMode: 'auto',
    gamepadMode: 'auto',
    eyeGazeMode: 'window',
    eyeGazeModeV2: true,
    monologueMode: 'normal',
    fpsCap: 0,
    language: 'auto',
    treatFlavor: 'tuna',
    treatFedCount: 0,
    onboardingSeen: false,
    lastSeenVersion: '',
    autoCheckUpdate: false,
  };
}

export function mergeWebSettings(
  current: WebAppSettings,
  patch: Partial<WebAppSettings> | null | undefined,
): WebAppSettings {
  if (!patch || typeof patch !== 'object') return { ...current };
  const merged: WebAppSettings = {
    ...current,
    ...patch,
  };
  merged.scale =
    typeof merged.scale === 'number' && Number.isFinite(merged.scale)
      ? Math.max(0.2, Math.min(1.5, merged.scale))
      : 1;
  merged.opacity =
    typeof merged.opacity === 'number' && Number.isFinite(merged.opacity)
      ? Math.max(
          0.2,
          Math.min(1.0, merged.opacity >= 10 && merged.opacity <= 100 ? merged.opacity / 100 : merged.opacity),
        )
      : 1;
  merged.hoverFadeEnabled = Boolean(merged.hoverFadeEnabled);
  merged.hoverFadeOpacity = normalizeHoverFadeOpacity(merged.hoverFadeOpacity);
  merged.soundVolume =
    typeof merged.soundVolume === 'number' && Number.isFinite(merged.soundVolume)
      ? Math.max(
          0,
          Math.min(
            1,
            merged.soundVolume >= 10 && merged.soundVolume <= 100 ? merged.soundVolume / 100 : merged.soundVolume,
          ),
        )
      : 1;
  merged.tailKeyIds = Array.isArray(merged.tailKeyIds)
    ? Array.from(new Set(merged.tailKeyIds.filter((id): id is string => typeof id === 'string' && id.length > 0)))
    : [...DEFAULT_TAIL_KEY_IDS];
  merged.catNameTags =
    merged.catNameTags && typeof merged.catNameTags === 'object' ? { ...merged.catNameTags } : {};
  if (merged.catBreed === 'dafeiyu' || merged.catBreed === 'pomeranian') {
    merged.catBreed = 'black';
  }
  merged.treatFedCount =
    typeof merged.treatFedCount === 'number' && Number.isFinite(merged.treatFedCount)
      ? Math.max(0, Math.floor(merged.treatFedCount))
      : 0;
  if (patch.eyeGazeMode === 'screen' || patch.eyeGazeMode === 'window') {
    merged.eyeGazeMode = patch.eyeGazeMode;
  } else if (merged.eyeGazeMode !== 'screen' && merged.eyeGazeMode !== 'window') {
    merged.eyeGazeMode = 'window';
  }
  merged.eyeGazeModeV2 = true;
  if (patch.monologueMode !== undefined) {
    merged.monologueMode = normalizePetMonologueMode(patch.monologueMode);
  } else {
    merged.monologueMode = normalizePetMonologueMode(merged.monologueMode);
  }
  if (typeof patch.lastSeenVersion === 'string') {
    const trimmed = patch.lastSeenVersion.trim();
    merged.lastSeenVersion = trimmed || (typeof current.lastSeenVersion === 'string' ? current.lastSeenVersion.trim() : '');
  } else {
    merged.lastSeenVersion = typeof current.lastSeenVersion === 'string' ? current.lastSeenVersion.trim() : '';
  }
  return merged;
}

export function normalizeMoyuSettings(
  patch: Partial<MoyuSettings> | null | undefined,
  base: MoyuSettings = WEB_DEFAULT_MOYU_SETTINGS,
): MoyuSettings {
  const s: MoyuSettings = {
    ...base,
    ...(patch ?? {}),
  };
  const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  return {
    annualSalaryCents: clampInt(s.annualSalaryCents, 0, 100_000_000_000, base.annualSalaryCents),
    salaryBasis: s.salaryBasis === 'post_tax' ? 'post_tax' : 'pre_tax',
    monthlyPaidDaysHundredths: clampInt(s.monthlyPaidDaysHundredths, 100, 3100, base.monthlyPaidDaysHundredths),
    dailyStandardSeconds: clampInt(s.dailyStandardSeconds, 1800, 86_400, base.dailyStandardSeconds),
    workStartMinute: clampInt(s.workStartMinute, 0, 1439, base.workStartMinute),
    workEndMinute: clampInt(s.workEndMinute, 1, 1440, base.workEndMinute),
    lunchEnabled: Boolean(s.lunchEnabled),
    lunchStartMinute: clampInt(s.lunchStartMinute, 0, 1439, base.lunchStartMinute),
    lunchEndMinute: clampInt(s.lunchEndMinute, 1, 1440, base.lunchEndMinute),
    autoIdleEnabled: Boolean(s.autoIdleEnabled),
    autoIdleMinutes: clampInt(s.autoIdleMinutes, 1, 60, base.autoIdleMinutes),
    toggleHotkey: typeof s.toggleHotkey === 'string' && s.toggleHotkey.trim() ? s.toggleHotkey.trim() : 'Alt+Shift+M',
    bossHotkey: typeof s.bossHotkey === 'string' && s.bossHotkey.trim() ? s.bossHotkey.trim() : 'Alt+Shift+B',
    milestoneYuan: clampInt(s.milestoneYuan, 1, 1000, base.milestoneYuan),
    propSleepMask: Boolean(s.propSleepMask),
    propCoffeeCup: Boolean(s.propCoffeeCup),
    propTodoStand: s.propTodoStand === undefined ? base.propTodoStand : Boolean(s.propTodoStand),
    propCollarTagSync: Boolean(s.propCollarTagSync),
    trayFishIconEnabled: Boolean(s.trayFishIconEnabled),
    sfxEnabled: Boolean(s.sfxEnabled),
    sfxMilestoneEnabled: Boolean(s.sfxMilestoneEnabled),
    hudVisible: Boolean(s.hudVisible),
    coffeeCupStyle: normalizeCoffeeCupStyle(s.coffeeCupStyle),
    piggyBankStyle: normalizePiggyBankStyle(s.piggyBankStyle),
    sleepMaskStyle: normalizeSleepMaskStyle(s.sleepMaskStyle),
    todoStandStyle: normalizeTodoStandStyle(s.todoStandStyle),
    piggyScreenMode: normalizePiggyScreenMode(s.piggyScreenMode),
    paydayDay: normalizePaydayDay(s.paydayDay, base.paydayDay),
    offWorkCelebrationEnabled:
      s.offWorkCelebrationEnabled === undefined
        ? base.offWorkCelebrationEnabled
        : Boolean(s.offWorkCelebrationEnabled),
    priceAnchorId: normalizePriceAnchorId(s.priceAnchorId),
    customAnchorName:
      typeof s.customAnchorName === 'string' ? s.customAnchorName.trim().slice(0, 12) : base.customAnchorName,
    customAnchorPriceYuan: clampInt(s.customAnchorPriceYuan, 1, 100_000, base.customAnchorPriceYuan),
    wellnessEnabled:
      s.wellnessEnabled === undefined ? base.wellnessEnabled : Boolean(s.wellnessEnabled),
    wellnessIntervalMinutes: clampInt(s.wellnessIntervalMinutes, 15, 120, base.wellnessIntervalMinutes),
    wellnessBreakMinutes: clampInt(s.wellnessBreakMinutes, 1, 15, base.wellnessBreakMinutes),
  };
}

export function formatLocalDateISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createMoyuDayRecord(date: string, settings: MoyuSettings): MoyuDayRecord {
  return {
    date,
    rate: {
      annualSalaryCents: settings.annualSalaryCents,
      monthlyPaidDaysHundredths: Math.max(100, Math.min(3100, settings.monthlyPaidDaysHundredths)),
      dailyStandardSeconds: Math.max(1800, Math.min(86_400, settings.dailyStandardSeconds)),
    },
    workSeconds: 0,
    fishSeconds: 0,
    dayCompleteEmitted: false,
  };
}

export function createWebDemoMoyuDayRecord(date: string, settings: MoyuSettings): MoyuDayRecord {
  const rec = createMoyuDayRecord(date, settings);
  if (settings.annualSalaryCents > 0) {
    const std = rec.rate.dailyStandardSeconds;
    const workSeconds = Math.min(10_800, std); // 3h focused work
    const fishSeconds = Math.min(2_700, Math.max(0, std - workSeconds)); // 45m paid slacking
    rec.workSeconds = workSeconds;
    rec.fishSeconds = fishSeconds;
  }
  return rec;
}

/**
 * Seeds deterministic recent demo days for the browser playground so Weekly / Monthly
 * thermal receipts showcase streak, best-fishing-day, and daily breakdown bars right away.
 */
export function createWebDemoMoyuHistory(
  now: Date,
  settings: MoyuSettings,
): Record<string, MoyuDayRecord> {
  const out: Record<string, MoyuDayRecord> = {};
  const todayIso = formatLocalDateISO(now);
  out[todayIso] = createWebDemoMoyuDayRecord(todayIso, settings);
  if (settings.annualSalaryCents <= 0) return out;

  const samples: ReadonlyArray<{ daysAgo: number; workFrac: number; fishFrac: number }> = [
    { daysAgo: 1, workFrac: 0.72, fishFrac: 0.28 },
    { daysAgo: 2, workFrac: 0.58, fishFrac: 0.42 },
    { daysAgo: 3, workFrac: 0.81, fishFrac: 0.19 },
    { daysAgo: 4, workFrac: 0.65, fishFrac: 0.35 },
    { daysAgo: 5, workFrac: 0.76, fishFrac: 0.24 },
  ];
  for (const s of samples) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - s.daysAgo);
    const iso = formatLocalDateISO(d);
    const rec = createMoyuDayRecord(iso, settings);
    const std = rec.rate.dailyStandardSeconds;
    rec.workSeconds = Math.round(std * s.workFrac);
    rec.fishSeconds = Math.max(0, Math.min(std - rec.workSeconds, Math.round(std * s.fishFrac)));
    rec.dayCompleteEmitted = true;
    out[iso] = rec;
  }
  return out;
}

export function paidSegments(settings: MoyuSettings): Array<[number, number]> {
  const start = settings.workStartMinute * 60;
  const end = settings.workEndMinute * 60;
  if (end <= start) return [];
  if (!settings.lunchEnabled || settings.lunchEndMinute <= settings.lunchStartMinute) {
    return [[start, end]];
  }
  const lunchStart = settings.lunchStartMinute * 60;
  const lunchEnd = settings.lunchEndMinute * 60;
  if (lunchEnd <= start || lunchStart >= end) {
    return [[start, end]];
  }
  const out: Array<[number, number]> = [];
  if (lunchStart > start) {
    out.push([start, Math.min(lunchStart, end)]);
  }
  if (lunchEnd < end) {
    out.push([Math.max(lunchEnd, start), end]);
  }
  return out;
}

export function isInPaidWindow(secOfDay: number, settings: MoyuSettings): boolean {
  return paidSegments(settings).some(([s, e]) => secOfDay >= s && secOfDay < e);
}

export function scheduledPaidSecondsTotal(settings: MoyuSettings): number {
  return paidSegments(settings).reduce((acc, [s, e]) => acc + Math.max(0, e - s), 0);
}

export function elapsedPaidWindowSeconds(secOfDay: number, settings: MoyuSettings): number {
  return paidSegments(settings).reduce((acc, [s, e]) => {
    if (secOfDay <= s) return acc;
    return acc + Math.max(0, Math.min(secOfDay, e) - s);
  }, 0);
}

export function computeMoyuAmounts(day: MoyuDayRecord): MoyuAmounts {
  const annual = Math.max(0, Math.round(day.rate.annualSalaryCents));
  const denomDay = 12 * Math.max(1, day.rate.monthlyPaidDaysHundredths);
  const stdSecs = Math.max(1, day.rate.dailyStandardSeconds);
  const denomSec = denomDay * stdSecs;

  const accrued = Math.min(stdSecs, Math.max(0, day.workSeconds) + Math.max(0, day.fishSeconds));
  const fish = Math.min(stdSecs, Math.max(0, day.fishSeconds));

  const dailySalaryCents = Math.round((annual * 100) / denomDay);
  const earnedTotalCents = Math.round((annual * 100 * accrued) / denomSec);
  const fishEarnedCents = Math.round((annual * 100 * fish) / denomSec);
  const workEarnedCents = Math.max(0, earnedTotalCents - fishEarnedCents);
  const perSecondMicroYuan = Math.round((annual * 1_000_000) / denomSec);

  return {
    dailySalaryCents,
    earnedTotalCents,
    workEarnedCents,
    fishEarnedCents,
    perSecondMicroYuan,
  };
}

export function classifyMoyuRank(
  workSeconds: number,
  fishSeconds: number,
): { rankId: string; rankTitle: string; fishRatioPct: number } {
  const accrued = Math.max(0, workSeconds) + Math.max(0, fishSeconds);
  if (fishSeconds <= 0 || accrued <= 0) {
    return { rankId: 'roll_king', rankTitle: '纯正卷王', fishRatioPct: 0 };
  }
  const fishRatioPct = (fishSeconds / accrued) * 100;
  if (fishRatioPct < 20) {
    return { rankId: 'punctual', rankTitle: '精准卡点人', fishRatioPct };
  }
  if (fishRatioPct < 50) {
    return { rankId: 'wellness', rankTitle: '带薪养生家', fishRatioPct };
  }
  return { rankId: 'master', rankTitle: '深海摸鱼大师', fishRatioPct };
}

export function buildMoyuSnapshot(params: {
  settings: MoyuSettings;
  day: MoyuDayRecord;
  mode: MoyuMode;
  bossConcealed: boolean;
  secOfDay: number;
}): MoyuSnapshot {
  const { settings, day, mode, bossConcealed, secOfDay } = params;
  const amounts = computeMoyuAmounts(day);
  const { rankId, rankTitle, fishRatioPct } = classifyMoyuRank(day.workSeconds, day.fishSeconds);
  const stdSecs = Math.max(1, day.rate.dailyStandardSeconds);
  const accrued = Math.min(stdSecs, day.workSeconds + day.fishSeconds);
  const elapsedPaid = elapsedPaidWindowSeconds(secOfDay, settings);
  const unloggedSeconds = Math.max(0, elapsedPaid - accrued);
  const scheduledTotal = scheduledPaidSecondsTotal(settings);
  const progressWorkPct = Math.min(100, (day.workSeconds / stdSecs) * 100);
  const progressFishPct = Math.min(100 - progressWorkPct, (day.fishSeconds / stdSecs) * 100);

  return {
    settings: { ...settings },
    mode,
    isFishing: mode !== 'working',
    bossConcealed,
    date: day.date,
    inPaidWindow: isInPaidWindow(secOfDay, settings),
    workSeconds: day.workSeconds,
    fishSeconds: day.fishSeconds,
    accruedSeconds: accrued,
    dailyStandardSeconds: stdSecs,
    unloggedSeconds,
    scheduledPaidSecondsTotal: scheduledTotal,
    scheduleMismatchSeconds: scheduledTotal - settings.dailyStandardSeconds,
    dailySalaryCents: amounts.dailySalaryCents,
    earnedTotalCents: amounts.earnedTotalCents,
    workEarnedCents: amounts.workEarnedCents,
    fishEarnedCents: amounts.fishEarnedCents,
    perSecondMicroYuan: amounts.perSecondMicroYuan,
    fishRatioPct,
    progressWorkPct,
    progressFishPct,
    rankId,
    rankTitle,
    toggleHotkeyStatus: 'active',
    bossHotkeyStatus: 'active',
    ratePendingNextDay: false,
  };
}

export function buildMoyuDailyReport(
  day: MoyuDayRecord,
  unloggedSeconds = 0,
): MoyuDailyReport {
  const amounts = computeMoyuAmounts(day);
  const { rankId, rankTitle, fishRatioPct } = classifyMoyuRank(day.workSeconds, day.fishSeconds);
  return {
    date: day.date,
    dailySalaryCents: amounts.dailySalaryCents,
    earnedTotalCents: amounts.earnedTotalCents,
    workEarnedCents: amounts.workEarnedCents,
    fishEarnedCents: amounts.fishEarnedCents,
    workSeconds: day.workSeconds,
    fishSeconds: day.fishSeconds,
    unloggedSeconds: Math.max(0, unloggedSeconds),
    dailyStandardSeconds: Math.max(1, day.rate.dailyStandardSeconds),
    fishRatioPct,
    rankId,
    rankTitle,
  };
}

const DOM_CODE_TO_VK: Record<string, number> = {
  Escape: 0x1b,
  Backquote: 0xc0,
  Digit1: 0x31,
  Digit2: 0x32,
  Digit3: 0x33,
  Digit4: 0x34,
  Digit5: 0x35,
  Digit6: 0x36,
  Digit7: 0x37,
  Digit8: 0x38,
  Digit9: 0x39,
  Digit0: 0x30,
  Minus: 0xbd,
  Equal: 0xbb,
  Backspace: 0x08,
  Tab: 0x09,
  KeyQ: 0x51,
  KeyW: 0x57,
  KeyE: 0x45,
  KeyR: 0x52,
  KeyT: 0x54,
  KeyY: 0x59,
  KeyU: 0x55,
  KeyI: 0x49,
  KeyO: 0x4f,
  KeyP: 0x50,
  BracketLeft: 0xdb,
  BracketRight: 0xdd,
  Backslash: 0xdc,
  CapsLock: 0x14,
  KeyA: 0x41,
  KeyS: 0x53,
  KeyD: 0x44,
  KeyF: 0x46,
  KeyG: 0x47,
  KeyH: 0x48,
  KeyJ: 0x4a,
  KeyK: 0x4b,
  KeyL: 0x4c,
  Semicolon: 0xba,
  Quote: 0xde,
  Enter: 0x0d,
  ShiftLeft: 0xa0,
  KeyZ: 0x5a,
  KeyX: 0x58,
  KeyC: 0x43,
  KeyV: 0x56,
  KeyB: 0x42,
  KeyN: 0x4e,
  KeyM: 0x4d,
  Comma: 0xbc,
  Period: 0xbe,
  Slash: 0xbf,
  ShiftRight: 0xa1,
  ControlLeft: 0xa2,
  MetaLeft: 0x5b,
  AltLeft: 0xa4,
  Space: 0x20,
  AltRight: 0xa5,
  MetaRight: 0x5c,
  ContextMenu: 0x5d,
  ControlRight: 0xa3,
  ArrowLeft: 0x25,
  ArrowUp: 0x26,
  ArrowRight: 0x27,
  ArrowDown: 0x28,
  Insert: 0x2d,
  Delete: 0x2e,
  Home: 0x24,
  End: 0x23,
  PageUp: 0x21,
  PageDown: 0x22,
  F1: 0x70,
  F2: 0x71,
  F3: 0x72,
  F4: 0x73,
  F5: 0x74,
  F6: 0x75,
  F7: 0x76,
  F8: 0x77,
  F9: 0x78,
  F10: 0x79,
  F11: 0x7a,
  F12: 0x7b,
  NumLock: 0x90,
  Numpad0: 0x60,
  Numpad1: 0x61,
  Numpad2: 0x62,
  Numpad3: 0x63,
  Numpad4: 0x64,
  Numpad5: 0x65,
  Numpad6: 0x66,
  Numpad7: 0x67,
  Numpad8: 0x68,
  Numpad9: 0x69,
  NumpadMultiply: 0x6a,
  NumpadAdd: 0x6b,
  NumpadSubtract: 0x6d,
  NumpadDecimal: 0x6e,
  NumpadDivide: 0x6f,
  NumpadEnter: 0x10d,
};

export function mapDomCodeToVk(code: string, fallbackKeyCode?: number): number | null {
  if (code && Object.prototype.hasOwnProperty.call(DOM_CODE_TO_VK, code)) {
    return DOM_CODE_TO_VK[code];
  }
  if (typeof fallbackKeyCode === 'number' && fallbackKeyCode > 0 && fallbackKeyCode <= 0x1ff) {
    return fallbackKeyCode;
  }
  return null;
}
