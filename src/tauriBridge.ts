import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen, type Event, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow as tauriGetCurrentWindow } from '@tauri-apps/api/window';
import { BUILTIN_WEB_CATS } from './builtinCats';
import { isMacPlatform } from './i18n';
import type { MoyuMode, MoyuSettings, MoyuSnapshot } from './moyuTypes';
import {
  WEB_DEFAULT_MOYU_SETTINGS,
  WEB_DEMO_MOYU_SETTINGS,
  buildMoyuDailyReport,
  buildMoyuSnapshot,
  computeMoyuAmounts,
  createDefaultWebSettings,
  createMoyuDayRecord,
  createWebDemoMoyuDayRecord,
  createWebDemoMoyuHistory,
  formatLocalDateISO,
  mapDomCodeToVk,
  mergeWebSettings,
  normalizeMoyuSettings,
  type MoyuDayRecord,
  type WebAppSettings,
} from './webRuntimeState';

export const isTauriRuntime =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const SETTINGS_STORAGE_KEY = 'moyubox_web_settings_v1';
const MOYU_SETTINGS_STORAGE_KEY = 'moyubox_web_moyu_settings_v2';
const MOYU_DAYS_STORAGE_KEY = 'moyubox_web_moyu_days_v2';
const ACTIVITY_DAYS_STORAGE_KEY = 'moyubox_web_activity_days_v1';
const BROADCAST_CHANNEL_NAME = 'moyubox_web_bridge_v1';

interface WebActivityDayRecord {
  hourlyKeys: number[];
  hourlyClicks: number[];
  clockOutAt: string | null;
}

interface WebActivityDaySnapshot {
  date: string;
  totalKeys: number;
  totalClicks: number;
  hourlyKeys: number[];
  hourlyClicks: number[];
  peakHour: number;
  clockOutAt: string | null;
  personalRank: number;
  personalRankTotalDays: number;
  bestKeys: number;
  isNewRecord: boolean;
  streakDays: number;
  trackingEnabled: boolean;
}

type EventHandler<T = unknown> = (event: Event<T>) => void;

const localListeners = new Map<string, Set<EventHandler>>();
let broadcastChannel: BroadcastChannel | null = null;
let bridgeInitialized = false;

let webSettings: WebAppSettings = loadWebSettings();
let moyuSettings: MoyuSettings = loadMoyuSettings();
let moyuDays: Record<string, MoyuDayRecord> = loadMoyuDays();
let moyuMode: MoyuMode = loadMoyuMode();
let moyuBossConcealed = false;
let moyuTickerStarted = false;
let webFishingActive = false;
let webFishingSnapshot: unknown = null;
let petVisible = true;
let pauseGuardActive = false;

function readStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function loadWebSettings(): WebAppSettings {
  const defaults = createDefaultWebSettings(isMacPlatform());
  const saved = readStorageJson<Partial<WebAppSettings>>(SETTINGS_STORAGE_KEY);
  if (saved && saved.eyeGazeModeV2 !== true) {
    const migrated = mergeWebSettings(defaults, {
      ...saved,
      eyeGazeMode: 'window',
      eyeGazeModeV2: true,
    });
    writeStorageJson(SETTINGS_STORAGE_KEY, migrated);
    return migrated;
  }
  return mergeWebSettings(defaults, saved);
}

function saveWebSettings(next: WebAppSettings): void {
  webSettings = next;
  writeStorageJson(SETTINGS_STORAGE_KEY, next);
}

const MOYU_MODE_STORAGE_KEY = 'kuro-moyu-mode';

function loadMoyuMode(): MoyuMode {
  try {
    const v = localStorage.getItem(MOYU_MODE_STORAGE_KEY);
    if (v === 'working' || v === 'fishing_manual' || v === 'fishing_auto') return v;
  } catch {
    // localStorage unavailable
  }
  return 'working';
}

function saveMoyuMode(): void {
  try {
    localStorage.setItem(MOYU_MODE_STORAGE_KEY, moyuMode);
  } catch {
    // localStorage unavailable
  }
}

function loadMoyuSettings(): MoyuSettings {  const saved = readStorageJson<Partial<MoyuSettings>>(MOYU_SETTINGS_STORAGE_KEY);
  if (!saved || typeof saved !== 'object') {
    const seeded = { ...WEB_DEMO_MOYU_SETTINGS };
    writeStorageJson(MOYU_SETTINGS_STORAGE_KEY, seeded);
    return seeded;
  }
  return normalizeMoyuSettings(saved, WEB_DEFAULT_MOYU_SETTINGS);
}

function saveMoyuSettings(next: MoyuSettings): void {
  moyuSettings = next;
  writeStorageJson(MOYU_SETTINGS_STORAGE_KEY, next);
}

function loadMoyuDays(): Record<string, MoyuDayRecord> {
  const saved = readStorageJson<Record<string, MoyuDayRecord>>(MOYU_DAYS_STORAGE_KEY);
  if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
    return saved;
  }
  const seeded = createWebDemoMoyuHistory(new Date(), moyuSettings);
  writeStorageJson(MOYU_DAYS_STORAGE_KEY, seeded);
  return seeded;
}

function saveMoyuDays(): void {
  writeStorageJson(MOYU_DAYS_STORAGE_KEY, moyuDays);
}

function emptyWebActivityRecord(): WebActivityDayRecord {
  return {
    hourlyKeys: Array.from({ length: 24 }, () => 0),
    hourlyClicks: Array.from({ length: 24 }, () => 0),
    clockOutAt: null,
  };
}

function loadWebActivityDays(): Record<string, WebActivityDayRecord> {
  const saved = readStorageJson<Record<string, WebActivityDayRecord>>(ACTIVITY_DAYS_STORAGE_KEY);
  return saved && typeof saved === 'object' ? saved : {};
}

function saveWebActivityDays(days: Record<string, WebActivityDayRecord>): void {
  writeStorageJson(ACTIVITY_DAYS_STORAGE_KEY, days);
}

function buildWebActivitySnapshot(
  days: Record<string, WebActivityDayRecord>,
  date: string,
): WebActivityDaySnapshot {
  const rec = days[date] ?? emptyWebActivityRecord();
  const hourlyKeys = Array.from({ length: 24 }, (_, i) => Math.max(0, Number(rec.hourlyKeys?.[i]) || 0));
  const hourlyClicks = Array.from({ length: 24 }, (_, i) => Math.max(0, Number(rec.hourlyClicks?.[i]) || 0));
  const totalKeys = hourlyKeys.reduce((acc, n) => acc + n, 0);
  const totalClicks = hourlyClicks.reduce((acc, n) => acc + n, 0);
  let peakHour = 0;
  let peakVal = 0;
  for (let h = 0; h < 24; h++) {
    if (hourlyKeys[h] > peakVal) {
      peakVal = hourlyKeys[h];
      peakHour = h;
    }
  }
  return {
    date,
    totalKeys,
    totalClicks,
    hourlyKeys,
    hourlyClicks,
    peakHour,
    clockOutAt: typeof rec.clockOutAt === 'string' && rec.clockOutAt ? rec.clockOutAt : null,
    personalRank: 1,
    personalRankTotalDays: Math.max(1, Object.keys(days).length),
    bestKeys: totalKeys,
    isNewRecord: totalKeys > 0,
    streakDays: totalKeys > 0 || totalClicks > 0 ? 1 : 0,
    trackingEnabled: true,
  };
}

function formatLocalHhmm(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function currentSecOfDay(now: Date = new Date()): number {
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

function ensureTodayMoyuRecord(now: Date = new Date()): MoyuDayRecord {
  const today = formatLocalDateISO(now);
  let rec = moyuDays[today];
  if (!rec) {
    rec = createWebDemoMoyuDayRecord(today, moyuSettings);
    moyuDays[today] = rec;
    saveMoyuDays();
  }
  return rec;
}

function currentMoyuSnapshot(now: Date = new Date()): MoyuSnapshot {
  const day = ensureTodayMoyuRecord(now);
  const snap = buildMoyuSnapshot({
    settings: moyuSettings,
    day,
    mode: moyuMode,
    bossConcealed: moyuBossConcealed,
    secOfDay: currentSecOfDay(now),
  });
  return {
    ...snap,
    inPaidWindow: moyuSettings.annualSalaryCents > 0,
  };
}

function dispatchLocalEvent<T>(eventName: string, payload: T): void {
  const set = localListeners.get(eventName);
  if (!set || set.size === 0) return;
  const ev: Event<T> = {
    event: eventName,
    id: Math.floor(Math.random() * 1_000_000),
    payload,
  };
  for (const handler of Array.from(set)) {
    try {
      handler(ev as Event<unknown>);
    } catch (err) {
      console.error(`[web-bridge] event listener failed for "${eventName}":`, err);
    }
  }
}

function emitWebEvent<T>(eventName: string, payload: T, broadcast = true): void {
  dispatchLocalEvent(eventName, payload);
  if (broadcast && broadcastChannel) {
    try {
      broadcastChannel.postMessage({ eventName, payload });
    } catch {
      // Ignore postMessage failures
    }
  }
}

function ensureMoyuTicker(): void {
  if (moyuTickerStarted || typeof window === 'undefined') return;
  // Only the authoritative pet stage ticks the localStorage Moyu clock so menu/website/OBS tabs never double-count.
  if (typeof document !== 'undefined' && !document.getElementById('pet-stage')) return;
  moyuTickerStarted = true;
  window.setInterval(() => {
    if (moyuBossConcealed) return;
    moyuMode = loadMoyuMode(); // re-read the shared source of truth every tick
    moyuSettings = loadMoyuSettings();
    moyuDays = loadMoyuDays();
    if (moyuSettings.annualSalaryCents <= 0) return;

    const now = new Date();
    const day = ensureTodayMoyuRecord(now);
    const prevTotal = day.workSeconds + day.fishSeconds;
    if (prevTotal >= day.rate.dailyStandardSeconds) return;

    const beforeFishCents = computeMoyuAmounts(day).fishEarnedCents;
    if (moyuMode !== 'working') {
      day.fishSeconds += 1;
    } else {
      day.workSeconds += 1;
    }
    saveMoyuDays();

    if (moyuMode !== 'working') {
      const afterFishCents = computeMoyuAmounts(day).fishEarnedCents;
      const stepCents = Math.max(1, moyuSettings.milestoneYuan) * 100;
      if (Math.floor(afterFishCents / stepCents) > Math.floor(beforeFishCents / stepCents)) {
        emitWebEvent(
          'kuro-moyu-milestone',
          {
            yuan: moyuSettings.milestoneYuan,
            fishEarnedCents: afterFishCents,
            fishSeconds: day.fishSeconds,
          },
          true,
        );
      }
    }
    const nextTotal = day.workSeconds + day.fishSeconds;
    emitWebEvent('kuro-moyu-state', currentMoyuSnapshot(now), true);
    if (prevTotal < day.rate.dailyStandardSeconds && nextTotal >= day.rate.dailyStandardSeconds) {
      emitWebEvent('kuro-moyu-day-complete', buildMoyuDailyReport(day, 0), true);
    }
  }, 1000);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isUiOverlayTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      '#context-menu, #santa-hat-bubble, #cafe-top-bar, #cafe-hud-canvas, #cafe-latte-studio, #moyu-prop-tooltip, #moyu-report-modal, #moyu-todo-popover, #moyu-wellness-bubble, #moyu-break-pill, #moyu-offwork-banner, #tail-picker-bar, #update-toast, button, input, select, textarea',
    ),
  );
}

function ensureWebBridgeInitialized(): void {
  if (bridgeInitialized || isTauriRuntime || typeof window === 'undefined') return;
  bridgeInitialized = true;

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (msg) => {
        const data = msg.data as { eventName?: string; payload?: unknown } | null;
        if (!data || typeof data.eventName !== 'string') return;
        if (data.eventName === 'kuro-settings' && data.payload && typeof data.payload === 'object') {
          webSettings = mergeWebSettings(webSettings, data.payload as Partial<WebAppSettings>);
        } else if (data.eventName === 'kuro-moyu-state') {
          moyuSettings = loadMoyuSettings();
          moyuDays = loadMoyuDays();
          if (data.payload && typeof data.payload === 'object') {
            const incoming = data.payload as Partial<MoyuSnapshot>;
            if (
              incoming.mode === 'working' ||
              incoming.mode === 'fishing_manual' ||
              incoming.mode === 'fishing_auto'
            ) {
              // In-memory echo only: localStorage stays the single source of truth,
              // so a freshly loaded (working) document can never clobber a running fishing session.
              moyuMode = incoming.mode;
            }
            if (typeof incoming.bossConcealed === 'boolean') {
              moyuBossConcealed = incoming.bossConcealed;
            }
          }
        }
        dispatchLocalEvent(data.eventName, data.payload);
      };
    } catch {
      broadcastChannel = null;
    }
  }

  ensureMoyuTicker();

  // Only install live DOM -> kuro-input/kuro-cursor bridge on the main pet viewport.
  if (document.getElementById('pet-stage')) {
    window.addEventListener('keydown', (e) => {
      if (isEditableTarget(e.target)) return;
      const vk = mapDomCodeToVk(e.code, e.keyCode);
      if (vk === null) return;
      emitWebEvent('kuro-input', { kind: 'keyDown', vk, scan: 0, repeat: e.repeat }, false);
    });

    window.addEventListener('keyup', (e) => {
      if (isEditableTarget(e.target)) return;
      const vk = mapDomCodeToVk(e.code, e.keyCode);
      if (vk === null) return;
      emitWebEvent('kuro-input', { kind: 'keyUp', vk, scan: 0 }, false);
    });

    window.addEventListener('mousemove', (e) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      emitWebEvent(
        'kuro-input',
        {
          kind: 'mouseMove',
          x: e.clientX,
          y: e.clientY,
          nx: Math.max(0, Math.min(1, e.clientX / w)),
          ny: Math.max(0, Math.min(1, e.clientY / h)),
        },
        false,
      );
    });

    window.addEventListener('mousedown', (e) => {
      if (isUiOverlayTarget(e.target)) return;
      const button = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
      emitWebEvent('kuro-input', { kind: 'mouseDown', button }, false);
    });

    window.addEventListener('mouseup', (e) => {
      if (isUiOverlayTarget(e.target)) return;
      const button = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
      emitWebEvent('kuro-input', { kind: 'mouseUp', button }, false);
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (isUiOverlayTarget(e.target)) return;
        const delta = e.deltaY === 0 ? 0 : e.deltaY > 0 ? -1 : 1;
        if (delta !== 0) {
          emitWebEvent('kuro-input', { kind: 'mouseWheel', delta }, false);
        }
      },
      { passive: true },
    );
  }
}

function triggerPngDownload(date: string, pngBase64: string): string {
  const filename = `moyubox-receipt-${date || formatLocalDateISO()}.png`;
  if (typeof document === 'undefined') return filename;
  const href = pngBase64.startsWith('data:') ? pngBase64 : `data:image/png;base64,${pngBase64}`;
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return filename;
}

async function webInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  ensureWebBridgeInitialized();

  switch (cmd) {
    case 'get_settings':
      webSettings = loadWebSettings();
      return { ...webSettings } as unknown as T;

    case 'update_settings': {
      webSettings = loadWebSettings();
      const patch = (args?.patch ?? args) as Partial<WebAppSettings> | undefined;
      const updated = mergeWebSettings(webSettings, patch);
      saveWebSettings(updated);
      emitWebEvent('kuro-settings', updated);
      return { ...updated } as unknown as T;
    }

    case 'save_tail_picker_selection': {
      webSettings = loadWebSettings();
      const keyIds = Array.isArray(args?.keyIds) ? (args.keyIds as string[]) : [];
      const updated = mergeWebSettings(webSettings, {
        tailKeyIds: keyIds,
        tailKeyMode: 'custom',
      });
      saveWebSettings(updated);
      emitWebEvent('kuro-settings', updated);
      return { ...updated } as unknown as T;
    }

    case 'set_autostart_mode': {
      webSettings = loadWebSettings();
      const updated = mergeWebSettings(webSettings, {
        autostart: Boolean(args?.autostart),
        autostartAdmin: Boolean(args?.autostartAdmin),
      });
      saveWebSettings(updated);
      emitWebEvent('kuro-settings', updated);
      return { ...updated } as unknown as T;
    }

    case 'get_cats':
      return BUILTIN_WEB_CATS.map((c) => ({ ...c })) as unknown as T;

    case 'get_app_version':
      return '1.2.10' as unknown as T;

    case 'get_resolved_locale': {
      const loc =
        (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) ||
        'zh-CN';
      return loc as unknown as T;
    }

    case 'get_admin_status':
      return { supported: false, elevated: false, linuxWaylandInputHint: false } as unknown as T;

    case 'get_cached_update_info':
      return null as unknown as T;

    case 'get_pending_whats_new': {
      try {
        const raw = window.localStorage.getItem('moyubox_web_pending_whats_new_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && typeof parsed.version === 'string') {
            return parsed as T;
          }
        }
      } catch {
        // Ignore malformed preview data
      }
      return null as unknown as T;
    }

    case 'check_for_update':
      return {
        currentVersion: '1.2.10',
        latestVersion: '1.2.10',
        hasUpdate: false,
        releaseUrl: 'https://moyu.wangchangyu.cn/',
        assetName: null,
        downloadUrl: null,
        assetSha256: null,
        assetSize: null,
        installKind: 'none',
        notesSummary: '',
        pubDate: null,
        source: 'self-hosted',
        manifestVerified: false,
      } as unknown as T;

    case 'install_update':
      return Promise.reject(new Error('Web preview does not support binary self-update'));

    case 'open_release_page': {
      const rawUrl = typeof args?.url === 'string' ? args.url.trim() : '';
      try {
        const parsed = new URL(rawUrl);
        if (
          parsed.protocol === 'https:' &&
          (parsed.hostname === 'moyu.wangchangyu.cn' ||
            (parsed.hostname === 'github.com' &&
              parsed.pathname.startsWith('/www654cc-pixel/kurocat-moyu/releases')))
        ) {
          const a = document.createElement('a');
          a.href = parsed.toString();
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.click();
        }
      } catch {
        // Ignore malformed URLs
      }
      return undefined as unknown as T;
    }

    case 'get_pet_runtime_status':
      return {
        visible: petVisible,
        pausedGuard: pauseGuardActive,
      } as unknown as T;

    case 'set_pet_visible_from_menu':
      petVisible = Boolean(args?.visible);
      if (petVisible && pauseGuardActive) {
        pauseGuardActive = false;
        emitWebEvent('kuro-pause-guard', false);
      }
      emitWebEvent('kuro-pet-visibility', petVisible);
      return {
        visible: petVisible,
        pausedGuard: pauseGuardActive,
      } as unknown as T;

    case 'toggle_pause_guard_from_menu':
      pauseGuardActive = !pauseGuardActive;
      emitWebEvent('kuro-pause-guard', pauseGuardActive);
      return {
        visible: petVisible,
        pausedGuard: pauseGuardActive,
      } as unknown as T;

    case 'get_display_selector_state':
    case 'select_display_from_menu':
      return { supported: false, displays: [], selectedId: null } as unknown as T;

    case 'get_pause_hotkey_status':
      return 'active' as unknown as T;

    case 'is_win7_ulw_mode':
    case 'get_display_sleeping':
      return false as unknown as T;
    case 'get_game_active':
    case 'get_gpu_eco_active':
    case 'get_tablet_active':
    case 'get_gamepad_active':
    case 'start_pet_drag':
    case 'wait_linux_drag_end':
      return false as unknown as T;

    case 'trackpad_unavailable':
      return true as unknown as T;

    case 'sync_peek_edge_after_drag':
      return 'none' as unknown as T;

    case 'open_context_menu':
      // Signal main.ts to mount and show its built-in inline dark-glass context menu
      return Promise.reject(new Error('web-inline-menu-fallback'));

    case 'open_context_menu_on_tab':
      // The web runtime has no floating panel window, so reuse the inline menu fallback.
      return Promise.reject(new Error('web-inline-menu-fallback'));

    case 'take_menu_pending_tab':
      return null as unknown as T;

    case 'close_context_menu':
      return undefined as unknown as T;

    case 'open_tail_picker_from_menu':
      emitWebEvent('kuro-open-tail-picker', undefined);
      return undefined as unknown as T;

    case 'start_treat_feed_from_menu':
      emitWebEvent('kuro-treat-feed', { action: 'start', flavor: args?.flavor });
      return undefined as unknown as T;

    case 'record_treat_fed': {
      webSettings = loadWebSettings();
      const updated = mergeWebSettings(webSettings, {
        treatFlavor: (args?.flavor as WebAppSettings['treatFlavor']) ?? webSettings.treatFlavor,
        treatFedCount: (webSettings.treatFedCount ?? 0) + 1,
      });
      saveWebSettings(updated);
      emitWebEvent('kuro-settings', updated);
      return undefined as unknown as T;
    }

    case 'trigger_pet_emotion': {
      const emotion = typeof args?.emotion === 'string' ? args.emotion : 'happy';
      emitWebEvent('kuro-pet-interaction', { kind: 'emotion', emotion });
      return undefined as unknown as T;
    }

    case 'broadcast_pet_interaction':
      if (args?.payload) {
        emitWebEvent('kuro-pet-interaction', args.payload);
      }
      return undefined as unknown as T;

    case 'preview_scale':
      if (typeof args?.scale === 'number') {
        emitWebEvent('kuro-scale-preview', args.scale);
      }
      return undefined as unknown as T;

    case 'preview_opacity':
      if (typeof args?.opacity === 'number') {
        emitWebEvent('kuro-opacity-preview', args.opacity);
      }
      return undefined as unknown as T;

    case 'preview_sound_volume':
      emitWebEvent('kuro-volume-preview', {
        volume: args?.volume,
        muted: args?.muted,
      });
      return undefined as unknown as T;

    case 'open_moyu_report_from_menu':
      emitWebEvent('kuro-moyu-open-report', {
        period: typeof args?.period === 'string' ? args.period : 'day',
      });
      return undefined as unknown as T;

    case 'trigger_wellness_break_from_menu':
      emitWebEvent('kuro-moyu-wellness-action', {
        action: typeof args?.action === 'string' ? args.action : 'start_break',
      });
      return undefined as unknown as T;

    case 'get_moyu_state':
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      return currentMoyuSnapshot() as unknown as T;

    case 'update_moyu_settings': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      const patch = (args?.patch ?? args) as Partial<MoyuSettings> | undefined;
      const next = normalizeMoyuSettings(patch, moyuSettings);
      saveMoyuSettings(next);
      const day = ensureTodayMoyuRecord();
      day.rate = {
        annualSalaryCents: next.annualSalaryCents,
        monthlyPaidDaysHundredths: next.monthlyPaidDaysHundredths,
        dailyStandardSeconds: next.dailyStandardSeconds,
      };
      saveMoyuDays();
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'toggle_moyu_mode': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      moyuBossConcealed = false;
      moyuMode = moyuMode === 'working' ? 'fishing_manual' : 'working';
      saveMoyuMode();
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'set_moyu_mode': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      const fishing = Boolean(args?.fishing);
      if (fishing) {
        moyuBossConcealed = false;
        moyuMode = 'fishing_manual';
      } else {
        moyuMode = 'working';
      }
      saveMoyuMode();
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'trigger_moyu_boss_key': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      moyuBossConcealed = !moyuBossConcealed;
      if (moyuBossConcealed) {
        moyuMode = 'working';
        saveMoyuMode();
      }
      emitWebEvent('kuro-moyu-boss', { concealed: moyuBossConcealed });
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'set_moyu_boss_concealed': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      moyuBossConcealed = Boolean(args?.concealed);
      if (moyuBossConcealed) {
        moyuMode = 'working';
        saveMoyuMode();
      }
      emitWebEvent('kuro-moyu-boss', { concealed: moyuBossConcealed });
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'reset_moyu_today': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      const today = formatLocalDateISO();
      moyuDays[today] = createMoyuDayRecord(today, moyuSettings);
      saveMoyuDays();
      const snap = currentMoyuSnapshot();
      emitWebEvent('kuro-moyu-state', snap);
      return snap as unknown as T;
    }

    case 'list_moyu_history_dates': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      ensureTodayMoyuRecord();
      const dates = Object.keys(moyuDays).sort((a, b) => b.localeCompare(a));
      return dates as unknown as T;
    }

    case 'get_moyu_daily_report': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      const todayRec = ensureTodayMoyuRecord();
      const reqDate = typeof args?.date === 'string' && args.date.trim() ? args.date.trim() : todayRec.date;
      const targetRec = moyuDays[reqDate] ?? todayRec;
      return buildMoyuDailyReport(targetRec, 0) as unknown as T;
    }

    case 'get_moyu_history_reports': {
      moyuSettings = loadMoyuSettings();
      moyuDays = loadMoyuDays();
      ensureTodayMoyuRecord();
      const requested = Array.isArray(args?.dates)
        ? (args.dates.filter((d): d is string => typeof d === 'string' && d.trim().length > 0))
        : null;
      const targetDates = requested ?? Object.keys(moyuDays).sort((a, b) => b.localeCompare(a));
      const reports = targetDates
        .map((d) => moyuDays[d])
        .filter((rec): rec is MoyuDayRecord => Boolean(rec))
        .map((rec) => buildMoyuDailyReport(rec, 0));
      return reports as unknown as T;
    }

    case 'save_moyu_report_png': {
      const date = typeof args?.date === 'string' ? args.date : formatLocalDateISO();
      const pngBase64 = typeof args?.pngBase64 === 'string' ? args.pngBase64 : '';
      return triggerPngDownload(date, pngBase64) as unknown as T;
    }

    case 'set_moyu_todo_open':
      return undefined as unknown as T;

    case 'activity_get_day': {
      const days = loadWebActivityDays();
      const reqDate =
        typeof args?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date.trim())
          ? args.date.trim()
          : formatLocalDateISO();
      return buildWebActivitySnapshot(days, reqDate) as unknown as T;
    }

    case 'activity_clock_out': {
      const now = new Date();
      const today = formatLocalDateISO(now);
      const days = loadWebActivityDays();
      const rec = days[today] ?? emptyWebActivityRecord();
      rec.clockOutAt = formatLocalHhmm(now);
      days[today] = rec;
      saveWebActivityDays(days);
      return buildWebActivitySnapshot(days, today) as unknown as T;
    }

    case 'activity_clear_clock_out': {
      const today = formatLocalDateISO();
      const days = loadWebActivityDays();
      if (days[today]) {
        days[today].clockOutAt = null;
        saveWebActivityDays(days);
      }
      return buildWebActivitySnapshot(days, today) as unknown as T;
    }

    case 'get_mcp_config':
      return JSON.stringify(
        {
          mcpServers: {
            moyubox: {
              url: `http://127.0.0.1:${webSettings.mcpPort || 27420}/mcp`,
            },
          },
        },
        null,
        2,
      ) as unknown as T;

    case 'get_agent_hooks_config': {
      const port = webSettings.mcpPort || 27420;
      return JSON.stringify(
        {
          http_streamable_mcp_url: `http://127.0.0.1:${port}/mcp`,
          http_hook_url: `http://127.0.0.1:${port}/hook`,
          workbuddy_hooks: {
            target_file: '~/.workbuddy/settings.json',
            codebuddy_target_file: '~/.codebuddy/settings.json',
          },
          claude_code_hooks: {
            target_file: '~/.claude/settings.json',
          },
        },
        null,
        2,
      ) as unknown as T;
    }

    case 'get_obs_url':
      return `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/obs.html` as unknown as T;

    case 'set_agent_bubble_headroom':
      return { top: 0, left: 0, right: 0 } as unknown as T;

    case 'set_fishing_active':
      webFishingActive = Boolean(args?.active);
      return undefined as unknown as T;

    case 'sync_fishing_state':
      if (args?.snapshot !== undefined) {
        webFishingSnapshot = args.snapshot;
        emitWebEvent('kuro-fishing-state', args.snapshot);
      }
      return undefined as unknown as T;

    case 'get_fishing_state':
      return webFishingSnapshot as unknown as T;

    case 'fishing_command_from_menu':
      if (args?.cmd !== undefined) {
        const cmd = args.cmd as { action?: string } | null;
        if (cmd?.action === 'start') webFishingActive = true;
        else if (cmd?.action === 'stop') webFishingActive = false;
        emitWebEvent('kuro-fishing-cmd', args.cmd);
      }
      return undefined as unknown as T;

    default:
      return undefined as unknown as T;
  }
}

export function invoke<T>(
  cmd: string,
  args?: Record<string, unknown> | Uint8Array | ArrayBuffer | number[],
  options?: unknown,
): Promise<T> {
  if (isTauriRuntime) {
    return tauriInvoke<T>(
      cmd,
      args as Parameters<typeof tauriInvoke>[1],
      options as Parameters<typeof tauriInvoke>[2],
    );
  }
  const objArgs =
    args && typeof args === 'object' && !(args instanceof Uint8Array) && !(args instanceof ArrayBuffer) && !Array.isArray(args)
      ? (args as Record<string, unknown>)
      : undefined;
  return webInvoke<T>(cmd, objArgs);
}

export async function listen<T>(
  eventName: string,
  handler: (event: Event<T>) => void,
): Promise<UnlistenFn> {
  if (isTauriRuntime) {
    return tauriListen<T>(eventName, handler);
  }
  ensureWebBridgeInitialized();
  let set = localListeners.get(eventName);
  if (!set) {
    set = new Set();
    localListeners.set(eventName, set);
  }
  const wrapped = handler as EventHandler;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
  };
}

export function getCurrentWindow(): {
  startDragging: () => Promise<void>;
  close?: () => Promise<void>;
} {
  if (isTauriRuntime) {
    return tauriGetCurrentWindow();
  }
  return {
    startDragging: async () => {},
    close: async () => {},
  };
}
