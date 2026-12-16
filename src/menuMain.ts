import { normalizePetMonologueMode, type PetMonologueMode } from './petMonologue';
import { syncDeskOptions } from './deskOptions';
import { normalizeObsEyeAnchor, type ObsEyeAnchor } from './obsEyeAnchor';
import { invoke, listen } from './tauriBridge';
import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './tailKeyTypes';
import { DEFAULT_BUILTIN_CATS, isNonCatBreedId, type CatSkinConfig } from './catSkins';
import { withPlazaCats } from './plazaCats';
import {
  isNameTagMaterial,
  resolveCatNameTagEntry,
  sanitizeTagName,
  type CatNameTagEntry,
  type CatNameTagMap,
  type NameTagMaterial,
} from './catNameTag';
import type { TreatFlavor } from './treatTypes';
import {
  DEFAULT_FISHING_SNAPSHOT,
  KEYS_PER_FISHING_CAST,
  cloneFishingSnapshot,
  isFishingUnlimitedCasts,
  normalizeFishingRuleMode,
  normalizeFishingSceneId,
  type FishingMenuCommand,
  type FishingRuleMode,
  type FishingSnapshot,
} from './fishingTypes';
import {
  KNITTING_STORAGE_KEY,
  loadKnittingPersisted,
  mergeKnittingPersisted,
  saveKnittingPersisted,
  type KnittingPersistedState,
} from './knittingState';
import { isKeyboardLayoutId, normalizeKeyboardLayout, type KeyboardLayoutId } from './keyboardLayout';
import {
  applyDomTranslations,
  getActiveLocale,
  isMacPlatform,
  isWindowsPlatform,
  localizeBreedName,
  normalizeLanguageSetting,
  onLocaleLoaded,
  setActiveLocale,
  setActiveLocaleAsync,
  t,
} from './i18n';
import {
  DEFAULT_MOYU_SETTINGS,
  computeRatePreview,
  formatYuanFromCents,
  hhmmToMinutes,
  minutesToHHMM,
  type MoyuSalaryBasis,
  type MoyuSettings,
  type MoyuSnapshot,
} from './moyuTypes';
import {
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
  normalizeSleepMaskStyle,
  normalizeTodoStandStyle,
} from './moyuVisualTypes';
import {
  computeOffWorkCountdown,
  computePaydayCountdown,
  normalizePiggyScreenMode,
} from './moyuCountdown';
import {
  computePriceAnchorEquivalence,
  normalizePriceAnchorId,
} from './moyuSummary';
import {
  DEFAULT_HOVER_FADE_OPACITY,
  normalizeHoverFadeOpacity,
} from './hoverFade';
import {
  resolveWhatsNewData,
  shouldShowWhatsNew,
  type PendingWhatsNewPayload,
  type WhatsNewCategory,
  type WhatsNewQuickAction,
} from './whatsNew';

interface AppSettings {
  x: number | null;
  y: number | null;
  displayId?: string | null;
  windowsDisplayId?: string | null;
  scale: number;
  opacity?: number;
  alwaysOnTop: boolean;
  yieldOnFullscreen?: boolean;
  clickThroughLocked: boolean;
  hoverFadeEnabled?: boolean;
  hoverFadeOpacity?: number;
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
  obsEnabled: boolean;
  obsPort: number;
  obsHidePet: boolean;
  obsEyeAnchor?: ObsEyeAnchor;
  liveCaptureEnabled?: boolean;
  liveChromaColor?: 'blue' | 'green' | 'magenta';
  liveHidePet?: boolean;
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  catNameTags?: CatNameTagMap;
  headphoneMode?: 'auto' | 'on' | 'off';
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  gamepadMode?: 'auto' | 'off' | 'on';
  eyeGazeMode?: 'screen' | 'window';
  monologueMode?: PetMonologueMode;
  fpsCap?: number;
  language?: string;
  treatFlavor?: TreatFlavor;
  treatFedCount?: number;
  onboardingSeen?: boolean;
  lastSeenVersion?: string;
  autoCheckUpdate?: boolean;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
  pubDate?: string | null;
  source?: string;
  manifestVerified?: boolean;
}

interface UpdateProgressEvent {
  stage: 'checking' | 'available' | 'up_to_date' | 'downloading' | 'verifying' | 'installing' | 'error';
  message: string;
  info?: UpdateInfo | null;
}

interface AdminStatus {
  supported: boolean;
  elevated: boolean;
  macInputDiag?: boolean;
  linuxWaylandInputHint?: boolean;
}

interface PetRuntimeStatus {
  visible: boolean;
  pausedGuard: boolean;
}

interface DisplayOption {
  id: string;
  name: string;
  index: number;
  primary: boolean;
}

interface DisplaySelectorState {
  supported: boolean;
  selectedId: string | null;
  displays: DisplayOption[];
}

type MenuTabId = 'appearance' | 'moyu' | 'interact' | 'system';
type InteractSectionId = 'keyboard' | 'peripherals' | 'fishing' | 'emotions' | 'companion';

const BREED_COLLAPSED_STORAGE_KEY = 'moyubox_breed_collapsed';
const INTERACT_COLLAPSED_STORAGE_KEY = 'moyubox_interact_collapsed_v2';

const DEFAULT_INTERACT_COLLAPSED: Record<InteractSectionId, boolean> = {
  keyboard: true,
  peripherals: true,
  fishing: true,
  emotions: true,
  companion: false,
};

function loadBreedCollapsed(): boolean {
  try {
    return window.localStorage.getItem(BREED_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveBreedCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(BREED_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function loadInteractCollapsed(): Record<InteractSectionId, boolean> {
  const out: Record<InteractSectionId, boolean> = { ...DEFAULT_INTERACT_COLLAPSED };
  try {
    const raw = window.localStorage.getItem(INTERACT_COLLAPSED_STORAGE_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<Record<InteractSectionId, unknown>>;
    (Object.keys(out) as InteractSectionId[]).forEach((k) => {
      if (typeof parsed[k] === 'boolean') {
        out[k] = parsed[k] as boolean;
      }
    });
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveInteractCollapsed(state: Record<InteractSectionId, boolean>): void {
  try {
    window.localStorage.setItem(INTERACT_COLLAPSED_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  opacity: 1,
  alwaysOnTop: true,
  yieldOnFullscreen: false,
  clickThroughLocked: false,
  hoverFadeEnabled: false,
  hoverFadeOpacity: DEFAULT_HOVER_FADE_OPACITY,
  showKeyBubbles: true,
  soundEnabled: true,
  idlePurrEnabled: false,
  typingSoundEnabled: false,
  soundVolume: 1,
  soundMuted: false,
  expressionHotkeys: true,
  pauseHotkey: 'Alt+Shift+P',
  autostart: true,
  autostartAdmin: false,
  catBreed: 'black',
  laoWuHandover: true,
  mcpEnabled: true,
  mcpPort: 27420,
  keyboardLayout: isMacPlatform() ? 'macbook' : '65',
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
  monologueMode: 'normal',
  fpsCap: 0,
  language: 'auto',
  treatFlavor: 'tuna',
  treatFedCount: 0,
  onboardingSeen: false,
  lastSeenVersion: '',
};

let baseCatList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];
let catList: CatSkinConfig[] = withPlazaCats(baseCatList);
let resolvedBackendLocale: string | null = null;
let sliderDragging = false;
let opacitySliderDragging = false;
let volumeSliderDragging = false;
let currentAppVersion = '1.2.10';
let cachedUpdateInfo: UpdateInfo | null = null;
let updateBusy = false;
let activeTab: MenuTabId = 'appearance';
let breedCollapsed = loadBreedCollapsed();
let interactCollapsed: Record<InteractSectionId, boolean> = loadInteractCollapsed();
let shouldScrollActiveBreed = true;
let settingsPatchSeq = 0;
let padUnavailable = false;
let adminStatus: AdminStatus = { supported: false, elevated: false, macInputDiag: false };
let petRuntimeStatus: PetRuntimeStatus = { visible: true, pausedGuard: false };
let displaySelectorState: DisplaySelectorState = {
  supported: false,
  selectedId: null,
  displays: [],
};
let pauseHotkeyStatus: 'active' | 'conflict' | 'disabled' = 'active';
let recordingPauseHotkey = false;
let recordingMoyuHotkey: 'toggle' | 'boss' | null = null;
let moyuSnap: MoyuSnapshot | null = null;
let moyuScheduleDirty = false;
let moyuResetArmed = false;
let moyuResetTimer: number | null = null;
let moyuSaveFeedbackTimer: number | null = null;
let nameTagComposing = false;
let nameTagDebounceTimer: number | null = null;
let lastSyncedTagBreed = '';
let inTauri = true;
let onboardingOpen = false;
let onboardingStep = 0;
let onboardingDismissedThisSession = false;
let guideTriedStep1 = false;
let guideTriedStep1Timer: number | null = null;
let previewGuideMode: 'auto' | 'show' | 'hide' = 'auto';
let previewGuideStep = 0;
let whatsNewOpen = false;
let whatsNewTab: 'current' | 'history' = 'current';
let whatsNewDismissedThisSession = false;
let previewWhatsNewMode: 'auto' | 'show' | 'hide' = 'auto';
let pendingWhatsNewNotes: PendingWhatsNewPayload | null = null;
let activeWhatsNewQuickAction: WhatsNewQuickAction | null = null;

const menuEl = document.getElementById('context-menu') as HTMLDivElement;
const tabBodyEl = document.getElementById('menu-tab-body') as HTMLDivElement | null;
const breedCardEl = document.getElementById('breed-card') as HTMLElement | null;
const btnBreedCollapseEl = document.getElementById('btn-breed-collapse') as HTMLButtonElement | null;
const breedActivePreviewEl = document.getElementById('breed-active-preview') as HTMLSpanElement | null;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const breedCountEl = document.getElementById('breed-count') as HTMLSpanElement | null;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const opacitySliderEl = document.getElementById('opacity-slider') as HTMLInputElement | null;
const opacityValueEl = document.getElementById('opacity-value') as HTMLButtonElement | null;
const volumeSliderEl = document.getElementById('volume-slider') as HTMLInputElement | null;
const volumeValueEl = document.getElementById('volume-value') as HTMLButtonElement | null;
const btnVolumeMuteEl = document.getElementById('btn-volume-mute') as HTMLButtonElement | null;
const btnHeaderMuteEl = document.getElementById('btn-header-mute') as HTMLButtonElement | null;
const tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement;
const tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement;
const kbSummaryPillEl = document.getElementById('kb-summary-pill') as HTMLSpanElement | null;
const peripheralsSummaryPillEl = document.getElementById('peripherals-summary-pill') as HTMLSpanElement | null;
const emotionsSummaryPillEl = document.getElementById('emotions-summary-pill') as HTMLSpanElement | null;
const treatFedBadgeEl = document.getElementById('treat-fed-badge') as HTMLSpanElement | null;
const btnOpenTailPickerEl = document.getElementById('btn-open-tail-picker') as HTMLButtonElement | null;
const langSelectEl = document.getElementById('lang-select') as HTMLSelectElement | null;
const petStatusBannerEl = document.getElementById('pet-status-banner') as HTMLDivElement | null;
const petStatusTextEl = document.getElementById('pet-status-text') as HTMLSpanElement | null;
const btnPetStatusRestoreEl = document.getElementById('btn-pet-status-restore') as HTMLButtonElement | null;
const displaySelectRowEl = document.getElementById('display-select-row') as HTMLDivElement | null;
const displaySelectEl = document.getElementById('display-select') as HTMLSelectElement | null;
const btnHeaderAdminEl = document.getElementById('btn-header-admin') as HTMLButtonElement | null;
const btnRestartAdminEl = document.getElementById('btn-restart-admin') as HTMLButtonElement | null;
const adminRestartLabelEl = document.getElementById('admin-restart-label') as HTMLSpanElement | null;
const swAutostartEl = document.getElementById('sw-autostart') as HTMLButtonElement | null;
const autostartAdminWrapEl = document.getElementById('autostart-admin-wrap') as HTMLDivElement | null;
const swAutostartAdminEl = document.getElementById('sw-autostart-admin') as HTMLButtonElement | null;
const btnMacInputDiagEl = document.getElementById('btn-mac-input-diag') as HTMLButtonElement | null;
const macInputDiagLabelEl = document.getElementById('mac-input-diag-label') as HTMLSpanElement | null;
const btnHeaderLockEl = document.getElementById('btn-header-lock') as HTMLButtonElement | null;
const mcpCardBodyEl = document.getElementById('mcp-card-body') as HTMLDivElement | null;
const obsCardBodyEl = document.getElementById('obs-card-body') as HTMLDivElement | null;
const obsPortPillEl = document.getElementById('obs-port-pill') as HTMLSpanElement | null;
const liveCardBodyEl = document.getElementById('live-card-body') as HTMLDivElement | null;
const btnCheckUpdateEl = document.getElementById('btn-check-update') as HTMLButtonElement | null;
const lockKbdEl = document.getElementById('lock-kbd') as HTMLElement | null;
const emotionHotkeysKbdEl = document.getElementById('emotion-hotkeys-kbd') as HTMLElement | null;
const btnPauseHotkeyEl = document.getElementById('btn-pause-hotkey') as HTMLButtonElement | null;
const btnPauseHotkeyClearEl = document.getElementById('btn-pause-hotkey-clear') as HTMLButtonElement | null;
const pauseHotkeyHintEl = document.getElementById('pause-hotkey-hint') as HTMLDivElement | null;
const offlineVersionPillEl = document.getElementById('offline-version-pill') as HTMLDivElement | null;
const onboardingOverlayEl = document.getElementById('onboarding-overlay') as HTMLDivElement | null;
const guideDotsEl = document.getElementById('guide-dots') as HTMLDivElement | null;
const btnGuideSkipEl = document.getElementById('btn-guide-skip') as HTMLButtonElement | null;
const guideTagEl = document.getElementById('guide-tag') as HTMLDivElement | null;
const guideTitleEl = document.getElementById('guide-title') as HTMLHeadingElement | null;
const guideSubEl = document.getElementById('guide-sub') as HTMLParagraphElement | null;
const guideFeaturesEl = document.getElementById('guide-features') as HTMLDivElement | null;
const btnGuideTryEl = document.getElementById('btn-guide-try') as HTMLButtonElement | null;
const btnGuideMoyuEl = document.getElementById('btn-guide-moyu') as HTMLButtonElement | null;
const btnGuidePrevEl = document.getElementById('btn-guide-prev') as HTMLButtonElement | null;
const btnGuideNextEl = document.getElementById('btn-guide-next') as HTMLButtonElement | null;
const whatsNewOverlayEl = document.getElementById('whats-new-overlay') as HTMLDivElement | null;
const whatsNewEyebrowEl = document.getElementById('whats-new-eyebrow') as HTMLSpanElement | null;
const btnWhatsNewCloseEl = document.getElementById('btn-whats-new-close') as HTMLButtonElement | null;
const whatsNewMetaEl = document.getElementById('whats-new-meta') as HTMLDivElement | null;
const whatsNewTitleEl = document.getElementById('whats-new-title') as HTMLHeadingElement | null;
const whatsNewSummaryEl = document.getElementById('whats-new-summary') as HTMLParagraphElement | null;
const btnWhatsNewTabCurrentEl = document.getElementById('btn-whats-new-tab-current') as HTMLButtonElement | null;
const btnWhatsNewTabHistoryEl = document.getElementById('btn-whats-new-tab-history') as HTMLButtonElement | null;
const whatsNewScrollEl = document.getElementById('whats-new-scroll') as HTMLDivElement | null;
const whatsNewListEl = document.getElementById('whats-new-list') as HTMLDivElement | null;
const whatsNewHistoryEl = document.getElementById('whats-new-history') as HTMLDivElement | null;
const btnWhatsNewActionEl = document.getElementById('btn-whats-new-action') as HTMLButtonElement | null;
const btnWhatsNewConfirmEl = document.getElementById('btn-whats-new-confirm') as HTMLButtonElement | null;

const moyuStatusPillEl = document.getElementById('moyu-menu-status-pill') as HTMLSpanElement | null;
const moyuEarnedEl = document.getElementById('moyu-menu-earned') as HTMLSpanElement | null;
const moyuFishEarnedEl = document.getElementById('moyu-menu-fish-earned') as HTMLSpanElement | null;
const moyuFishRatioEl = document.getElementById('moyu-menu-fish-ratio') as HTMLSpanElement | null;
const moyuBarWorkEl = document.getElementById('moyu-menu-bar-work') as HTMLSpanElement | null;
const moyuBarFishEl = document.getElementById('moyu-menu-bar-fish') as HTMLSpanElement | null;
const btnMoyuMenuToggleEl = document.getElementById('btn-moyu-menu-toggle') as HTMLButtonElement | null;
const btnMoyuMenuBossEl = document.getElementById('btn-moyu-menu-boss') as HTMLButtonElement | null;
const btnMoyuMenuReportEl = document.getElementById('btn-moyu-menu-report') as HTMLButtonElement | null;
const btnMoyuMenuWeekReportEl = document.getElementById('btn-moyu-menu-week-report') as HTMLButtonElement | null;
const btnMoyuMenuMonthReportEl = document.getElementById('btn-moyu-menu-month-report') as HTMLButtonElement | null;
const btnMoyuMenuWellnessBreakEl = document.getElementById('btn-moyu-menu-wellness-break') as HTMLButtonElement | null;
const moyuMenuOffworkEl = document.getElementById('moyu-menu-offwork') as HTMLSpanElement | null;
const moyuMenuPaydayEl = document.getElementById('moyu-menu-payday') as HTMLSpanElement | null;
const moyuMenuAnchorEl = document.getElementById('moyu-menu-anchor') as HTMLDivElement | null;
const moyuAnnualSalaryEl = document.getElementById('moyu-annual-salary') as HTMLInputElement | null;
const moyuMonthlyDaysEl = document.getElementById('moyu-monthly-days') as HTMLInputElement | null;
const moyuDailyHoursEl = document.getElementById('moyu-daily-hours') as HTMLInputElement | null;
const moyuWorkStartEl = document.getElementById('moyu-work-start') as HTMLInputElement | null;
const moyuWorkEndEl = document.getElementById('moyu-work-end') as HTMLInputElement | null;
const swMoyuLunchEl = document.getElementById('sw-moyu-lunch') as HTMLButtonElement | null;
const moyuLunchRowEl = document.getElementById('moyu-lunch-window-row') as HTMLDivElement | null;
const moyuLunchStartEl = document.getElementById('moyu-lunch-start') as HTMLInputElement | null;
const moyuLunchEndEl = document.getElementById('moyu-lunch-end') as HTMLInputElement | null;
const moyuPaydayDayEl = document.getElementById('moyu-payday-day') as HTMLInputElement | null;
const swMoyuOffworkCelebrateEl = document.getElementById('sw-moyu-offwork-celebrate') as HTMLButtonElement | null;
const moyuRatePreviewEl = document.getElementById('moyu-rate-preview') as HTMLDivElement | null;
const moyuMismatchHintEl = document.getElementById('moyu-mismatch-hint') as HTMLDivElement | null;
const moyuPendingHintEl = document.getElementById('moyu-pending-hint') as HTMLDivElement | null;
const chkMoyuApplyTodayEl = document.getElementById('chk-moyu-apply-today') as HTMLInputElement | null;
const btnMoyuSaveScheduleEl = document.getElementById('btn-moyu-save-schedule') as HTMLButtonElement | null;
const swMoyuHudEl = document.getElementById('sw-moyu-hud') as HTMLButtonElement | null;
const moyuPiggyStyleRowEl = document.getElementById('moyu-piggy-style-row') as HTMLDivElement | null;
const moyuPiggyScreenRowEl = document.getElementById('moyu-piggy-screen-row') as HTMLDivElement | null;
const swMoyuMaskEl = document.getElementById('sw-moyu-mask') as HTMLButtonElement | null;
const moyuMaskStyleRowEl = document.getElementById('moyu-mask-style-row') as HTMLDivElement | null;
const swMoyuCoffeeEl = document.getElementById('sw-moyu-coffee') as HTMLButtonElement | null;
const moyuCoffeeStyleRowEl = document.getElementById('moyu-coffee-style-row') as HTMLDivElement | null;
const swMoyuTodoEl = document.getElementById('sw-moyu-todo') as HTMLButtonElement | null;
const moyuTodoStyleRowEl = document.getElementById('moyu-todo-style-row') as HTMLDivElement | null;
const swMoyuCollarEl = document.getElementById('sw-moyu-collar') as HTMLButtonElement | null;
const swMoyuTrayFishEl = document.getElementById('sw-moyu-tray-fish') as HTMLButtonElement | null;
const swMoyuSfxEl = document.getElementById('sw-moyu-sfx') as HTMLButtonElement | null;
const swMoyuSfxMilestoneEl = document.getElementById('sw-moyu-sfx-milestone') as HTMLButtonElement | null;
const swMoyuAutoIdleEl = document.getElementById('sw-moyu-auto-idle') as HTMLButtonElement | null;
const moyuAutoIdleMinsEl = document.getElementById('moyu-auto-idle-mins') as HTMLInputElement | null;
const moyuMilestoneYuanEl = document.getElementById('moyu-milestone-yuan') as HTMLInputElement | null;
const btnMoyuToggleHotkeyEl = document.getElementById('btn-moyu-toggle-hotkey') as HTMLButtonElement | null;
const btnMoyuToggleHotkeyClearEl = document.getElementById('btn-moyu-toggle-hotkey-clear') as HTMLButtonElement | null;
const moyuToggleHotkeyHintEl = document.getElementById('moyu-toggle-hotkey-hint') as HTMLDivElement | null;
const btnMoyuBossHotkeyEl = document.getElementById('btn-moyu-boss-hotkey') as HTMLButtonElement | null;
const btnMoyuBossHotkeyClearEl = document.getElementById('btn-moyu-boss-hotkey-clear') as HTMLButtonElement | null;
const moyuBossHotkeyHintEl = document.getElementById('moyu-boss-hotkey-hint') as HTMLDivElement | null;
const btnMoyuResetTodayEl = document.getElementById('btn-moyu-reset-today') as HTMLButtonElement | null;
const moyuCustomAnchorRowEl = document.getElementById('moyu-custom-anchor-row') as HTMLDivElement | null;
const moyuCustomAnchorNameEl = document.getElementById('moyu-custom-anchor-name') as HTMLInputElement | null;
const moyuCustomAnchorPriceEl = document.getElementById('moyu-custom-anchor-price') as HTMLInputElement | null;
const swMoyuWellnessEl = document.getElementById('sw-moyu-wellness') as HTMLButtonElement | null;
const moyuWellnessConfigRowEl = document.getElementById('moyu-wellness-config-row') as HTMLDivElement | null;
const moyuWellnessIntervalEl = document.getElementById('moyu-wellness-interval') as HTMLInputElement | null;
const moyuWellnessBreakEl = document.getElementById('moyu-wellness-break') as HTMLInputElement | null;
const hoverFadeKbdEl = document.getElementById('hover-fade-kbd') as HTMLElement | null;
const hoverFadeOpacityRowEl = document.getElementById('hover-fade-opacity-row') as HTMLDivElement | null;

let moyuDraftBasis: MoyuSalaryBasis = 'pre_tax';
let moyuDraftLunchEnabled = true;
const nameTagSwitch = document.querySelector<HTMLInputElement>('#nametag-enabled');
const nameTagRowEl = document.getElementById('nametag-row') as HTMLDivElement | null;
const nameTagInputEl = document.getElementById('nametag-input') as HTMLInputElement | null;
const nameTagClearBtnEl = document.getElementById('nametag-clear-btn') as HTMLButtonElement | null;
const nameTagMatRowEl = document.getElementById('nametag-mat-row') as HTMLDivElement | null;

const STANDALONE_HOTKEY_CODES = new Set([
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'Pause', 'ScrollLock',
]);

function normalizeKeyboardEventToPauseHotkey(e: KeyboardEvent): string | null {
  const code = e.code || '';
  if (
    !code ||
    code.startsWith('Control') ||
    code.startsWith('Alt') ||
    code.startsWith('Shift') ||
    code.startsWith('Meta') ||
    code === 'OSLeft' ||
    code === 'OSRight'
  ) {
    return null;
  }

  let keyPart: string | null = null;
  if (/^Key[A-Z]$/.test(code)) {
    keyPart = code.slice(3);
  } else if (/^Digit[0-9]$/.test(code)) {
    keyPart = code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(code)) {
    keyPart = code;
  } else if (
    code === 'Pause' ||
    code === 'ScrollLock' ||
    code === 'Insert' ||
    code === 'Delete' ||
    code === 'Home' ||
    code === 'End' ||
    code === 'PageUp' ||
    code === 'PageDown' ||
    code === 'Space' ||
    code === 'Backquote' ||
    code === 'Minus' ||
    code === 'Equal' ||
    code === 'BracketLeft' ||
    code === 'BracketRight' ||
    code === 'Semicolon' ||
    code === 'Quote' ||
    code === 'Comma' ||
    code === 'Period' ||
    code === 'Slash' ||
    code === 'Backslash'
  ) {
    keyPart = code;
  }
  if (!keyPart) return null;

  const hasCtrl = e.ctrlKey || e.metaKey;
  const hasAlt = e.altKey;
  const hasShift = e.shiftKey;
  if (!STANDALONE_HOTKEY_CODES.has(keyPart) && !hasCtrl && !hasAlt && !hasShift) {
    return null;
  }

  const parts: string[] = [];
  if (hasCtrl) parts.push('Ctrl');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  parts.push(keyPart);
  return parts.join('+');
}

function renderPauseHotkeyUI(): void {
  const spec = (settings.pauseHotkey ?? '').trim();
  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.classList.toggle('is-recording', recordingPauseHotkey);
    btnPauseHotkeyEl.classList.toggle('is-unset', !recordingPauseHotkey && !spec);
    btnPauseHotkeyEl.classList.toggle(
      'is-conflict',
      !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict',
    );
    if (recordingPauseHotkey) {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_recording');
    } else if (spec) {
      btnPauseHotkeyEl.textContent = isMacPlatform()
        ? spec.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
        : spec;
    } else {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_unset');
    }
  }
  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.classList.toggle('hidden', !spec && !recordingPauseHotkey);
    btnPauseHotkeyClearEl.setAttribute('aria-label', t('menu.pause_hotkey_clear'));
  }
  if (pauseHotkeyHintEl) {
    const showConflict = !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict';
    pauseHotkeyHintEl.classList.toggle('hidden', !showConflict);
    pauseHotkeyHintEl.textContent = showConflict ? t('menu.pause_hotkey_conflict') : '';
  }
}

function formatBreedPillLabel(cat: CatSkinConfig): string {
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  if (cat.emoji) {
    return displayName.startsWith(cat.emoji) ? displayName : `${cat.emoji} ${displayName}`;
  }
  return `🐱 ${displayName}`;
}

function formatHeaderCatTooltip(cat: CatSkinConfig): string {
  const emoji = cat.emoji || '🐱';
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const bareName =
    cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
  return `${emoji} MoyuBox · ${bareName}`;
}

function formatHeaderCatName(cat: CatSkinConfig): string {
  const emoji = cat.emoji || '🐱';
  return `${emoji} MoyuBox`;
}

function switchTab(nextTab: MenuTabId): void {
  activeTab = nextTab;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== activeTab);
  });
  if (tabBodyEl) {
    tabBodyEl.scrollTop = 0;
  }
}

const MENU_TAB_IDS: readonly MenuTabId[] = ['appearance', 'moyu', 'interact', 'system'];

/**
 * Lands the panel on the tab requested by the tray "设置年薪" item or the pet HUD prompt.
 *
 * The request is parked in the backend (`menu_pending_tab`) rather than pushed as an event, so it
 * survives the case where the panel window has to be created from scratch. Consumed here on boot
 * (fresh window) and on every `kuro-menu-opened` (already-open window); the backend `take` makes it
 * one-shot, so a normal panel open is unaffected.
 */
async function applyPendingMenuTab(): Promise<MenuTabId | null> {
  let pending: string | null = null;
  try {
    pending = (await invoke<string | null>('take_menu_pending_tab')) ?? null;
  } catch {
    return null;
  }
  if (!pending) return null;
  const tab = MENU_TAB_IDS.find((id) => id === pending);
  if (!tab) return null;
  switchTab(tab);
  if (tab === 'moyu') {
    window.setTimeout(() => {
      moyuAnnualSalaryEl?.scrollIntoView({ block: 'center' });
      moyuAnnualSalaryEl?.focus();
      moyuAnnualSalaryEl?.select();
    }, 60);
  }
  return tab;
}

function formatUpdateTooltip(info: UpdateInfo | null): string {
  if (!info || !info.hasUpdate) {
    return t('menu.check_update', { ver: currentAppVersion });
  }
  const parts: string[] = [t('toast.available', { ver: info.latestVersion })];
  if (info.pubDate) {
    parts.push(info.pubDate.slice(0, 10));
  }
  if (typeof info.assetSize === 'number' && info.assetSize > 0) {
    parts.push(`${(info.assetSize / (1024 * 1024)).toFixed(1)} MB`);
  }
  if (info.notesSummary) {
    parts.push(info.notesSummary);
  }
  return parts.join(' · ');
}

function renderFooterUpdateState(customLabel?: string, ready = false): void {
  if (btnCheckUpdateEl) {
    const isReady = ready || Boolean(cachedUpdateInfo?.hasUpdate);
    btnCheckUpdateEl.classList.remove('hidden');
    btnCheckUpdateEl.classList.toggle('update-ready', isReady);
    btnCheckUpdateEl.disabled = updateBusy;
    if (customLabel) {
      btnCheckUpdateEl.textContent = customLabel;
    } else if (cachedUpdateInfo?.hasUpdate) {
      btnCheckUpdateEl.textContent = `⬆ ${t('menu.update_ready', { ver: cachedUpdateInfo.latestVersion })}`;
    } else {
      btnCheckUpdateEl.textContent = t('menu.check_update', { ver: currentAppVersion });
    }
    btnCheckUpdateEl.title = formatUpdateTooltip(cachedUpdateInfo);
  }
  if (offlineVersionPillEl) {
    offlineVersionPillEl.textContent = t('menu.offline_edition', { ver: currentAppVersion });
  }
}

function renderOnboardingUI(): void {
  if (!onboardingOverlayEl) return;
  onboardingOverlayEl.classList.toggle('hidden', !onboardingOpen);
  if (!onboardingOpen) return;

  const lockKey = isMacPlatform() ? 'Option' : 'Alt';
  const toggleKey = formatHotkeyLabel(moyuSnap?.settings.toggleHotkey || 'Alt+Shift+M') || 'Alt+Shift+M';
  const bossKey = formatHotkeyLabel(moyuSnap?.settings.bossHotkey || 'Alt+Shift+B') || 'Alt+Shift+B';
  const exprKey = formatHotkeyLabel('Alt+Shift+1~6');

  document.querySelectorAll<HTMLButtonElement>('#guide-dots [data-guidestep]').forEach((dot) => {
    const isActive = Number(dot.dataset.guidestep) === onboardingStep;
    dot.classList.toggle('active', isActive);
    dot.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  onboardingOverlayEl.querySelectorAll<SVGElement>('.guide-art[data-art]').forEach((art) => {
    art.classList.toggle('hidden', Number(art.dataset.art) !== onboardingStep);
  });

  const stepConfigs = [
    {
      tag: t('guide.step1_tag'),
      title: t('guide.step1_title'),
      sub: t('guide.step1_sub'),
      features: [
        ['🧲', t('guide.step1_f1_title'), t('guide.step1_f1_desc')],
        ['🐾', t('guide.step1_f2_title'), t('guide.step1_f2_desc')],
        ['🎛️', t('guide.step1_f3_title'), t('guide.step1_f3_desc', { lockKey })],
      ],
    },
    {
      tag: t('guide.step2_tag'),
      title: t('guide.step2_title'),
      sub: t('guide.step2_sub'),
      features: [
        ['😴', t('guide.step2_f1_title', { toggleKey }), t('guide.step2_f1_desc')],
        ['🕶', t('guide.step2_f2_title', { bossKey }), t('guide.step2_f2_desc')],
        ['🧾', t('guide.step2_f3_title'), t('guide.step2_f3_desc')],
      ],
    },
    {
      tag: t('guide.step3_tag'),
      title: t('guide.step3_title'),
      sub: t('guide.step3_sub'),
      features: [
        ['🧊', t('guide.step3_f1_title'), t('guide.step3_f1_desc')],
        ['🐟', t('guide.step3_f2_title'), t('guide.step3_f2_desc')],
        ['🍭', t('guide.step3_f3_title'), t('guide.step3_f3_desc')],
      ],
    },
    {
      tag: t('guide.step4_tag'),
      title: t('guide.step4_title'),
      sub: t('guide.step4_sub'),
      features: [
        ['🙈', t('guide.step4_f1_title'), t('guide.step4_f1_desc')],
        ['⚡', t('guide.step4_f2_title', { exprKey }), t('guide.step4_f2_desc')],
        ['🛡️', t('guide.step4_f3_title'), t('guide.step4_f3_desc')],
      ],
    },
  ];

  const cur = stepConfigs[Math.max(0, Math.min(3, onboardingStep))];
  if (guideTagEl) guideTagEl.textContent = cur.tag;
  if (guideTitleEl) guideTitleEl.textContent = cur.title;
  if (guideSubEl) guideSubEl.textContent = cur.sub;

  if (guideFeaturesEl) {
    guideFeaturesEl.replaceChildren();
    for (const [icon, titleText, descText] of cur.features) {
      const item = document.createElement('div');
      item.className = 'guide-feature-item';

      const iconEl = document.createElement('span');
      iconEl.className = 'guide-feature-icon';
      iconEl.setAttribute('aria-hidden', 'true');
      iconEl.textContent = icon;

      const copyEl = document.createElement('div');
      copyEl.className = 'guide-feature-copy';

      const fTitle = document.createElement('span');
      fTitle.className = 'guide-feature-title';
      fTitle.textContent = titleText;

      const fDesc = document.createElement('span');
      fDesc.className = 'guide-feature-desc';
      fDesc.textContent = descText;

      copyEl.appendChild(fTitle);
      copyEl.appendChild(fDesc);
      item.appendChild(iconEl);
      item.appendChild(copyEl);
      guideFeaturesEl.appendChild(item);
    }
  }

  if (btnGuideTryEl && btnGuideMoyuEl) {
    if (onboardingStep === 3) {
      btnGuideTryEl.classList.add('hidden');
      btnGuideMoyuEl.classList.remove('hidden');
      btnGuideMoyuEl.textContent = t('guide.cta_moyu');
    } else {
      btnGuideTryEl.classList.toggle('hidden', onboardingStep === 2);
      btnGuideMoyuEl.classList.add('hidden');
      if (onboardingStep === 0) {
        btnGuideTryEl.classList.toggle('is-confirmed', guideTriedStep1);
        btnGuideTryEl.textContent = guideTriedStep1 ? t('guide.step1_tried') : t('guide.step1_try');
      } else if (onboardingStep === 1) {
        const fishing = Boolean(moyuSnap?.isFishing);
        btnGuideTryEl.classList.toggle('is-confirmed', fishing);
        btnGuideTryEl.textContent = fishing ? t('guide.step2_try_off') : t('guide.step2_try');
      }
    }
  }

  if (btnGuidePrevEl) {
    btnGuidePrevEl.disabled = onboardingStep <= 0;
  }
  if (btnGuideNextEl) {
    btnGuideNextEl.textContent =
      onboardingStep < 3
        ? t('guide.next', { cur: onboardingStep + 1, total: 4 })
        : t('guide.finish');
  }
}

function openOnboardingGuide(step = 0): void {
  if (whatsNewOpen) {
    whatsNewOpen = false;
    renderWhatsNewUI();
  }
  onboardingStep = Math.max(0, Math.min(3, step));
  onboardingOpen = true;
  renderOnboardingUI();
}

function closeOnboardingGuide(markSeen = true, jumpToMoyu = false): void {
  onboardingOpen = false;
  if (markSeen) {
    onboardingDismissedThisSession = true;
    const patch: Partial<AppSettings> = {};
    if (!settings.onboardingSeen) {
      patch.onboardingSeen = true;
    }
    if (currentAppVersion && settings.lastSeenVersion !== currentAppVersion) {
      patch.lastSeenVersion = currentAppVersion;
    }
    if (Object.keys(patch).length > 0) {
      settings = { ...settings, ...patch };
      if (inTauri) {
        void applySettingsPatch(patch);
      }
    }
  }
  renderOnboardingUI();
  if (jumpToMoyu) {
    switchTab('moyu');
    window.setTimeout(() => {
      moyuAnnualSalaryEl?.focus();
    }, 60);
  }
}

function getWhatsNewCategoryLabel(category: WhatsNewCategory): string {
  if (category === 'new') return t('whats_new.cat_new');
  if (category === 'fix') return t('whats_new.cat_fix');
  return t('whats_new.cat_improve');
}

function renderWhatsNewUI(): void {
  if (!whatsNewOverlayEl) return;
  whatsNewOverlayEl.classList.toggle('hidden', !whatsNewOpen);
  if (!whatsNewOpen) return;

  const locale = getActiveLocale();
  const data = resolveWhatsNewData(currentAppVersion, locale, pendingWhatsNewNotes);
  const { current, history } = data;
  activeWhatsNewQuickAction = current.quickAction ?? null;

  if (whatsNewEyebrowEl) whatsNewEyebrowEl.textContent = t('whats_new.eyebrow');
  if (btnWhatsNewCloseEl) {
    const closeLabel = t('whats_new.close_label');
    btnWhatsNewCloseEl.setAttribute('aria-label', closeLabel);
    btnWhatsNewCloseEl.title = closeLabel;
  }
  if (whatsNewMetaEl) {
    whatsNewMetaEl.textContent = current.date
      ? `v${current.version} · ${current.date}`
      : `v${current.version}`;
  }
  if (whatsNewTitleEl) whatsNewTitleEl.textContent = current.headline;
  if (whatsNewSummaryEl) {
    whatsNewSummaryEl.textContent = current.summary;
    whatsNewSummaryEl.classList.toggle('hidden', !current.summary);
  }

  const isCurrentTab = whatsNewTab === 'current';
  if (btnWhatsNewTabCurrentEl) {
    btnWhatsNewTabCurrentEl.textContent = t('whats_new.tab_current');
    btnWhatsNewTabCurrentEl.classList.toggle('active', isCurrentTab);
    btnWhatsNewTabCurrentEl.setAttribute('aria-selected', String(isCurrentTab));
  }
  if (btnWhatsNewTabHistoryEl) {
    btnWhatsNewTabHistoryEl.textContent = t('whats_new.tab_history');
    btnWhatsNewTabHistoryEl.classList.toggle('active', !isCurrentTab);
    btnWhatsNewTabHistoryEl.setAttribute('aria-selected', String(!isCurrentTab));
  }

  if (whatsNewListEl) {
    whatsNewListEl.classList.toggle('hidden', !isCurrentTab);
    whatsNewListEl.replaceChildren();
    for (const item of current.highlights) {
      const row = document.createElement('div');
      row.className = 'whats-new-item';

      const head = document.createElement('div');
      head.className = 'whats-new-item-head';

      const cat = document.createElement('span');
      cat.className = `whats-new-cat cat-${item.category}`;
      cat.textContent = getWhatsNewCategoryLabel(item.category);

      const title = document.createElement('span');
      title.className = 'whats-new-item-title';
      title.textContent = item.title;

      head.appendChild(cat);
      head.appendChild(title);
      row.appendChild(head);

      if (item.detail) {
        const detail = document.createElement('p');
        detail.className = 'whats-new-item-detail';
        detail.textContent = item.detail;
        row.appendChild(detail);
      }
      whatsNewListEl.appendChild(row);
    }
  }

  if (whatsNewHistoryEl) {
    whatsNewHistoryEl.classList.toggle('hidden', isCurrentTab);
    whatsNewHistoryEl.replaceChildren();
    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'whats-new-history-empty';
      empty.textContent = t('whats_new.history_empty');
      whatsNewHistoryEl.appendChild(empty);
    } else {
      for (const rel of history) {
        const entry = document.createElement('div');
        entry.className = 'whats-new-history-entry';

        const meta = document.createElement('div');
        meta.className = 'whats-new-history-meta';

        const ver = document.createElement('span');
        ver.className = 'whats-new-history-ver';
        ver.textContent = `v${rel.version}`;

        const dt = document.createElement('span');
        dt.className = 'whats-new-history-date';
        dt.textContent = rel.date;

        meta.appendChild(ver);
        meta.appendChild(dt);
        entry.appendChild(meta);

        if (rel.headline) {
          const hTitle = document.createElement('div');
          hTitle.className = 'whats-new-history-title';
          hTitle.textContent = rel.headline;
          entry.appendChild(hTitle);
        }

        const ul = document.createElement('ul');
        ul.className = 'whats-new-history-bullets';
        for (const h of rel.highlights) {
          const li = document.createElement('li');
          li.textContent = h.detail ? `${h.title}：${h.detail}` : h.title;
          ul.appendChild(li);
        }
        entry.appendChild(ul);
        whatsNewHistoryEl.appendChild(entry);
      }
    }
  }

  if (btnWhatsNewActionEl) {
    if (isCurrentTab && activeWhatsNewQuickAction) {
      btnWhatsNewActionEl.textContent = activeWhatsNewQuickAction.label;
      btnWhatsNewActionEl.classList.remove('hidden');
    } else {
      btnWhatsNewActionEl.classList.add('hidden');
    }
  }

  if (btnWhatsNewConfirmEl) {
    btnWhatsNewConfirmEl.textContent = t('whats_new.primary_cta');
  }
}

function openWhatsNew(tab: 'current' | 'history' = 'current'): void {
  if (onboardingOpen) {
    onboardingOpen = false;
    renderOnboardingUI();
  }
  whatsNewTab = tab;
  whatsNewOpen = true;
  renderWhatsNewUI();
  if (whatsNewScrollEl) {
    whatsNewScrollEl.scrollTop = 0;
  }
}

function closeWhatsNew(markSeen = true, jumpTab?: 'moyu' | 'looks' | 'interact'): void {
  whatsNewOpen = false;
  if (markSeen) {
    whatsNewDismissedThisSession = true;
    if (currentAppVersion && settings.lastSeenVersion !== currentAppVersion) {
      settings = { ...settings, lastSeenVersion: currentAppVersion };
      if (inTauri) {
        void applySettingsPatch({ lastSeenVersion: currentAppVersion });
      }
    }
  }
  renderWhatsNewUI();
  if (jumpTab === 'moyu') {
    switchTab('moyu');
  } else if (jumpTab === 'looks') {
    switchTab('appearance');
  } else if (jumpTab === 'interact') {
    switchTab('interact');
  }
}

function formatHotkeyLabel(spec: string): string {
  return isMacPlatform()
    ? spec.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
    : spec;
}

function updateMoyuRatePreview(): void {
  if (!moyuRatePreviewEl) return;
  const annualYuan = Math.max(0, Number(moyuAnnualSalaryEl?.value || '0') || 0);
  const days = Math.max(1, Math.min(31, Number(moyuMonthlyDaysEl?.value || '21.75') || 21.75));
  const hours = Math.max(0.5, Math.min(24, Number(moyuDailyHoursEl?.value || '8') || 8));
  const preview = computeRatePreview(annualYuan, days, hours);
  moyuRatePreviewEl.textContent = t('moyu.rate_preview', preview);
}

function renderMoyuHotkeysUI(): void {
  const s = moyuSnap?.settings;
  const renderOne = (
    kind: 'toggle' | 'boss',
    btn: HTMLButtonElement | null,
    clearBtn: HTMLButtonElement | null,
    hintEl: HTMLDivElement | null,
    specRaw: string,
    statusRaw: string,
  ) => {
    const spec = specRaw.trim();
    const isRec = recordingMoyuHotkey === kind;
    const isConflict = !isRec && Boolean(spec) && statusRaw === 'conflict';
    if (btn) {
      btn.classList.toggle('is-recording', isRec);
      btn.classList.toggle('is-unset', !isRec && !spec);
      btn.classList.toggle('is-conflict', isConflict);
      if (isRec) {
        btn.textContent = t('menu.pause_hotkey_recording');
      } else if (spec) {
        btn.textContent = formatHotkeyLabel(spec);
      } else {
        btn.textContent = t('menu.pause_hotkey_unset');
      }
    }
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !spec && !isRec);
      clearBtn.setAttribute('aria-label', t('menu.pause_hotkey_clear'));
    }
    if (hintEl) {
      hintEl.classList.toggle('hidden', !isConflict);
      hintEl.textContent = isConflict ? t('moyu.hotkey_conflict') : '';
    }
  };

  renderOne(
    'toggle',
    btnMoyuToggleHotkeyEl,
    btnMoyuToggleHotkeyClearEl,
    moyuToggleHotkeyHintEl,
    s?.toggleHotkey ?? 'Alt+Shift+M',
    moyuSnap?.toggleHotkeyStatus ?? 'active',
  );
  renderOne(
    'boss',
    btnMoyuBossHotkeyEl,
    btnMoyuBossHotkeyClearEl,
    moyuBossHotkeyHintEl,
    s?.bossHotkey ?? 'Alt+Shift+B',
    moyuSnap?.bossHotkeyStatus ?? 'active',
  );
}

function isMoyuScheduleInputFocused(): boolean {
  const active = document.activeElement;
  if (!active) return false;
  return (
    active === moyuAnnualSalaryEl ||
    active === moyuMonthlyDaysEl ||
    active === moyuDailyHoursEl ||
    active === moyuWorkStartEl ||
    active === moyuWorkEndEl ||
    active === moyuLunchStartEl ||
    active === moyuLunchEndEl ||
    active === moyuPaydayDayEl ||
    active === moyuAutoIdleMinsEl ||
    active === moyuMilestoneYuanEl ||
    active === moyuCustomAnchorNameEl ||
    active === moyuCustomAnchorPriceEl ||
    active === moyuWellnessIntervalEl ||
    active === moyuWellnessBreakEl
  );
}

function renderMoyuCountdownAndAnchor(): void {
  const snap = moyuSnap;
  if (!snap) return;
  const s = snap.settings;
  const now = new Date();
  const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const offwork = computeOffWorkCountdown({
    secOfDay,
    workStartMinute: s.workStartMinute,
    workEndMinute: s.workEndMinute,
    lunchEnabled: s.lunchEnabled,
    lunchStartMinute: s.lunchStartMinute,
    lunchEndMinute: s.lunchEndMinute,
  });
  const payday = computePaydayCountdown(now, s.paydayDay ?? 15);
  if (moyuMenuOffworkEl) {
    const isZhLocale = getActiveLocale().toLowerCase().startsWith('zh');
    moyuMenuOffworkEl.textContent = offwork.isOffWork
      ? `🎉 ${t('moyu.countdown_offwork_done')}`
      : offwork.phase === 'before_work'
        ? `🌅 ${isZhLocale ? `距上班 ${offwork.formattedFull}` : `Shift in ${offwork.formattedFull}`}`
        : `🕒 ${t('moyu.countdown_offwork_short', { time: offwork.formattedFull })}`;
  }
  if (moyuMenuPaydayEl) {
    moyuMenuPaydayEl.textContent = payday.isPaydayToday
      ? `💰 ${t('moyu.countdown_payday_today')}`
      : `📅 ${t('moyu.countdown_payday_short', { days: payday.daysLeft })}`;
  }
  if (moyuMenuAnchorEl) {
    const anchor = computePriceAnchorEquivalence({
      cents: snap.fishEarnedCents > 0 ? snap.fishEarnedCents : snap.earnedTotalCents,
      anchorId: normalizePriceAnchorId(s.priceAnchorId),
      customName: s.customAnchorName,
      customPriceYuan: s.customAnchorPriceYuan,
      locale: getActiveLocale(),
    });
    moyuMenuAnchorEl.textContent = anchor.summaryText;
  }
}

function renderMoyuUI(): void {
  const snap = moyuSnap;
  if (!snap) {
    renderMoyuHotkeysUI();
    updateMoyuRatePreview();
    return;
  }

  if (moyuStatusPillEl) {
    moyuStatusPillEl.classList.toggle('is-fishing', snap.isFishing && !snap.bossConcealed);
    moyuStatusPillEl.classList.toggle('is-boss', snap.bossConcealed);
    moyuStatusPillEl.classList.toggle(
      'is-muted',
      !snap.bossConcealed && (!snap.inPaidWindow || snap.settings.annualSalaryCents === 0),
    );
    if (snap.bossConcealed) {
      moyuStatusPillEl.textContent = t('moyu.status_boss');
    } else if (snap.settings.annualSalaryCents === 0) {
      moyuStatusPillEl.textContent = t('moyu.status_unset_salary');
    } else if (snap.mode === 'fishing_auto') {
      moyuStatusPillEl.textContent = t('moyu.status_fishing_auto');
    } else if (snap.isFishing) {
      moyuStatusPillEl.textContent = t('moyu.status_fishing');
    } else if (!snap.inPaidWindow) {
      moyuStatusPillEl.textContent = t('moyu.status_off_hours');
    } else {
      moyuStatusPillEl.textContent = t('moyu.status_working');
    }
  }

  if (moyuEarnedEl) moyuEarnedEl.textContent = `¥${formatYuanFromCents(snap.earnedTotalCents)}`;
  if (moyuFishEarnedEl) moyuFishEarnedEl.textContent = `¥${formatYuanFromCents(snap.fishEarnedCents)}`;
  if (moyuFishRatioEl) moyuFishRatioEl.textContent = `${snap.fishRatioPct.toFixed(1)}%`;
  if (moyuBarWorkEl && moyuBarFishEl) {
    const wp = Math.max(0, Math.min(100, snap.progressWorkPct));
    const fp = Math.max(0, Math.min(100 - wp, snap.progressFishPct));
    moyuBarWorkEl.style.width = `${wp.toFixed(1)}%`;
    moyuBarFishEl.style.width = `${fp.toFixed(1)}%`;
  }

  if (btnMoyuMenuToggleEl) {
    btnMoyuMenuToggleEl.classList.toggle('is-fishing', snap.isFishing);
    btnMoyuMenuToggleEl.textContent = snap.isFishing ? t('moyu.btn_back_work') : t('moyu.btn_start_fish');
  }
  if (btnMoyuMenuBossEl) {
    btnMoyuMenuBossEl.textContent = snap.bossConcealed ? t('moyu.btn_boss_show') : t('moyu.btn_boss_hide');
  }

  const s = snap.settings;
  if (!moyuScheduleDirty && !isMoyuScheduleInputFocused()) {
    if (moyuAnnualSalaryEl) {
      moyuAnnualSalaryEl.value = s.annualSalaryCents > 0 ? String(Math.round(s.annualSalaryCents / 100)) : '';
    }
    moyuDraftBasis = s.salaryBasis === 'post_tax' ? 'post_tax' : 'pre_tax';
    document.querySelectorAll<HTMLButtonElement>('[data-moyubasis]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.moyubasis === moyuDraftBasis);
    });
    if (moyuMonthlyDaysEl) {
      moyuMonthlyDaysEl.value = (s.monthlyPaidDaysHundredths / 100).toString();
    }
    if (moyuDailyHoursEl) {
      moyuDailyHoursEl.value = (s.dailyStandardSeconds / 3600).toFixed(1).replace(/\.0$/, '');
    }
    if (moyuWorkStartEl) moyuWorkStartEl.value = minutesToHHMM(s.workStartMinute);
    if (moyuWorkEndEl) moyuWorkEndEl.value = minutesToHHMM(s.workEndMinute);
    moyuDraftLunchEnabled = s.lunchEnabled;
    setToggleSwitch('sw-moyu-lunch', moyuDraftLunchEnabled);
    if (moyuLunchRowEl) moyuLunchRowEl.classList.toggle('hidden', !moyuDraftLunchEnabled);
    if (moyuLunchStartEl) moyuLunchStartEl.value = minutesToHHMM(s.lunchStartMinute);
    if (moyuLunchEndEl) moyuLunchEndEl.value = minutesToHHMM(s.lunchEndMinute);
    if (moyuPaydayDayEl) moyuPaydayDayEl.value = String(s.paydayDay ?? 15);
    if (moyuAutoIdleMinsEl) moyuAutoIdleMinsEl.value = String(s.autoIdleMinutes);
    if (moyuMilestoneYuanEl) moyuMilestoneYuanEl.value = String(s.milestoneYuan);
    if (moyuCustomAnchorNameEl) moyuCustomAnchorNameEl.value = s.customAnchorName ?? '拿铁';
    if (moyuCustomAnchorPriceEl) moyuCustomAnchorPriceEl.value = String(s.customAnchorPriceYuan ?? 35);
    if (moyuWellnessIntervalEl) moyuWellnessIntervalEl.value = String(s.wellnessIntervalMinutes ?? 45);
    if (moyuWellnessBreakEl) moyuWellnessBreakEl.value = String(s.wellnessBreakMinutes ?? 5);
  }

  renderMoyuCountdownAndAnchor();
  updateMoyuRatePreview();

  if (moyuMismatchHintEl) {
    const diffMins = Math.round(Math.abs(snap.scheduleMismatchSeconds) / 60);
    moyuMismatchHintEl.classList.toggle('hidden', diffMins === 0);
    if (diffMins > 0) {
      moyuMismatchHintEl.textContent = t('moyu.schedule_mismatch_hint', { mins: diffMins });
    }
  }
  if (moyuPendingHintEl) {
    moyuPendingHintEl.classList.toggle('hidden', !snap.ratePendingNextDay);
  }

  setToggleSwitch('sw-moyu-offwork-celebrate', s.offWorkCelebrationEnabled !== false);
  setToggleSwitch('sw-moyu-hud', s.hudVisible);
  setToggleSwitch('sw-moyu-mask', s.propSleepMask);
  setToggleSwitch('sw-moyu-coffee', s.propCoffeeCup);
  setToggleSwitch('sw-moyu-todo', s.propTodoStand !== false);
  setToggleSwitch('sw-moyu-collar', s.propCollarTagSync);
  setToggleSwitch('sw-moyu-tray-fish', s.trayFishIconEnabled);
  setToggleSwitch('sw-moyu-sfx', s.sfxEnabled);
  setToggleSwitch('sw-moyu-sfx-milestone', s.sfxMilestoneEnabled);
  setToggleSwitch('sw-moyu-auto-idle', s.autoIdleEnabled);
  setToggleSwitch('sw-moyu-wellness', s.wellnessEnabled !== false);

  const activePiggyStyle = normalizePiggyBankStyle(s.piggyBankStyle);
  const activePiggyScreen = normalizePiggyScreenMode(s.piggyScreenMode);
  const activeCoffeeStyle = normalizeCoffeeCupStyle(s.coffeeCupStyle);
  const activeMaskStyle = normalizeSleepMaskStyle(s.sleepMaskStyle);
  const activeTodoStyle = normalizeTodoStandStyle(s.todoStandStyle);
  const activeAnchorId = normalizePriceAnchorId(s.priceAnchorId);
  moyuPiggyStyleRowEl?.classList.toggle('is-disabled', !s.hudVisible);
  moyuPiggyScreenRowEl?.classList.toggle('is-disabled', !s.hudVisible);
  moyuCoffeeStyleRowEl?.classList.toggle('is-disabled', !s.propCoffeeCup);
  moyuMaskStyleRowEl?.classList.toggle('is-disabled', !s.propSleepMask);
  moyuTodoStyleRowEl?.classList.toggle('is-disabled', s.propTodoStand === false);
  moyuCustomAnchorRowEl?.classList.toggle('hidden', activeAnchorId !== 'custom');
  moyuWellnessConfigRowEl?.classList.toggle('is-disabled', s.wellnessEnabled === false);

  document.querySelectorAll<HTMLButtonElement>('[data-piggystyle]').forEach((btn) => {
    const active = btn.dataset.piggystyle === activePiggyStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-piggyscreen]').forEach((btn) => {
    const active = btn.dataset.piggyscreen === activePiggyScreen;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-coffeestyle]').forEach((btn) => {
    const active = btn.dataset.coffeestyle === activeCoffeeStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-maskstyle]').forEach((btn) => {
    const active = btn.dataset.maskstyle === activeMaskStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-todostyle]').forEach((btn) => {
    const active = btn.dataset.todostyle === activeTodoStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-priceanchor]').forEach((btn) => {
    const active = btn.dataset.priceanchor === activeAnchorId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (btnMoyuResetTodayEl && !moyuResetArmed) {
    btnMoyuResetTodayEl.textContent = t('moyu.btn_reset_today');
    btnMoyuResetTodayEl.classList.remove('armed');
  }
  renderMoyuHotkeysUI();
  if (onboardingOpen && onboardingStep === 1) {
    renderOnboardingUI();
  }
}

async function patchMoyuSettings(
  patch: Partial<MoyuSettings>,
  applyToday = false,
): Promise<void> {
  if (!moyuSnap) return;
  const nextSettings: MoyuSettings = {
    ...moyuSnap.settings,
    ...patch,
  };
  try {
    moyuSnap = await invoke<MoyuSnapshot>('update_moyu_settings', {
      patch: nextSettings,
      applyToday,
    });
    renderMoyuUI();
  } catch (err) {
    console.error('Failed to update Moyu settings:', err);
  }
}

function collectMoyuScheduleDraft(): Partial<MoyuSettings> {
  const base = moyuSnap?.settings;
  const annualYuan = Math.max(0, Number(moyuAnnualSalaryEl?.value || '0') || 0);
  const days = Math.max(1, Math.min(31, Number(moyuMonthlyDaysEl?.value || '21.75') || 21.75));
  const hours = Math.max(0.5, Math.min(24, Number(moyuDailyHoursEl?.value || '8') || 8));
  const autoIdleMins = Math.max(1, Math.min(60, Math.round(Number(moyuAutoIdleMinsEl?.value || '5') || 5)));
  const milestoneYuan = Math.max(1, Math.min(1000, Math.round(Number(moyuMilestoneYuanEl?.value || '10') || 10)));
  const paydayDay = Math.max(1, Math.min(31, Math.round(Number(moyuPaydayDayEl?.value || '15') || 15)));

  return {
    annualSalaryCents: Math.round(annualYuan * 100),
    salaryBasis: moyuDraftBasis,
    monthlyPaidDaysHundredths: Math.round(days * 100),
    dailyStandardSeconds: Math.round(hours * 3600),
    workStartMinute: hhmmToMinutes(moyuWorkStartEl?.value || '', base?.workStartMinute ?? 540),
    workEndMinute: hhmmToMinutes(moyuWorkEndEl?.value || '', base?.workEndMinute ?? 1080),
    lunchEnabled: moyuDraftLunchEnabled,
    lunchStartMinute: hhmmToMinutes(moyuLunchStartEl?.value || '', base?.lunchStartMinute ?? 720),
    lunchEndMinute: hhmmToMinutes(moyuLunchEndEl?.value || '', base?.lunchEndMinute ?? 780),
    paydayDay,
    autoIdleMinutes: autoIdleMins,
    milestoneYuan,
  };
}

function closeMenu(): void {
  void invoke('close_context_menu');
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(150, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (150 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
}

function normalizeOpacity(opacityVal: number | undefined): number {
  if (typeof opacityVal !== 'number' || !Number.isFinite(opacityVal)) return 1;
  const normalized = opacityVal >= 10 && opacityVal <= 100 ? opacityVal / 100 : opacityVal;
  return Math.max(0.2, Math.min(1, normalized));
}

function updateOpacitySliderVisual(opacityVal: number | undefined): void {
  const pctNum = Math.round(normalizeOpacity(opacityVal) * 100);
  if (opacitySliderEl) {
    opacitySliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (100 - 20)) * 100;
    opacitySliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (opacityValueEl) {
    opacityValueEl.textContent = `${pctNum}%`;
  }
}

function normalizeVolume(volumeVal: number | undefined): number {
  if (typeof volumeVal !== 'number' || !Number.isFinite(volumeVal)) return 1;
  const normalized = volumeVal >= 10 && volumeVal <= 100 ? volumeVal / 100 : volumeVal;
  return Math.max(0, Math.min(1, normalized));
}

function updateVolumeSliderVisual(volumeVal: number | undefined, mutedFlag: boolean | undefined): void {
  const norm = normalizeVolume(volumeVal);
  const pctNum = Math.round(norm * 100);
  const effectivelyMuted = Boolean(mutedFlag) || pctNum === 0;
  if (volumeSliderEl) {
    volumeSliderEl.value = String(pctNum);
    volumeSliderEl.style.setProperty('--pct', `${pctNum}%`);
    volumeSliderEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (volumeValueEl) {
    volumeValueEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
    volumeValueEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (btnVolumeMuteEl) {
    btnVolumeMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnVolumeMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
  if (btnHeaderMuteEl) {
    btnHeaderMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnHeaderMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;

  if (breedCountEl) {
    breedCountEl.textContent = String(catList.length);
  }
  if (breedCardEl) {
    breedCardEl.classList.toggle('is-collapsed', breedCollapsed);
  }
  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.setAttribute('aria-expanded', breedCollapsed ? 'false' : 'true');
  }

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  if (breedActivePreviewEl) {
    breedActivePreviewEl.textContent = activeCat ? formatBreedPillLabel(activeCat) : '';
    breedActivePreviewEl.classList.toggle('hidden', !breedCollapsed || !activeCat);
  }

  breedPillsEl.innerHTML = '';

  let activeBtn: HTMLButtonElement | null = null;
  for (const cat of catList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    const label = formatBreedPillLabel(cat);
    btn.title = label;

    const swatch = document.createElement('span');
    swatch.className = 'breed-swatch';
    swatch.style.background = cat.furColor || cat.accentColor || '#c8f538';
    btn.appendChild(swatch);

    const text = document.createElement('span');
    text.className = 'breed-pill-label';
    text.textContent = label;
    btn.appendChild(text);

    if (cat.builtin === false) {
      const dot = document.createElement('span');
      dot.className = 'breed-custom-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '✦';
      btn.appendChild(dot);
    }

    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#c8f538');
    btn.style.setProperty('--pill-accent', accent);
    const isActive = cat.id === settings.catBreed;
    btn.classList.toggle('active', isActive);
    if (isActive) activeBtn = btn;
    breedPillsEl.appendChild(btn);
  }

  if (!breedCollapsed && shouldScrollActiveBreed && activeBtn) {
    shouldScrollActiveBreed = false;
    requestAnimationFrame(() => {
      activeBtn?.scrollIntoView({ block: 'nearest' });
    });
  }
}

function syncInteractCollapseUI(): void {
  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbLabelKey =
    kbLayout === '98'
      ? 'menu.kb_98_short'
      : kbLayout === '108'
        ? 'menu.kb_108_short'
        : kbLayout === 'macbook'
          ? 'menu.kb_macbook'
          : 'menu.kb_65_short';
  const orientKey = settings.keyboardOrientation === 'viewer' ? 'menu.kb_viewer' : 'menu.kb_cat';
  if (kbSummaryPillEl) {
    kbSummaryPillEl.textContent = `${t(kbLabelKey)} · ${t(orientKey)}`;
    kbSummaryPillEl.classList.toggle('hidden', !interactCollapsed.keyboard);
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  if (peripheralsSummaryPillEl) {
    peripheralsSummaryPillEl.textContent =
      tailMode === 'custom'
        ? `${t('menu.tail_badge_custom')} · ${t('menu.tail_keys_count', { count: tailIds.length })}`
        : t(`menu.tail_badge_${tailMode}`);
    peripheralsSummaryPillEl.classList.toggle('hidden', !interactCollapsed.peripherals);
  }

  if (emotionsSummaryPillEl) {
    emotionsSummaryPillEl.classList.toggle('hidden', !interactCollapsed.emotions);
  }

  (Object.keys(interactCollapsed) as InteractSectionId[]).forEach((sectionId) => {
    const collapsed = interactCollapsed[sectionId];
    const card = document.querySelector<HTMLElement>(`[data-collapse-card="${sectionId}"]`);
    const btn = document.querySelector<HTMLButtonElement>(`[data-collapse-toggle="${sectionId}"]`);
    if (card) card.classList.toggle('is-collapsed', collapsed);
    if (btn) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
}

// ---- Desktop fishing minigame menu wiring (#v5.1.9) ----
let fishingState: FishingSnapshot = cloneFishingSnapshot(DEFAULT_FISHING_SNAPSHOT);

// ---- Desktop 3D Cat Café menu wiring (v5.2.3) ----
const CAFE_ACTIVE_STORAGE_KEY = 'moyubox_cafe_active_v1';
let cafeActive = (() => {
  try {
    return localStorage.getItem(CAFE_ACTIVE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
})();
let cafeTodayCups = 0;

// ---- Rest-time knitting & wearable Santa Hat menu wiring (v5.2.0) ----
let knittingState: KnittingPersistedState = loadKnittingPersisted();
const knittingChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kurocat-knitting-v1') : null;

function refreshKnittingStateFromStorage(): void {
  knittingState = mergeKnittingPersisted(knittingState, loadKnittingPersisted());
  syncSantaHatUI();
}

function broadcastKnittingState(state: KnittingPersistedState): void {
  const merged = mergeKnittingPersisted(loadKnittingPersisted(), state);
  knittingState = merged;
  saveKnittingPersisted(merged);
  try {
    knittingChannel?.postMessage({ type: 'set-state', state: merged });
  } catch {
    // ignore closed channel
  }
}

if (knittingChannel) {
  knittingChannel.onmessage = (ev) => {
    const msg = ev.data as { type?: string; state?: unknown } | null;
    if (msg?.type === 'set-state' && msg.state) {
      knittingState = mergeKnittingPersisted(knittingState, msg.state);
      syncSantaHatUI();
    }
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === KNITTING_STORAGE_KEY) {
      refreshKnittingStateFromStorage();
    }
  });
  window.addEventListener('focus', () => {
    refreshKnittingStateFromStorage();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshKnittingStateFromStorage();
    }
  });
}

function syncSantaHatUI(): void {
  const unlocked = Boolean(knittingState.santaHatUnlocked);
  // Keep the handmade Santa Hat completely hidden (surprise!) until the cat finishes knitting it.
  const label = t('menu.santa_hat_label');
  const rowLabelEl = document.getElementById('santa-hat-row-label');
  const swEl = document.getElementById('sw-wear-santa-hat');
  if (rowLabelEl) rowLabelEl.textContent = label;
  if (swEl) swEl.setAttribute('aria-label', label);
  const rowEl = document.getElementById('santa-hat-row');
  if (rowEl) {
    rowEl.classList.toggle('hidden', !unlocked);
    rowEl.title = unlocked ? t('knitting.unlock_bubble') : '';
  }
  if (swEl) {
    setToggleSwitch('sw-wear-santa-hat', unlocked && Boolean(knittingState.wearSantaHat));
  }
}

function applyFishingSnapshot(raw: Partial<FishingSnapshot> | null | undefined): void {
  if (!raw || typeof raw !== 'object') return;
  const base = cloneFishingSnapshot(DEFAULT_FISHING_SNAPSHOT);
  const legacyIngChicken = Math.max(0, Math.floor(Number(raw.ingredients?.chicken ?? 0) || 0));
  const legacyIngSalmon = Math.max(0, Math.floor(Number(raw.ingredients?.salmon ?? 0) || 0));
  const legacyIngLobster = Math.max(0, Math.floor(Number(raw.ingredients?.lobster ?? 0) || 0));
  const ruleMode: FishingRuleMode = normalizeFishingRuleMode(raw.ruleMode, raw.typingCountEnabled);
  const intAtLeast = (v: unknown, min: number): number =>
    Math.max(min, Math.floor(Number(v ?? 0) || 0));
  fishingState = {
    ...base,
    ...raw,
    active: Boolean(raw.active),
    ruleMode,
    playMode: raw.playMode === 'manual' ? 'manual' : 'companion',
    reelMode: raw.reelMode === 'wheel' ? 'wheel' : 'bar',
    sceneId: normalizeFishingSceneId(raw.sceneId),
    typingCountEnabled: ruleMode === 'focus',
    keysPerCast: KEYS_PER_FISHING_CAST,
    typingProgress:
      typeof raw.typingProgress === 'number' && Number.isFinite(raw.typingProgress)
        ? Math.max(0, Math.min(KEYS_PER_FISHING_CAST - 1, Math.floor(raw.typingProgress)))
        : 0,
    typingTotalKeys: intAtLeast(raw.typingTotalKeys, 0),
    fishingCasts:
      typeof raw.fishingCasts === 'number' && Number.isFinite(raw.fishingCasts)
        ? Math.max(0, Math.floor(raw.fishingCasts))
        : base.fishingCasts,
    caughtCount: intAtLeast(raw.caughtCount, 0),
    perfectCount: intAtLeast(raw.perfectCount, 0),
    luckyCastsLeft: intAtLeast(raw.luckyCastsLeft, 0),
    ingredients: {
      chicken: 0,
      salmon: 0,
      lobster: 0,
    },
    treatBag: {
      chicken:
        Math.max(0, Math.floor(Number(raw.treatBag?.chicken ?? base.treatBag.chicken) || 0)) +
        legacyIngChicken,
      salmon:
        Math.max(0, Math.floor(Number(raw.treatBag?.salmon ?? base.treatBag.salmon) || 0)) +
        legacyIngSalmon,
      lobster:
        Math.max(0, Math.floor(Number(raw.treatBag?.lobster ?? base.treatBag.lobster) || 0)) +
        legacyIngLobster,
    },
    crownUnlocked: Boolean(raw.crownUnlocked),
    wearCrown: Boolean(raw.crownUnlocked && raw.wearCrown),
    goldRodUnlocked: Boolean(raw.goldRodUnlocked || raw.crownUnlocked),
    useGoldRod: Boolean(raw.goldRodUnlocked || raw.crownUnlocked)
      ? typeof raw.useGoldRod === 'boolean'
        ? raw.useGoldRod
        : true
      : false,
    dexCounts: {
      drumstick: intAtLeast(raw.dexCounts?.drumstick, 0),
      salmon: intAtLeast(raw.dexCounts?.salmon, 0),
      lobster: intAtLeast(raw.dexCounts?.lobster, 0),
      crown: intAtLeast(raw.dexCounts?.crown, 0),
    },
  };
}

async function sendFishingCommand(cmd: FishingMenuCommand): Promise<void> {
  try {
    await invoke('fishing_command_from_menu', { cmd });
  } catch (err) {
    console.warn('Fishing command failed:', cmd, err);
  }
}

function syncFishingMenuUI(): void {
  const ruleMode: FishingRuleMode = normalizeFishingRuleMode(
    fishingState.ruleMode,
    fishingState.typingCountEnabled,
  );
  const isFocusMode = ruleMode === 'focus';
  const isUnlimited = isFishingUnlimitedCasts({ ruleMode });
  const keysPerCast = Math.max(1, Math.floor(fishingState.keysPerCast || KEYS_PER_FISHING_CAST));
  const casts = Math.max(0, Math.floor(fishingState.fishingCasts));

  const castsBadgeEl = document.getElementById('fishing-casts-badge');
  if (castsBadgeEl) {
    castsBadgeEl.textContent = isUnlimited
      ? t('menu.fishing_casts_casual')
      : t('menu.fishing_casts_left', { count: casts });
    castsBadgeEl.classList.toggle('is-empty', !isUnlimited && casts <= 0);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-fishrule]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fishrule === ruleMode);
  });
  const hintEl = document.getElementById('fishing-mode-hint');
  if (hintEl) {
    hintEl.textContent = isFocusMode
      ? t('menu.fishing_rule_focus_hint', { keys: keysPerCast })
      : t('menu.fishing_rule_casual_hint');
    hintEl.classList.toggle('hidden', !isFocusMode);
  }

  const progressBoxEl = document.getElementById('fishing-progress-box');
  if (progressBoxEl) {
    progressBoxEl.classList.toggle('hidden', !isFocusMode);
  }
  const prog = Math.max(0, Math.min(keysPerCast, Math.floor(fishingState.typingProgress)));
  const fillEl = document.getElementById('menu-typing-fill');
  if (fillEl) {
    fillEl.style.width = `${Math.min(100, Math.max(0, (prog / keysPerCast) * 100)).toFixed(1)}%`;
  }
  const typingTextEl = document.getElementById('menu-typing-text');
  if (typingTextEl) {
    typingTextEl.textContent = t('menu.fishing_typing_progress', {
      progress: prog,
      total: keysPerCast,
    });
  }

  const ctaEl = document.getElementById('btn-toggle-fishing');
  if (ctaEl) {
    ctaEl.classList.toggle('is-active', fishingState.active);
    ctaEl.setAttribute('aria-pressed', fishingState.active ? 'true' : 'false');
  }
  const ctaLabelEl = document.getElementById('btn-toggle-fishing-label');
  if (ctaLabelEl) {
    ctaLabelEl.textContent = fishingState.active
      ? t('menu.fishing_stop_btn')
      : t('menu.fishing_start_btn');
  }

  const cafeCtaEl = document.getElementById('btn-toggle-cafe');
  if (cafeCtaEl) {
    cafeCtaEl.classList.toggle('hidden', isNonCatBreedId(settings.catBreed));
    cafeCtaEl.classList.toggle('is-active', cafeActive);
    cafeCtaEl.setAttribute('aria-pressed', cafeActive ? 'true' : 'false');
  }
  const cafeLabelEl = document.getElementById('btn-toggle-cafe-label');
  if (cafeLabelEl) {
    cafeLabelEl.textContent = cafeActive
      ? t('menu.cafe_stop_btn')
      : t('menu.cafe_start_btn');
  }

  document.querySelectorAll<HTMLButtonElement>('[data-fishplay]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fishplay === fishingState.playMode);
  });

  const hasGoldRod = Boolean(fishingState.goldRodUnlocked || fishingState.crownUnlocked);
  const goldRodRowEl = document.getElementById('gold-rod-fishing-row');
  if (goldRodRowEl) {
    goldRodRowEl.classList.toggle('hidden', !hasGoldRod);
  }
  setToggleSwitch('sw-use-gold-rod-fishing', hasGoldRod && Boolean(fishingState.useGoldRod));
  syncSantaHatUI();

  const drumstickN = fishingState.dexCounts.drumstick;
  const salmonN = fishingState.dexCounts.salmon;
  const lobsterN = fishingState.dexCounts.lobster;
  const dexDrumstickEl = document.getElementById('dex-pill-drumstick');
  if (dexDrumstickEl) {
    dexDrumstickEl.textContent = t('menu.fishing_dex_drumstick', { count: drumstickN });
    dexDrumstickEl.classList.toggle('has-count', drumstickN > 0);
  }
  const dexSalmonEl = document.getElementById('dex-pill-salmon');
  if (dexSalmonEl) {
    dexSalmonEl.textContent = t('menu.fishing_dex_salmon', { count: salmonN });
    dexSalmonEl.classList.toggle('has-count', salmonN > 0);
  }
  const dexLobsterEl = document.getElementById('dex-pill-lobster');
  if (dexLobsterEl) {
    dexLobsterEl.textContent = t('menu.fishing_dex_lobster', { count: lobsterN });
    dexLobsterEl.classList.toggle('has-count', lobsterN > 0);
  }
  const dexStripEl = document.getElementById('menu-fish-dex-strip');
  if (dexStripEl) {
    dexStripEl.classList.toggle('has-crown', fishingState.crownUnlocked);
  }
  const dexCrownEl = document.getElementById('dex-pill-crown');
  if (dexCrownEl) {
    dexCrownEl.textContent = hasGoldRod
      ? t('menu.fishing_dex_crown_rod')
      : t('menu.fishing_dex_crown_owned');
    dexCrownEl.title = hasGoldRod ? t('menu.fishing_dex_crown_rod_tip') : '';
    dexCrownEl.classList.toggle('hidden', !fishingState.crownUnlocked);
    dexCrownEl.classList.toggle('is-unlocked', fishingState.crownUnlocked);
  }
}

function normalizeTreatFlavor(raw: string | undefined): TreatFlavor {
  if (raw === 'chicken' || raw === 'salmon' || raw === 'bonito') return raw;
  return 'tuna';
}

function setToggleSwitch(id: string, on: boolean): void {
  const el = document.getElementById(id);
  if (!el) return;
  const active = Boolean(on);
  el.classList.toggle('is-on', active);
  el.setAttribute('aria-checked', active ? 'true' : 'false');
}

function syncPetRuntimeUI(): void {
  setToggleSwitch('sw-pet-visible', petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard);
  setToggleSwitch('sw-pause-guard', petRuntimeStatus.pausedGuard);

  if (petStatusBannerEl) {
    const showBanner = petRuntimeStatus.pausedGuard || !petRuntimeStatus.visible;
    petStatusBannerEl.classList.toggle('hidden', !showBanner);
    petStatusBannerEl.classList.toggle('is-paused', petRuntimeStatus.pausedGuard);
    if (petStatusTextEl) {
      const statusText = t(
        petRuntimeStatus.pausedGuard ? 'menu.pet_paused_banner' : 'menu.pet_hidden_banner',
      );
      petStatusTextEl.textContent = statusText;
      petStatusTextEl.title = statusText;
    }
    if (btnPetStatusRestoreEl) {
      btnPetStatusRestoreEl.textContent = t(
        petRuntimeStatus.pausedGuard ? 'menu.resume_pet_btn' : 'menu.show_pet_btn',
      );
    }
  }
}

function syncDisplaySelectTooltip(): void {
  if (!displaySelectEl) return;
  const selectedOpt = displaySelectEl.options[displaySelectEl.selectedIndex];
  displaySelectEl.title = selectedOpt?.textContent ?? '';
}

function syncDisplaySelectorUI(): void {
  if (!displaySelectRowEl || !displaySelectEl) return;
  const shouldShow =
    displaySelectorState.supported &&
    (displaySelectorState.displays.length > 1 || Boolean(displaySelectorState.selectedId));
  displaySelectRowEl.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) {
    displaySelectEl.title = '';
    return;
  }

  const currentVal = displaySelectorState.selectedId ?? '';
  displaySelectEl.innerHTML = '';

  const freeOpt = document.createElement('option');
  freeOpt.value = '';
  freeOpt.textContent = t('menu.display_free');
  displaySelectEl.appendChild(freeOpt);

  for (const d of displaySelectorState.displays) {
    const opt = document.createElement('option');
    opt.value = d.id;
    const role = d.primary ? t('menu.display_primary') : t('menu.display_nth', { n: d.index });
    opt.textContent = d.name ? `${d.name} (${role})` : role;
    displaySelectEl.appendChild(opt);
  }

  displaySelectEl.value = currentVal;
  syncDisplaySelectTooltip();
}

function syncUI(): void {
  setActiveLocale(settings.language, resolvedBackendLocale);
  applyDomTranslations();

  if (lockKbdEl) {
    lockKbdEl.textContent = isMacPlatform() ? 'Option' : 'Alt';
  }
  if (hoverFadeKbdEl) {
    hoverFadeKbdEl.textContent = isMacPlatform() ? 'Option' : 'Alt';
  }
  const macModPrefix = isMacPlatform() ? '⌥⇧' : 'Alt+Shift+';
  if (emotionHotkeysKbdEl) {
    emotionHotkeysKbdEl.textContent = `${macModPrefix}1~6`;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((btn) => {
    const key = btn.dataset.hotkey;
    if (key) {
      btn.title = `${macModPrefix}${key}`;
    }
  });

  setToggleSwitch('sw-privacy', settings.privacyPasswordGuard !== false);
  setToggleSwitch('sw-bubbles', settings.showKeyBubbles);
  setToggleSwitch('sw-lock', settings.clickThroughLocked);
  const hoverFadeOn = Boolean(settings.hoverFadeEnabled);
  setToggleSwitch('sw-hover-fade', hoverFadeOn);
  if (hoverFadeOpacityRowEl) {
    hoverFadeOpacityRowEl.classList.toggle('hidden', !hoverFadeOn);
  }
  const activeHoverFadeOp = normalizeHoverFadeOpacity(settings.hoverFadeOpacity);
  document.querySelectorAll<HTMLButtonElement>('[data-hoverfadeopacity]').forEach((btn) => {
    const val = Number(btn.dataset.hoverfadeopacity);
    const active = Number.isFinite(val) && Math.abs(val - activeHoverFadeOp) < 0.04;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  setToggleSwitch('sw-sound', settings.soundEnabled);
  setToggleSwitch('sw-idle-purr', Boolean(settings.idlePurrEnabled));
  setToggleSwitch('sw-typing-sound', Boolean(settings.typingSoundEnabled));
  setToggleSwitch('sw-switch-animation', settings.laoWuHandover !== false);
  setToggleSwitch('sw-emotion-hotkeys', settings.expressionHotkeys !== false);
  setToggleSwitch('sw-top', settings.alwaysOnTop);
  setToggleSwitch('sw-yield-fullscreen', Boolean(settings.yieldOnFullscreen));
  setToggleSwitch('sw-autostart', settings.autostart);
  setToggleSwitch('sw-autostart-admin', Boolean(settings.autostart && settings.autostartAdmin));
  setToggleSwitch('sw-auto-check-update', Boolean(settings.autoCheckUpdate));
  renderPauseHotkeyUI();
  renderFooterUpdateState();
  if (autostartAdminWrapEl) {
    autostartAdminWrapEl.classList.toggle('hidden', !adminStatus.supported);
  }
  syncPetRuntimeUI();
  syncDisplaySelectorUI();
  setToggleSwitch('sw-mcp', settings.mcpEnabled);
  setToggleSwitch('sw-obs', Boolean(settings.obsEnabled));
  setToggleSwitch('sw-obs-hide', Boolean(settings.obsEnabled && settings.obsHidePet));
  setToggleSwitch('sw-live', Boolean(settings.liveCaptureEnabled));
  setToggleSwitch('sw-live-hide', Boolean(settings.liveCaptureEnabled && settings.liveHidePet));

  if (btnHeaderLockEl) {
    btnHeaderLockEl.classList.toggle('is-locked', settings.clickThroughLocked);
    btnHeaderLockEl.setAttribute('aria-pressed', settings.clickThroughLocked ? 'true' : 'false');
  }

  const adminText = t(adminStatus.elevated ? 'menu.admin_ready' : 'menu.admin_restart');
  const macDiagText = t('menu.mac_input_diag');
  const waylandDiagText = t('menu.wayland_input_hint');
  const showWaylandDiag = !adminStatus.supported && !adminStatus.macInputDiag && Boolean(adminStatus.linuxWaylandInputHint);
  const showHeaderShield = adminStatus.supported || Boolean(adminStatus.macInputDiag) || showWaylandDiag;
  if (btnHeaderAdminEl) {
    btnHeaderAdminEl.classList.toggle('hidden', !showHeaderShield);
    btnHeaderAdminEl.classList.toggle('is-elevated', adminStatus.supported && adminStatus.elevated);
    btnHeaderAdminEl.disabled = adminStatus.supported && adminStatus.elevated;
    btnHeaderAdminEl.dataset.action = adminStatus.supported
      ? 'restart-admin'
      : adminStatus.macInputDiag
        ? 'mac-input-diag'
        : 'wayland-input-hint';
    const headerTip = adminStatus.supported
      ? adminText
      : adminStatus.macInputDiag
        ? macDiagText
        : waylandDiagText;
    btnHeaderAdminEl.title = headerTip;
    btnHeaderAdminEl.setAttribute('aria-label', headerTip);
  }
  if (btnRestartAdminEl) {
    btnRestartAdminEl.classList.toggle('hidden', !adminStatus.supported);
    btnRestartAdminEl.classList.toggle('is-elevated', adminStatus.elevated);
    btnRestartAdminEl.disabled = adminStatus.elevated;
    btnRestartAdminEl.title = adminText;
  }
  if (adminRestartLabelEl) {
    adminRestartLabelEl.textContent = adminText;
  }
  if (btnMacInputDiagEl) {
    const showDiagBtn = Boolean(adminStatus.macInputDiag) || showWaylandDiag;
    btnMacInputDiagEl.classList.toggle('hidden', !showDiagBtn);
    btnMacInputDiagEl.dataset.action = adminStatus.macInputDiag ? 'mac-input-diag' : 'wayland-input-hint';
    btnMacInputDiagEl.title = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }
  if (macInputDiagLabelEl) {
    macInputDiagLabelEl.textContent = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }

  // Conditionally reveal MCP, OBS & Live Capture bodies only when enabled
  if (mcpCardBodyEl) {
    mcpCardBodyEl.classList.toggle('hidden', !settings.mcpEnabled);
  }
  if (obsCardBodyEl) {
    obsCardBodyEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (obsPortPillEl) {
    obsPortPillEl.textContent = `:${settings.obsPort || 27421}`;
    obsPortPillEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (liveCardBodyEl) {
    liveCardBodyEl.classList.toggle('hidden', !settings.liveCaptureEnabled);
  }
  const liveChromaColor =
    settings.liveChromaColor === 'green' || settings.liveChromaColor === 'magenta'
      ? settings.liveChromaColor
      : 'blue';
  document.querySelectorAll<HTMLButtonElement>('[data-livechroma]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.livechroma === liveChromaColor);
  });
  const obsEyeAnchor = normalizeObsEyeAnchor(settings.obsEyeAnchor);
  document.querySelectorAll<HTMLSelectElement>('[data-obs-eye-anchor-select]').forEach((sel) => {
    sel.value = obsEyeAnchor;
  });

  const obsHint = document.getElementById('obs-copy-hint');
  if (obsHint && !obsHint.classList.contains('copied')) {
    obsHint.textContent = t('menu.obs_hint');
  }
  const mcpHint = document.getElementById('mcp-copy-hint');
  if (mcpHint && !mcpHint.classList.contains('copied')) {
    mcpHint.textContent = t('menu.copy_mcp');
  }
  const hooksHint = document.getElementById('hooks-copy-hint');
  if (hooksHint && !hooksHint.classList.contains('copied')) {
    hooksHint.textContent = t('menu.copy_hooks');
  }
  const shortcutHint = document.getElementById('shortcut-hint');
  if (shortcutHint && !shortcutHint.classList.contains('copied')) {
    shortcutHint.textContent = t('menu.desktop_shortcut_short');
  }

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }
  if (!opacitySliderDragging) {
    updateOpacitySliderVisual(settings.opacity);
  }
  if (!volumeSliderDragging) {
    updateVolumeSliderVisual(settings.soundVolume, settings.soundMuted);
  }

  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  syncDeskOptions(settings, isMacPlatform(), padUnavailable);
  document.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const fpsCap = settings.fpsCap === 30 ? '30' : '0';
  document.querySelectorAll<HTMLButtonElement>('[data-fpscap]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fpscap === fpsCap);
  });

  const langSetting = normalizeLanguageSetting(settings.language);
  if (langSelectEl) {
    langSelectEl.value = langSetting;
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  document.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
  });
  if (tailModeBadgeEl) {
    tailModeBadgeEl.textContent = t(`menu.tail_badge_${tailMode}`);
  }
  if (tailKeysCountEl) {
    tailKeysCountEl.textContent = t('menu.tail_keys_count', { count: tailIds.length });
  }
  if (btnOpenTailPickerEl) {
    btnOpenTailPickerEl.classList.toggle('hidden', tailMode !== 'custom');
  }

  const treatFlavor = normalizeTreatFlavor(settings.treatFlavor);
  document.querySelectorAll<HTMLButtonElement>('[data-treatflavor]').forEach((btn) => {
    const isActive = btn.dataset.treatflavor === treatFlavor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });
  if (treatFedBadgeEl) {
    const fedCount = typeof settings.treatFedCount === 'number' && Number.isFinite(settings.treatFedCount)
      ? Math.max(0, Math.floor(settings.treatFedCount))
      : 0;
    treatFedBadgeEl.textContent = t('menu.treat_fed_count', { count: fedCount });
    treatFedBadgeEl.classList.toggle('hidden', fedCount <= 0);
  }

  syncInteractCollapseUI();
  syncFishingMenuUI();

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  const collarColor =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  document.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
    const isActive = btn.dataset.collar === collarColor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const isDafeiyu = settings.catBreed === 'dafeiyu';
  const curBreedId = (settings.catBreed || 'black').trim();
  const activeTagEntry: CatNameTagEntry = resolveCatNameTagEntry(
    curBreedId,
    settings.catNameTags,
    activeCat?.name,
    activeCat?.builtin !== false,
  );
  const breedSwitched = lastSyncedTagBreed !== curBreedId;
  lastSyncedTagBreed = curBreedId;

  document.getElementById('style-card')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('treat-card')?.classList.toggle('hidden', isDafeiyu);
  const collarRowEl = document.getElementById('collar-row');
  if (collarRowEl) {
    collarRowEl.classList.toggle('hidden', isDafeiyu);
  }
  if (nameTagSwitch) nameTagSwitch.checked = !activeTagEntry.hidden;
  if (nameTagInputEl?.parentElement) nameTagInputEl.parentElement.hidden = !!activeTagEntry.hidden;
  if (nameTagRowEl) {
    nameTagRowEl.classList.toggle('hidden', isDafeiyu);
  }
  if (
    nameTagInputEl &&
    (breedSwitched || (!nameTagComposing && document.activeElement !== nameTagInputEl))
  ) {
    nameTagInputEl.value = activeTagEntry.name;
  }
  if (nameTagClearBtnEl) {
    const displayedVal = nameTagInputEl ? nameTagInputEl.value.trim() : activeTagEntry.name;
    nameTagClearBtnEl.classList.toggle('hidden', displayedVal.length === 0);
  }
  if (nameTagMatRowEl) {
    nameTagMatRowEl.classList.toggle(
      'hidden',
      isDafeiyu || !!activeTagEntry.hidden || activeTagEntry.name.length === 0 || collarColor === 'none',
    );
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tagmat]').forEach((btn) => {
    const isActive = btn.dataset.tagmat === activeTagEntry.material;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const headphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  document.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.headphonemode === headphoneMode);
  });
  const headphoneRowEl = document.getElementById('headphone-row');
  if (headphoneRowEl) {
    headphoneRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const tabletMode =
    settings.tabletMode === 'mouse' || settings.tabletMode === 'tablet'
      ? settings.tabletMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-tabletmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabletmode === tabletMode);
  });
  const tabletRowEl = document.getElementById('tablet-row');
  if (tabletRowEl) {
    tabletRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const gamepadMode =
    settings.gamepadMode === 'off' || settings.gamepadMode === 'on'
      ? settings.gamepadMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-gamepadmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.gamepadmode === gamepadMode);
  });

  const eyeGazeMode: 'screen' | 'window' = settings.eyeGazeMode === 'screen' ? 'screen' : 'window';
  document.querySelectorAll<HTMLButtonElement>('[data-eyegazemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.eyegazemode === eyeGazeMode);
  });
  const monologueMode = normalizePetMonologueMode(settings.monologueMode);
  document.querySelectorAll<HTMLButtonElement>('[data-monologuemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.monologuemode === monologueMode);
  });
  document.getElementById('eye-gaze-row')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('monologue-mode-row')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('eye-gaze-divider')?.classList.toggle('hidden', isDafeiyu);
  const gamepadRowEl = document.getElementById('gamepad-row');
  if (gamepadRowEl) {
    gamepadRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = formatHeaderCatName(activeCat);
    headerEl.title = formatHeaderCatTooltip(activeCat);
    headerEl.style.removeProperty('color');
  }

  if (!updateBusy) {
    renderFooterUpdateState();
  }
  if (onboardingOpen) {
    renderOnboardingUI();
  }
  if (whatsNewOpen) {
    renderWhatsNewUI();
  }
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  const seq = ++settingsPatchSeq;
  settings = { ...settings, ...patch };
  syncUI();
  try {
    const updated = await invoke<AppSettings>('update_settings', { patch: settings });
    if (seq !== settingsPatchSeq) return;
    settings = { ...updated };
    syncUI();
  } catch (err) {
    console.error('Failed to update settings:', err);
  }
}

let autostartBusy = false;

async function applyAutostartMode(nextAutostart: boolean, nextAdmin: boolean): Promise<void> {
  if (autostartBusy) return;
  autostartBusy = true;
  if (swAutostartEl) swAutostartEl.disabled = true;
  if (swAutostartAdminEl) swAutostartAdminEl.disabled = true;
  try {
    const updated = await invoke<AppSettings>('set_autostart_mode', {
      autostart: nextAutostart,
      autostartAdmin: nextAutostart && nextAdmin,
    });
    settings = { ...settings, ...updated };
    syncUI();
  } catch (err) {
    // UAC cancelled or OS denied: refresh UI from honest backend state
    console.warn('Autostart mode change aborted:', err);
    syncUI();
  } finally {
    autostartBusy = false;
    if (swAutostartEl) swAutostartEl.disabled = false;
    if (swAutostartAdminEl) swAutostartAdminEl.disabled = false;
  }
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    if (!settings.mcpEnabled) {
      await applySettingsPatch({ mcpEnabled: true });
    }
    const jsonText = await invoke<string>('get_mcp_config');
    await copyText(jsonText);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_mcp');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy MCP config:', err);
  }
}

async function copyAgentHooksConfig(): Promise<void> {
  const hint = document.getElementById('hooks-copy-hint');
  try {
    if (!settings.mcpEnabled) {
      await applySettingsPatch({ mcpEnabled: true });
    }
    const jsonText = await invoke<string>('get_agent_hooks_config');
    await copyText(jsonText);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_hooks');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy Agent hooks config:', err);
  }
}

async function copyObsUrl(): Promise<void> {
  const hint = document.getElementById('obs-copy-hint');
  try {
    if (!settings.obsEnabled) {
      await applySettingsPatch({ obsEnabled: true });
    }
    const url = await invoke<string>('get_obs_url');
    await copyText(url);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.classList.remove('copied');
        hint.textContent = t('menu.obs_hint');
      }, 2000);
    }
  } catch (err) {
    console.error('Failed to copy OBS url:', err);
  }
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = t('menu.created_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create shortcut:', err);
    if (hint) {
      hint.textContent = '✕';
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
      }, 1800);
    }
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  if (cachedUpdateInfo?.hasUpdate) {
    if (cachedUpdateInfo.downloadUrl) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
      closeMenu();
      try {
        await invoke('install_update', { info: cachedUpdateInfo });
      } catch (err) {
        console.error('Failed to install update:', err);
        updateBusy = false;
        renderFooterUpdateState();
      }
      return;
    }
    if (cachedUpdateInfo.releaseUrl) {
      void invoke('open_release_page', { url: cachedUpdateInfo.releaseUrl });
      closeMenu();
      return;
    }
  }

  updateBusy = true;
  renderFooterUpdateState(t('menu.checking_short'), false);
  try {
    const info = await invoke<UpdateInfo>('check_for_update');
    updateBusy = false;
    if (info.hasUpdate) {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`⬆ ${t('menu.update_ready', { ver: info.latestVersion })}`, true);
    } else {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`✓ v${info.currentVersion}`, false);
      setTimeout(() => {
        renderFooterUpdateState();
      }, 2200);
    }
  } catch {
    updateBusy = false;
    renderFooterUpdateState(`⚠ ${t('menu.update_retry')}`, false);
    setTimeout(() => {
      renderFooterUpdateState();
    }, 2200);
  }
}

async function bootstrap(): Promise<void> {
  if (!isWindowsPlatform()) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.classList.add('hidden');
    const actionRow = document.getElementById('sys-action-row');
    if (actionRow) actionRow.classList.add('single-action');
  }

  let resolveInitReady!: () => void;
  const initReadyPromise = new Promise<void>((resolve) => {
    resolveInitReady = resolve;
  });

  // Register menu click delegation immediately so fast clicks right after side-menu
  // recreation (post 25s idle destroy) are queued behind initial IPC load rather than dropped.
  menuEl.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.tab;
      if (next === 'appearance' || next === 'moyu' || next === 'interact' || next === 'system') {
        switchTab(next);
      }
      return;
    }

    const basisBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-moyubasis]');
    if (basisBtn) {
      const val = basisBtn.dataset.moyubasis;
      if (val === 'pre_tax' || val === 'post_tax') {
        moyuDraftBasis = val;
        moyuScheduleDirty = true;
        document.querySelectorAll<HTMLButtonElement>('[data-moyubasis]').forEach((b) => {
          b.classList.toggle('active', b.dataset.moyubasis === moyuDraftBasis);
        });
      }
      return;
    }

    const collapseBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-collapse-toggle]');
    if (collapseBtn) {
      const section = collapseBtn.dataset.collapseToggle as InteractSectionId | undefined;
      if (section && section in interactCollapsed) {
        interactCollapsed[section] = !interactCollapsed[section];
        saveInteractCollapsed(interactCollapsed);
        syncInteractCollapseUI();
      }
      return;
    }

    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-emotion], [data-treatflavor], [data-fishrule], [data-fishplay], [data-breed], [data-collar], [data-tagmat], [data-headphonemode], [data-tabletmode], [data-gamepadmode], [data-eyegazemode], [data-monologuemode], [data-kblayout], [data-kborient], [data-pointer], [data-finish], [data-tailmode], [data-fpscap], [data-livechroma], [data-hoverfadeopacity]',
    );
    if (!target) return;

    void initReadyPromise.then(() => {
      const hoverFadeOpacityAttr = target.dataset.hoverfadeopacity;
      if (hoverFadeOpacityAttr) {
        const nextOpacity = normalizeHoverFadeOpacity(Number(hoverFadeOpacityAttr));
        void applySettingsPatch({ hoverFadeEnabled: true, hoverFadeOpacity: nextOpacity });
        return;
      }
      const fishRuleAttr = target.dataset.fishrule;
      if (fishRuleAttr === 'casual' || fishRuleAttr === 'focus') {
        fishingState.ruleMode = fishRuleAttr;
        fishingState.typingCountEnabled = fishRuleAttr === 'focus';
        syncFishingMenuUI();
        void sendFishingCommand({ action: 'set-rule-mode', mode: fishRuleAttr });
        return;
      }

      const fishPlayAttr = target.dataset.fishplay;
      if (fishPlayAttr === 'companion' || fishPlayAttr === 'manual') {
        fishingState.playMode = fishPlayAttr;
        syncFishingMenuUI();
        void sendFishingCommand({ action: 'set-play-mode', mode: fishPlayAttr });
        return;
      }

      const treatFlavorAttr = target.dataset.treatflavor;
      if (
        treatFlavorAttr === 'tuna' ||
        treatFlavorAttr === 'chicken' ||
        treatFlavorAttr === 'salmon' ||
        treatFlavorAttr === 'bonito'
      ) {
        void applySettingsPatch({ treatFlavor: treatFlavorAttr });
        return;
      }

      const emotionAttr = target.dataset.emotion;
      if (emotionAttr) {
        target.classList.add('is-fired');
        window.setTimeout(() => target.classList.remove('is-fired'), 180);
        void invoke('trigger_pet_emotion', { emotion: emotionAttr }).catch(() => {});
        return;
      }

      const liveChromaAttr = target.dataset.livechroma;
      if (liveChromaAttr === 'blue' || liveChromaAttr === 'green' || liveChromaAttr === 'magenta') {
        void applySettingsPatch({ liveChromaColor: liveChromaAttr });
        return;
      }

      const fpsAttr = target.dataset.fpscap;
      if (fpsAttr === '0' || fpsAttr === '30') {
        void applySettingsPatch({ fpsCap: fpsAttr === '30' ? 30 : 0 });
        return;
      }

      const headphoneAttr = target.dataset.headphonemode;
      if (headphoneAttr === 'auto' || headphoneAttr === 'on' || headphoneAttr === 'off') {
        void applySettingsPatch({ headphoneMode: headphoneAttr });
        return;
      }

      const tabletAttr = target.dataset.tabletmode;
      if (tabletAttr === 'auto' || tabletAttr === 'mouse' || tabletAttr === 'tablet') {
        void applySettingsPatch({ tabletMode: tabletAttr });
        return;
      }

      const gamepadAttr = target.dataset.gamepadmode;
      if (gamepadAttr === 'auto' || gamepadAttr === 'off' || gamepadAttr === 'on') {
        void applySettingsPatch({ gamepadMode: gamepadAttr });
        return;
      }

      const eyeGazeAttr = target.dataset.eyegazemode;
      if (eyeGazeAttr === 'screen' || eyeGazeAttr === 'window') {
        void applySettingsPatch({ eyeGazeMode: eyeGazeAttr });
        return;
      }

      const monologueAttr = target.dataset.monologuemode;
      if (monologueAttr === 'quiet' || monologueAttr === 'normal' || monologueAttr === 'chatty') {
        void applySettingsPatch({ monologueMode: monologueAttr });
        return;
      }

      const collarAttr = target.dataset.collar;
      if (
        collarAttr === 'none' ||
        collarAttr === 'red' ||
        collarAttr === 'blue' ||
        collarAttr === 'pink' ||
        collarAttr === 'green'
      ) {
        void applySettingsPatch({ collarColor: collarAttr });
        return;
      }

      const tagMatAttr = target.dataset.tagmat;
      if (isNameTagMaterial(tagMatAttr)) {
        const curId = (settings.catBreed || 'black').trim();
        if (curId !== 'dafeiyu') {
          const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
          const curEntry = resolveCatNameTagEntry(
            curId,
            settings.catNameTags,
            activeCat?.name,
            activeCat?.builtin !== false,
          );
          void applySettingsPatch({
            catNameTags: {
              ...(settings.catNameTags ?? {}),
              [curId]: { ...curEntry, material: tagMatAttr },
            },
          });
        }
        return;
      }

      const pointer = target.dataset.pointer;
      if (pointer === 'mouse' || pointer === 'trackpad') {
        void applySettingsPatch({ trackpadEnabled: pointer === 'trackpad' });
        return;
      }

      const finish = target.dataset.finish;
      if (finish === 'black' || finish === 'white') {
        void applySettingsPatch({ whiteKeyboard: finish === 'white' });
        return;
      }

      const kbLayoutAttr = target.dataset.kblayout;
      if (isKeyboardLayoutId(kbLayoutAttr)) {
        void applySettingsPatch({ keyboardLayout: kbLayoutAttr });
        return;
      }

      const kbOrientAttr = target.dataset.kborient;
      if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
        void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
        return;
      }

      const tailModeAttr = target.dataset.tailmode;
      if (
        tailModeAttr === 'smart' ||
        tailModeAttr === 'custom' ||
        tailModeAttr === 'edge' ||
        tailModeAttr === 'off'
      ) {
        void applySettingsPatch({ tailKeyMode: tailModeAttr });
        return;
      }

      const breedAttr = target.dataset.breed;
      if (breedAttr) {
        if (nameTagDebounceTimer !== null) {
          window.clearTimeout(nameTagDebounceTimer);
          nameTagDebounceTimer = null;
        }
        nameTagComposing = false;
        void applySettingsPatch({ catBreed: breedAttr });
        return;
      }

      switch (target.dataset.action) {
        case 'toggle-fishing':
          void sendFishingCommand({
            action: fishingState.active ? 'stop' : 'start',
          });
          break;
        case 'toggle-cafe':
          if (isNonCatBreedId(settings.catBreed)) break;
          void sendFishingCommand({ action: cafeActive ? 'cafe-stop' : 'cafe-start' });
          break;
        case 'toggle-gold-rod': {
          if (!fishingState.goldRodUnlocked && !fishingState.crownUnlocked) break;
          const nextUse = !fishingState.useGoldRod;
          fishingState.useGoldRod = nextUse;
          syncFishingMenuUI();
          void sendFishingCommand({ action: 'toggle-gold-rod', use: nextUse });
          break;
        }
        case 'toggle-wear-santa-hat': {
          if (!knittingState.santaHatUnlocked) break;
          const nextWear = !knittingState.wearSantaHat;
          knittingState = { ...knittingState, wearSantaHat: nextWear };
          if (nextWear && fishingState.wearCrown) {
            fishingState.wearCrown = false;
            void sendFishingCommand({ action: 'toggle-crown', wear: false });
          }
          broadcastKnittingState(knittingState);
          syncSantaHatUI();
          syncFishingMenuUI();
          break;
        }
        case 'toggle-privacy':
          void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
          break;
        case 'toggle-bubbles':
          void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
          break;
        case 'toggle-lock':
          void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
          closeMenu();
          break;
        case 'toggle-hover-fade':
          void applySettingsPatch({ hoverFadeEnabled: !settings.hoverFadeEnabled });
          break;
        case 'toggle-sound':
          void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
          break;
        case 'toggle-idle-purr':
          void applySettingsPatch({ idlePurrEnabled: !settings.idlePurrEnabled });
          break;
        case 'toggle-typing-sound':
          void applySettingsPatch({ typingSoundEnabled: !settings.typingSoundEnabled });
          break;
        case 'toggle-mute': {
          const curVol = normalizeVolume(settings.soundVolume);
          const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
          if (currentlyMuted) {
            const nextVol = curVol <= 0.001 ? 0.5 : curVol;
            void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
            void applySettingsPatch({ soundMuted: false, soundVolume: nextVol });
          } else {
            void invoke('preview_sound_volume', { volume: curVol, muted: true }).catch(() => {});
            void applySettingsPatch({ soundMuted: true });
          }
          break;
        }
        case 'toggle-expression-hotkeys':
          void applySettingsPatch({ expressionHotkeys: !(settings.expressionHotkeys !== false) });
          break;
        case 'toggle-top':
          void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
          break;
        case 'restore-pet-status':
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', { visible: true })
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-pet-visible': {
          const currentlyVisible = petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard;
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', {
            visible: !currentlyVisible,
          })
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        }
        case 'toggle-pause-guard':
          void invoke<PetRuntimeStatus>('toggle_pause_guard_from_menu')
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-yield-fullscreen':
          void applySettingsPatch({ yieldOnFullscreen: !settings.yieldOnFullscreen });
          break;
        case 'toggle-autostart':
          void applyAutostartMode(!settings.autostart, false);
          break;
        case 'toggle-autostart-admin':
          if (adminStatus.supported) {
            void applyAutostartMode(true, !(settings.autostart && settings.autostartAdmin));
          }
          break;
        case 'toggle-auto-check-update':
          void applySettingsPatch({ autoCheckUpdate: !settings.autoCheckUpdate });
          break;
        case 'toggle-obs': {
          const nextObs = !settings.obsEnabled;
          void applySettingsPatch({
            obsEnabled: nextObs,
            obsHidePet: nextObs ? settings.obsHidePet : false,
          });
          break;
        }
        case 'copy-obs':
          void copyObsUrl();
          break;
        case 'toggle-obs-hide': {
          const nextHide = !settings.obsHidePet;
          void applySettingsPatch({ obsHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-live-capture': {
          const nextLive = !settings.liveCaptureEnabled;
          void applySettingsPatch({
            liveCaptureEnabled: nextLive,
            liveHidePet: nextLive ? Boolean(settings.liveHidePet) : false,
          });
          break;
        }
        case 'toggle-live-hide': {
          const nextHide = !settings.liveHidePet;
          void applySettingsPatch({ liveHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-mcp':
          void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
          break;
        case 'toggle-switch-animation':
          void applySettingsPatch({ laoWuHandover: settings.laoWuHandover === false });
          break;
        case 'copy-mcp':
          void copyMcpConfig();
          break;
        case 'copy-hooks':
          void copyAgentHooksConfig();
          break;
        case 'open-tail-picker':
          void invoke('open_tail_picker_from_menu');
          break;
        case 'feed-treat':
          void invoke('start_treat_feed_from_menu', {
            flavor: normalizeTreatFlavor(settings.treatFlavor),
          }).catch(() => {});
          break;
        case 'restart-admin':
          if (adminStatus.supported && !adminStatus.elevated) {
            closeMenu();
            void invoke('restart_as_admin').catch(() => {});
          }
          break;
        case 'mac-input-diag':
          if (adminStatus.macInputDiag) {
            closeMenu();
            void invoke('diagnose_macos_input').catch(() => {});
          }
          break;
        case 'wayland-input-hint':
          if (adminStatus.linuxWaylandInputHint) {
            const cmd = 'sudo usermod -aG input "$USER"';
            const copyPromise = navigator.clipboard?.writeText
              ? navigator.clipboard.writeText(cmd)
              : Promise.resolve().then(() => {
                  const ta = document.createElement('textarea');
                  ta.value = cmd;
                  ta.style.position = 'fixed';
                  ta.style.opacity = '0';
                  document.body.appendChild(ta);
                  ta.select();
                  document.execCommand('copy');
                  document.body.removeChild(ta);
                });
            void copyPromise.then(() => {
              if (macInputDiagLabelEl) {
                macInputDiagLabelEl.textContent = `✓ ${t('menu.copied_hint')} (${cmd})`;
                window.setTimeout(() => {
                  if (macInputDiagLabelEl && adminStatus.linuxWaylandInputHint) {
                    macInputDiagLabelEl.textContent = t('menu.wayland_input_hint');
                  }
                }, 2600);
              }
            }).catch(() => {});
          }
          break;
        case 'desktop-shortcut':
          void createDesktopShortcut();
          break;
        case 'reset-pos':
          void invoke('reset_position');
          closeMenu();
          break;
        case 'check-update':
          void triggerManualUpdateCheck();
          break;
        case 'open-guide':
          openOnboardingGuide(0);
          break;
        case 'open-whats-new':
          openWhatsNew('current');
          break;
        case 'quit':
          void invoke('quit_app');
          break;
      }
    });
  });

  if (langSelectEl) {
    langSelectEl.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ language: normalizeLanguageSetting(langSelectEl.value) });
      });
    });
  }

  document.querySelectorAll<HTMLSelectElement>('[data-obs-eye-anchor-select]').forEach((sel) => {
    sel.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ obsEyeAnchor: normalizeObsEyeAnchor(sel.value) });
      });
    });
  });

  if (displaySelectEl) {
    displaySelectEl.addEventListener('change', () => {
      syncDisplaySelectTooltip();
      const nextId = displaySelectEl.value || null;
      void initReadyPromise.then(() =>
        invoke<DisplaySelectorState>('select_display_from_menu', { displayId: nextId })
          .then((next) => {
            displaySelectorState = next;
            syncDisplaySelectorUI();
          })
          .catch(() => {}),
      );
    });
  }

  const commitNameTagInput = (immediate: boolean) => {
    if (!nameTagInputEl) return;
    if (nameTagClearBtnEl) {
      nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
    }
    if (nameTagDebounceTimer !== null) {
      window.clearTimeout(nameTagDebounceTimer);
      nameTagDebounceTimer = null;
    }
    const flush = () => {
      nameTagDebounceTimer = null;
      const curId = (settings.catBreed || 'black').trim();
      if (curId === 'dafeiyu') return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      const clean = sanitizeTagName(nameTagInputEl.value);
      if (clean === curEntry.name) {
        return;
      }
      const curCollar =
        settings.collarColor === 'red' ||
        settings.collarColor === 'blue' ||
        settings.collarColor === 'pink' ||
        settings.collarColor === 'green'
          ? settings.collarColor
          : 'none';
      const nextTags: CatNameTagMap = {
        ...(settings.catNameTags ?? {}),
        [curId]: { ...curEntry, name: clean },
      };
      const patch: Partial<AppSettings> = { catNameTags: nextTags };
      if (clean.length > 0 && curCollar === 'none') {
        patch.collarColor = 'red';
      }
      void initReadyPromise.then(() => applySettingsPatch(patch));
    };
    if (immediate) {
      flush();
    } else {
      nameTagDebounceTimer = window.setTimeout(flush, 150);
    }
  };

  nameTagSwitch?.addEventListener('change', () => {
    const hidden = !nameTagSwitch.checked;
    void initReadyPromise.then(() => {
      const id = settings.catBreed || 'black';
      const cat = catList.find((c) => c.id === id);
      const entry = resolveCatNameTagEntry(id, settings.catNameTags, cat?.name, cat?.builtin !== false);
      return applySettingsPatch({
        catNameTags: { ...settings.catNameTags, [id]: { ...entry, hidden } },
      });
    });
  });

  if (nameTagInputEl) {
    nameTagInputEl.addEventListener('compositionstart', () => {
      nameTagComposing = true;
    });
    nameTagInputEl.addEventListener('compositionend', () => {
      nameTagComposing = false;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('input', () => {
      if (nameTagComposing) {
        if (nameTagClearBtnEl) {
          nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
        }
        return;
      }
      commitNameTagInput(false);
    });
    nameTagInputEl.addEventListener('blur', () => {
      if (nameTagComposing) return;
      const clean = sanitizeTagName(nameTagInputEl.value);
      nameTagInputEl.value = clean;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !nameTagComposing) {
        e.preventDefault();
        const clean = sanitizeTagName(nameTagInputEl.value);
        nameTagInputEl.value = clean;
        commitNameTagInput(true);
        nameTagInputEl.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        if (!e.isComposing && !nameTagComposing) {
          nameTagInputEl.blur();
        }
      }
    });
  }

  if (nameTagClearBtnEl) {
    nameTagClearBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      nameTagComposing = false;
      if (nameTagInputEl) {
        nameTagInputEl.value = '';
      }
      const curId = (settings.catBreed || 'black').trim();
      if (curId === 'dafeiyu') return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      void initReadyPromise.then(() =>
        applySettingsPatch({
          catNameTags: {
            ...(settings.catNameTags ?? {}),
            [curId]: { ...curEntry, name: '' },
          },
        }),
      );
    });
  }

  inTauri = true;
  try {
    const [
      loadedSettings,
      loadedCats,
      ver,
      cachedUpd,
      resolvedLoc,
      loadedAdmin,
      loadedRuntime,
      loadedDisplays,
      loadedPendingWhatsNew,
    ] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<string>('get_app_version'),
      invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
      invoke<string>('get_resolved_locale').catch(() => ''),
      invoke<AdminStatus>('get_admin_status').catch(() => ({ supported: false, elevated: false })),
      invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(() => ({
        visible: true,
        pausedGuard: false,
      })),
      invoke<DisplaySelectorState>('get_display_selector_state').catch(() => ({
        supported: false,
        selectedId: null,
        displays: [],
      })),
      invoke<PendingWhatsNewPayload | null>('get_pending_whats_new').catch(() => null),
    ]);
    settings = { ...loadedSettings };
    adminStatus = loadedAdmin;
    petRuntimeStatus = loadedRuntime;
    displaySelectorState = loadedDisplays;
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      baseCatList = loadedCats;
      catList = withPlazaCats(baseCatList);
    }
    if (ver) {
      currentAppVersion = ver;
    }
    if (cachedUpd) {
      cachedUpdateInfo = cachedUpd;
    }
    if (resolvedLoc) {
      resolvedBackendLocale = resolvedLoc;
    }
    if (loadedPendingWhatsNew && typeof loadedPendingWhatsNew.version === 'string') {
      pendingWhatsNewNotes = loadedPendingWhatsNew;
    }
    const liveParams = new URLSearchParams(window.location.search);
    const liveGuide = liveParams.get('guide');
    if (liveGuide === '1') previewGuideMode = 'show';
    else if (liveGuide === '0') previewGuideMode = 'hide';
    const liveWhatsNew = liveParams.get('whatsnew');
    if (liveWhatsNew === '1') previewWhatsNewMode = 'show';
    else if (liveWhatsNew === '0') previewWhatsNewMode = 'hide';
  } catch (err) {
    inTauri = false;
    console.warn('Running menu outside Tauri IPC:', err);
    // Allow static browser layout verification via ?lang=en-US&tab=system&obs=1&tail=custom
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang) {
      settings.language = qLang;
      setActiveLocale(settings.language, resolvedBackendLocale);
    }
    if (params.get('obs') === '1') settings.obsEnabled = true;
    if (params.get('live') === '1') settings.liveCaptureEnabled = true;
    if (params.get('mcp') === '0') settings.mcpEnabled = false;
    const qTail = params.get('tail');
    if (qTail === 'smart' || qTail === 'custom' || qTail === 'edge' || qTail === 'off') {
      settings.tailKeyMode = qTail;
    }
    const qBreed = params.get('breed');
    if (qBreed) settings.catBreed = qBreed;
    const qCollar = params.get('collar');
    if (
      qCollar === 'none' ||
      qCollar === 'red' ||
      qCollar === 'blue' ||
      qCollar === 'pink' ||
      qCollar === 'green'
    ) {
      settings.collarColor = qCollar;
    }
    const qNameTag = params.get('nametag');
    const qTagMat = params.get('tagmat');
    if (qNameTag !== null || isNameTagMaterial(qTagMat)) {
      const targetId = (settings.catBreed || 'black').trim();
      const baseEntry = resolveCatNameTagEntry(targetId, settings.catNameTags);
      const nextName = qNameTag !== null ? sanitizeTagName(qNameTag) : baseEntry.name;
      const nextMat = isNameTagMaterial(qTagMat) ? qTagMat : baseEntry.material;
      settings.catNameTags = {
        ...(settings.catNameTags ?? {}),
        [targetId]: { name: nextName, material: nextMat },
      };
      if (nextName && settings.collarColor === 'none') {
        settings.collarColor = 'red';
      }
    }
    const qTab = params.get('tab');
    if (qTab === 'appearance' || qTab === 'moyu' || qTab === 'interact' || qTab === 'system') {
      activeTab = qTab;
    }
    const qGuide = params.get('guide');
    if (qGuide === '1') previewGuideMode = 'show';
    else if (qGuide === '0') previewGuideMode = 'hide';
    const qWhatsNew = params.get('whatsnew');
    if (qWhatsNew === '1') previewWhatsNewMode = 'show';
    else if (qWhatsNew === '0') previewWhatsNewMode = 'hide';
    const qStep = Number(params.get('step'));
    if (Number.isInteger(qStep) && qStep >= 0 && qStep <= 3) {
      previewGuideStep = qStep;
    }
    if (!moyuSnap) {
      moyuSnap = {
        settings: {
          ...DEFAULT_MOYU_SETTINGS,
          annualSalaryCents: 24_000_000,
        },
        mode: 'fishing_manual',
        isFishing: true,
        bossConcealed: false,
        date: '2026-12-03',
        inPaidWindow: true,
        workSeconds: 18_400,
        fishSeconds: 5_790,
        accruedSeconds: 24_190,
        dailyStandardSeconds: 28_800,
        unloggedSeconds: 0,
        scheduledPaidSecondsTotal: 28_800,
        scheduleMismatchSeconds: 0,
        dailySalaryCents: 91_954,
        earnedTotalCents: 89_730,
        workEarnedCents: 68_250,
        fishEarnedCents: 21_480,
        perSecondMicroYuan: 31_928,
        fishRatioPct: 23.9,
        progressWorkPct: 63.9,
        progressFishPct: 20.1,
        rankId: 'wellness',
        rankTitle: 'Wellness',
        toggleHotkeyStatus: 'active',
        bossHotkeyStatus: 'active',
        ratePendingNextDay: false,
      };
    }
    if (params.get('muted') === '1') settings.soundMuted = true;
    const qVol = params.get('vol');
    if (qVol !== null && Number.isFinite(Number(qVol))) {
      settings.soundVolume = normalizeVolume(Number(qVol));
    }
    if (params.get('collapsed') === '1') breedCollapsed = true;
    if (params.get('admin') === '1') adminStatus = { supported: true, elevated: false };
    const qFed = params.get('fed');
    if (qFed !== null && Number.isFinite(Number(qFed))) {
      settings.treatFedCount = Math.max(0, Math.floor(Number(qFed)));
    }
    // Populate all 9 built-in characters (+ optional ?custom=N for multi-skin layout verification outside Tauri)
    baseCatList = [
      ...DEFAULT_BUILTIN_CATS.slice(0, 2),
      { ...DEFAULT_BUILTIN_CATS[0], id: 'orange-tabby', name: '大橘猫', emoji: '🍊', furColor: '#e89844', accentColor: '#ff9f43', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'calico', name: '三花猫', emoji: '🌸', furColor: '#fbf7f0', accentColor: '#ff7eb3', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'tuxedo', name: '奶牛猫', emoji: '🐄', furColor: '#1a1b1f', accentColor: '#d0d7de', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'siamese', name: '暹罗猫', emoji: '☕', furColor: '#eee5d8', accentColor: '#c9a679', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'british-blue', name: '英短蓝猫', emoji: '🐾', furColor: '#768292', accentColor: '#f0b34c', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'capybara', name: '卡皮巴拉', emoji: '🍊', furColor: '#a67b51', accentColor: '#f59428', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'caodiniu', name: '草地牛', emoji: '🐮', furColor: '#f6f4f0', accentColor: '#76c43e', builtin: true },
    ];
    const customN = Math.max(0, Math.min(24, Number(params.get('custom') || '0') || 0));
    for (let i = 1; i <= customN; i++) {
      baseCatList.push({
        ...DEFAULT_BUILTIN_CATS[0],
        id: `custom-pet-${i}`,
        name: `定制萌宠 ${i}`,
        emoji: i % 2 === 0 ? '🦊' : '🐯',
        furColor: i % 3 === 0 ? '#7ec8e3' : i % 3 === 1 ? '#f4a261' : '#e76f51',
        accentColor: '#c8f538',
        builtin: false,
      });
    }
    catList = withPlazaCats(baseCatList);
  }
  await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
  if (inTauri) {
    moyuSnap = await invoke<MoyuSnapshot>('get_moyu_state').catch(() => null);
    const fishingRaw = await invoke<FishingSnapshot | null>('get_fishing_state').catch(() => null);
    applyFishingSnapshot(fishingRaw);
  }
  onLocaleLoaded(() => {
    syncUI();
    renderMoyuUI();
    renderFooterUpdateState();
    renderWhatsNewUI();
  });
  syncUI();
  renderMoyuUI();
  renderFooterUpdateState();
  switchTab(activeTab);
  const pendingTab = await applyPendingMenuTab();
  resolveInitReady();

  if (previewGuideMode === 'show') {
    openOnboardingGuide(previewGuideStep);
  } else if (previewWhatsNewMode === 'show') {
    openWhatsNew('current');
  } else if (
    !pendingTab &&
    previewGuideMode === 'auto' &&
    inTauri &&
    !settings.onboardingSeen &&
    !onboardingDismissedThisSession
  ) {
    openOnboardingGuide(0);
  } else if (
    previewWhatsNewMode === 'auto' &&
    inTauri &&
    shouldShowWhatsNew({
      currentVersion: currentAppVersion,
      lastSeenVersion: settings.lastSeenVersion,
      onboardingSeen: Boolean(settings.onboardingSeen),
      hasPendingTab: Boolean(pendingTab),
      dismissedThisSession: whatsNewDismissedThisSession,
    })
  ) {
    openWhatsNew('current');
  }

  btnWhatsNewCloseEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeWhatsNew(true);
  });

  btnWhatsNewConfirmEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeWhatsNew(true);
  });

  btnWhatsNewActionEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const targetTab = activeWhatsNewQuickAction?.tab;
    closeWhatsNew(true, targetTab);
  });

  btnWhatsNewTabCurrentEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    whatsNewTab = 'current';
    renderWhatsNewUI();
    if (whatsNewScrollEl) whatsNewScrollEl.scrollTop = 0;
  });

  btnWhatsNewTabHistoryEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    whatsNewTab = 'history';
    renderWhatsNewUI();
    if (whatsNewScrollEl) whatsNewScrollEl.scrollTop = 0;
  });

  guideDotsEl?.addEventListener('click', (e) => {
    const dot = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-guidestep]');
    if (!dot) return;
    const step = Number(dot.dataset.guidestep);
    if (Number.isInteger(step) && step >= 0 && step <= 3) {
      openOnboardingGuide(step);
    }
  });

  btnGuideSkipEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeOnboardingGuide(true);
  });

  btnGuidePrevEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onboardingStep > 0) {
      openOnboardingGuide(onboardingStep - 1);
    }
  });

  btnGuideNextEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onboardingStep < 3) {
      openOnboardingGuide(onboardingStep + 1);
    } else {
      closeOnboardingGuide(true);
    }
  });

  btnGuideMoyuEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeOnboardingGuide(true, true);
  });

  btnGuideTryEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onboardingStep === 0) {
      guideTriedStep1 = true;
      renderOnboardingUI();
      if (guideTriedStep1Timer !== null) window.clearTimeout(guideTriedStep1Timer);
      guideTriedStep1Timer = window.setTimeout(() => {
        guideTriedStep1 = false;
        guideTriedStep1Timer = null;
        if (onboardingOpen && onboardingStep === 0) {
          renderOnboardingUI();
        }
      }, 1800);
      if (inTauri) {
        void invoke('trigger_pet_emotion', { emotion: 'happy' }).catch(() => {});
      }
    } else if (onboardingStep === 1) {
      if (inTauri) {
        void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'onboarding' })
          .then((snap) => {
            moyuSnap = snap;
            renderMoyuUI();
            renderOnboardingUI();
          })
          .catch(() => {});
      } else if (moyuSnap) {
        moyuSnap = {
          ...moyuSnap,
          isFishing: !moyuSnap.isFishing,
          mode: !moyuSnap.isFishing ? 'fishing_manual' : 'working',
        };
        renderMoyuUI();
        renderOnboardingUI();
      }
    }
  });

  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.addEventListener('click', (e) => {
      e.stopPropagation();
      breedCollapsed = !breedCollapsed;
      saveBreedCollapsed(breedCollapsed);
      if (!breedCollapsed) {
        shouldScrollActiveBreed = true;
      }
      renderBreedPills();
    });
  }

  if (inTauri) {
    const [isWin7, hkStatus] = await Promise.all([
      invoke<boolean>('is_win7_ulw_mode').catch(() => false),
      invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
    ]);
    if (hkStatus === 'conflict' || hkStatus === 'disabled' || hkStatus === 'active') {
      pauseHotkeyStatus = hkStatus;
    }
    if (isWin7) {
      document.documentElement.classList.add('win7-ulw-mode');
    }
    syncUI();
    if (isMacPlatform()) {
      await listen<boolean>('kuro-trackpad-unavailable', (ev) => {
        padUnavailable = ev.payload;
        syncUI();
      });
      padUnavailable = await invoke<boolean>('trackpad_unavailable').catch(() => false);
      syncUI();
    }
  }

  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeMenu());

  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingMoyuHotkey = null;
      recordingPauseHotkey = !recordingPauseHotkey;
      renderPauseHotkeyUI();
      renderMoyuHotkeysUI();
    });
  }

  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingPauseHotkey = false;
      pauseHotkeyStatus = 'disabled';
      void applySettingsPatch({ pauseHotkey: '' });
      renderPauseHotkeyUI();
    });
  }

  // Moyu Dashboard & Schedule & Props wiring
  btnMoyuMenuToggleEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'menu' })
      .then((snap) => {
        moyuSnap = snap;
        renderMoyuUI();
      })
      .catch(() => {});
  });

  btnMoyuMenuBossEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke<MoyuSnapshot>('trigger_moyu_boss_key')
      .then((snap) => {
        moyuSnap = snap;
        renderMoyuUI();
      })
      .catch(() => {});
  });

  btnMoyuMenuReportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke('open_moyu_report_from_menu', { period: 'day' }).catch(() => {});
    closeMenu();
  });

  btnMoyuMenuWeekReportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke('open_moyu_report_from_menu', { period: 'week' }).catch(() => {});
    closeMenu();
  });

  btnMoyuMenuMonthReportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke('open_moyu_report_from_menu', { period: 'month' }).catch(() => {});
    closeMenu();
  });

  btnMoyuMenuWellnessBreakEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke('trigger_wellness_break_from_menu', { action: 'start_break' }).catch(() => {});
    closeMenu();
  });

  window.setInterval(() => {
    if (activeTab === 'moyu' && moyuSnap) {
      renderMoyuCountdownAndAnchor();
    }
  }, 1000);

  const bindMoyuDirtyInput = (el: HTMLInputElement | null) => {
    if (!el) return;
    el.addEventListener('input', () => {
      moyuScheduleDirty = true;
      updateMoyuRatePreview();
    });
    el.addEventListener('change', () => {
      moyuScheduleDirty = true;
      updateMoyuRatePreview();
    });
  };
  [
    moyuAnnualSalaryEl,
    moyuMonthlyDaysEl,
    moyuDailyHoursEl,
    moyuWorkStartEl,
    moyuWorkEndEl,
    moyuLunchStartEl,
    moyuLunchEndEl,
    moyuPaydayDayEl,
    moyuAutoIdleMinsEl,
    moyuMilestoneYuanEl,
  ].forEach(bindMoyuDirtyInput);

  swMoyuLunchEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    moyuDraftLunchEnabled = !moyuDraftLunchEnabled;
    moyuScheduleDirty = true;
    setToggleSwitch('sw-moyu-lunch', moyuDraftLunchEnabled);
    if (moyuLunchRowEl) moyuLunchRowEl.classList.toggle('hidden', !moyuDraftLunchEnabled);
  });

  btnMoyuSaveScheduleEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const draft = collectMoyuScheduleDraft();
    const applyToday = Boolean(chkMoyuApplyTodayEl?.checked);
    moyuScheduleDirty = false;
    void patchMoyuSettings(draft, applyToday).then(() => {
      if (chkMoyuApplyTodayEl) chkMoyuApplyTodayEl.checked = false;
      if (btnMoyuSaveScheduleEl) {
        btnMoyuSaveScheduleEl.textContent = t('moyu.btn_saved');
        if (moyuSaveFeedbackTimer !== null) {
          window.clearTimeout(moyuSaveFeedbackTimer);
        }
        moyuSaveFeedbackTimer = window.setTimeout(() => {
          btnMoyuSaveScheduleEl.textContent = t('moyu.btn_save_settings');
          moyuSaveFeedbackTimer = null;
        }, 1600);
      }
    });
  });

  const bindMoyuInstantToggle = (el: HTMLButtonElement | null, key: keyof MoyuSettings) => {
    el?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!moyuSnap) return;
      const cur = Boolean(moyuSnap.settings[key]);
      void patchMoyuSettings({ [key]: !cur } as Partial<MoyuSettings>, false);
    });
  };
  bindMoyuInstantToggle(swMoyuOffworkCelebrateEl, 'offWorkCelebrationEnabled');
  bindMoyuInstantToggle(swMoyuHudEl, 'hudVisible');
  bindMoyuInstantToggle(swMoyuMaskEl, 'propSleepMask');
  bindMoyuInstantToggle(swMoyuCoffeeEl, 'propCoffeeCup');
  bindMoyuInstantToggle(swMoyuTodoEl, 'propTodoStand');
  bindMoyuInstantToggle(swMoyuCollarEl, 'propCollarTagSync');
  bindMoyuInstantToggle(swMoyuTrayFishEl, 'trayFishIconEnabled');
  bindMoyuInstantToggle(swMoyuSfxEl, 'sfxEnabled');
  bindMoyuInstantToggle(swMoyuSfxMilestoneEl, 'sfxMilestoneEnabled');
  bindMoyuInstantToggle(swMoyuAutoIdleEl, 'autoIdleEnabled');
  bindMoyuInstantToggle(swMoyuWellnessEl, 'wellnessEnabled');

  document.querySelectorAll<HTMLButtonElement>('[data-piggystyle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const style = normalizePiggyBankStyle(btn.dataset.piggystyle);
      void patchMoyuSettings({ piggyBankStyle: style, hudVisible: true }, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-piggyscreen]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const screenMode = normalizePiggyScreenMode(btn.dataset.piggyscreen);
      void patchMoyuSettings({ piggyScreenMode: screenMode, hudVisible: true }, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-coffeestyle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const style = normalizeCoffeeCupStyle(btn.dataset.coffeestyle);
      void patchMoyuSettings({ coffeeCupStyle: style, propCoffeeCup: true }, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-maskstyle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const style = normalizeSleepMaskStyle(btn.dataset.maskstyle);
      void patchMoyuSettings({ sleepMaskStyle: style, propSleepMask: true }, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-todostyle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const style = normalizeTodoStandStyle(btn.dataset.todostyle);
      void patchMoyuSettings({ todoStandStyle: style, propTodoStand: true }, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-priceanchor]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const anchorId = normalizePriceAnchorId(btn.dataset.priceanchor);
      void patchMoyuSettings({ priceAnchorId: anchorId }, false);
    });
  });

  const commitCustomAnchor = () => {
    const cleanName = (moyuCustomAnchorNameEl?.value || '').trim().slice(0, 16) || '心愿单';
    const price = Math.max(1, Math.min(100_000, Math.round(Number(moyuCustomAnchorPriceEl?.value || '35') || 35)));
    void patchMoyuSettings(
      { priceAnchorId: 'custom', customAnchorName: cleanName, customAnchorPriceYuan: price },
      false,
    );
  };
  moyuCustomAnchorNameEl?.addEventListener('change', commitCustomAnchor);
  moyuCustomAnchorPriceEl?.addEventListener('change', commitCustomAnchor);

  const commitWellnessDurations = () => {
    const interval = Math.max(15, Math.min(120, Math.round(Number(moyuWellnessIntervalEl?.value || '45') || 45)));
    const brk = Math.max(1, Math.min(15, Math.round(Number(moyuWellnessBreakEl?.value || '5') || 5)));
    void patchMoyuSettings(
      { wellnessIntervalMinutes: interval, wellnessBreakMinutes: brk },
      false,
    );
  };
  moyuWellnessIntervalEl?.addEventListener('change', commitWellnessDurations);
  moyuWellnessBreakEl?.addEventListener('change', commitWellnessDurations);

  btnMoyuToggleHotkeyEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    recordingPauseHotkey = false;
    recordingMoyuHotkey = recordingMoyuHotkey === 'toggle' ? null : 'toggle';
    renderPauseHotkeyUI();
    renderMoyuHotkeysUI();
  });

  btnMoyuToggleHotkeyClearEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    recordingMoyuHotkey = null;
    void patchMoyuSettings({ toggleHotkey: '' }, false);
  });

  btnMoyuBossHotkeyEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    recordingPauseHotkey = false;
    recordingMoyuHotkey = recordingMoyuHotkey === 'boss' ? null : 'boss';
    renderPauseHotkeyUI();
    renderMoyuHotkeysUI();
  });

  btnMoyuBossHotkeyClearEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    recordingMoyuHotkey = null;
    void patchMoyuSettings({ bossHotkey: '' }, false);
  });

  btnMoyuResetTodayEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!moyuResetArmed) {
      moyuResetArmed = true;
      btnMoyuResetTodayEl.textContent = t('moyu.btn_reset_confirm');
      btnMoyuResetTodayEl.classList.add('armed');
      if (moyuResetTimer !== null) window.clearTimeout(moyuResetTimer);
      moyuResetTimer = window.setTimeout(() => {
        moyuResetArmed = false;
        btnMoyuResetTodayEl.textContent = t('moyu.btn_reset_today');
        btnMoyuResetTodayEl.classList.remove('armed');
        moyuResetTimer = null;
      }, 2800);
      return;
    }
    if (moyuResetTimer !== null) {
      window.clearTimeout(moyuResetTimer);
      moyuResetTimer = null;
    }
    moyuResetArmed = false;
    btnMoyuResetTodayEl.classList.remove('armed');
    void invoke<MoyuSnapshot>('reset_moyu_today')
      .then((snap) => {
        moyuSnap = snap;
        renderMoyuUI();
      })
      .catch(() => {});
  });

  window.addEventListener('blur', () => {
    if (recordingPauseHotkey || recordingMoyuHotkey) {
      recordingPauseHotkey = false;
      recordingMoyuHotkey = null;
      renderPauseHotkeyUI();
      renderMoyuHotkeysUI();
    }
  });

  // Disable the browser's default right-click menu on the menu page
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  window.addEventListener('click', (e) => {
    if (
      recordingPauseHotkey &&
      e.target instanceof Node &&
      !btnPauseHotkeyEl?.contains(e.target) &&
      !btnPauseHotkeyClearEl?.contains(e.target)
    ) {
      recordingPauseHotkey = false;
      renderPauseHotkeyUI();
    }
    if (
      recordingMoyuHotkey &&
      e.target instanceof Node &&
      !btnMoyuToggleHotkeyEl?.contains(e.target) &&
      !btnMoyuToggleHotkeyClearEl?.contains(e.target) &&
      !btnMoyuBossHotkeyEl?.contains(e.target) &&
      !btnMoyuBossHotkeyClearEl?.contains(e.target)
    ) {
      recordingMoyuHotkey = null;
      renderMoyuHotkeysUI();
    }
  });

  // Cross-platform browser accelerator blocker (macOS WKWebView & Linux WebKitGTK lack Windows SetAreBrowserAcceleratorKeysEnabled)
  window.addEventListener(
    'keydown',
    (e) => {
      if (recordingPauseHotkey || recordingMoyuHotkey) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const isReload = e.key === 'F5' || (mod && k === 'r');
      const isBrowserChrome = mod && (k === 'p' || k === 'f' || k === 'g' || k === '+' || k === '-' || k === '=' || k === '0');
      const isHistoryNav = e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      if (isReload || isBrowserChrome || isHistoryNav) {
        e.preventDefault();
      }
    },
    true,
  );

  window.addEventListener('keydown', (e) => {
    if (recordingMoyuHotkey) {
      e.preventDefault();
      e.stopPropagation();
      const which = recordingMoyuHotkey;
      if (e.key === 'Escape') {
        recordingMoyuHotkey = null;
        renderMoyuHotkeysUI();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        recordingMoyuHotkey = null;
        void patchMoyuSettings(which === 'toggle' ? { toggleHotkey: '' } : { bossHotkey: '' }, false);
        return;
      }
      const combo = normalizeKeyboardEventToPauseHotkey(e);
      if (combo) {
        recordingMoyuHotkey = null;
        void patchMoyuSettings(which === 'toggle' ? { toggleHotkey: combo } : { bossHotkey: combo }, false);
      }
      return;
    }
    if (recordingPauseHotkey) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        recordingPauseHotkey = false;
        renderPauseHotkeyUI();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        recordingPauseHotkey = false;
        pauseHotkeyStatus = 'disabled';
        void applySettingsPatch({ pauseHotkey: '' });
        renderPauseHotkeyUI();
        return;
      }
      const combo = normalizeKeyboardEventToPauseHotkey(e);
      if (combo) {
        recordingPauseHotkey = false;
        void applySettingsPatch({ pauseHotkey: combo });
        renderPauseHotkeyUI();
      }
      return;
    }
    if (
      e.key === 'Escape' &&
      !e.isComposing &&
      !nameTagComposing &&
      document.activeElement !== nameTagInputEl
    ) {
      if (whatsNewOpen) {
        closeWhatsNew(true);
      } else if (onboardingOpen) {
        closeOnboardingGuide(true);
      } else {
        closeMenu();
      }
      return;
    }
    if (onboardingOpen && !e.isComposing && document.activeElement?.tagName !== 'INPUT') {
      if (e.key === 'ArrowRight' && onboardingStep < 3) {
        e.preventDefault();
        openOnboardingGuide(onboardingStep + 1);
      } else if (e.key === 'ArrowLeft' && onboardingStep > 0) {
        e.preventDefault();
        openOnboardingGuide(onboardingStep - 1);
      }
    }
  });

  if (scaleSliderEl) {
    scaleSliderEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    scaleSliderEl.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      updateScaleSliderVisual(nextScale);
      void invoke('preview_scale', { scale: nextScale }).catch(() => {});
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    scaleSliderEl.addEventListener('change', commitSliderScale);
    scaleSliderEl.addEventListener('pointerup', () => {
      sliderDragging = false;
    });
  }

  if (scaleValueEl) {
    scaleValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      sliderDragging = false;
      updateScaleSliderVisual(1.0);
      void applySettingsPatch({ scale: 1.0 });
    });
  }

  if (opacitySliderEl) {
    opacitySliderEl.addEventListener('pointerdown', () => {
      opacitySliderDragging = true;
    });
    opacitySliderEl.addEventListener('input', () => {
      opacitySliderDragging = true;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      updateOpacitySliderVisual(nextOpacity);
      void invoke('preview_opacity', { opacity: nextOpacity }).catch(() => {});
    });
    const commitSliderOpacity = () => {
      opacitySliderDragging = false;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      void applySettingsPatch({ opacity: nextOpacity });
    };
    opacitySliderEl.addEventListener('change', commitSliderOpacity);
    opacitySliderEl.addEventListener('pointerup', () => {
      opacitySliderDragging = false;
    });
  }

  if (opacityValueEl) {
    opacityValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      opacitySliderDragging = false;
      updateOpacitySliderVisual(1.0);
      void invoke('preview_opacity', { opacity: 1.0 }).catch(() => {});
      void applySettingsPatch({ opacity: 1.0 });
    });
  }

  if (volumeSliderEl) {
    volumeSliderEl.addEventListener('pointerdown', () => {
      volumeSliderDragging = true;
    });
    volumeSliderEl.addEventListener('input', () => {
      volumeSliderDragging = true;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      updateVolumeSliderVisual(nextVol, nextMuted);
      void invoke('preview_sound_volume', { volume: nextVol, muted: nextMuted }).catch(() => {});
    });
    const commitSliderVolume = () => {
      volumeSliderDragging = false;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
    };
    volumeSliderEl.addEventListener('change', commitSliderVolume);
    volumeSliderEl.addEventListener('pointerup', () => {
      volumeSliderDragging = false;
    });
  }

  if (volumeValueEl) {
    volumeValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      volumeSliderDragging = false;
      const curVol = normalizeVolume(settings.soundVolume);
      const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
      const nextVol = currentlyMuted ? (curVol <= 0.001 ? 1.0 : curVol) : 1.0;
      updateVolumeSliderVisual(nextVol, false);
      void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: false });
    });
  }

  if (!inTauri) return;

  await listen<AppSettings>('kuro-settings', (ev) => {
    const prevWinDisplayId = settings.windowsDisplayId ?? null;
    const prevMacDisplayId = settings.displayId ?? null;
    settings = { ...ev.payload };
    const nextWinDisplayId = settings.windowsDisplayId ?? null;
    const nextMacDisplayId = settings.displayId ?? null;
    syncUI();
    if (
      prevWinDisplayId !== nextWinDisplayId ||
      prevMacDisplayId !== nextMacDisplayId
    ) {
      void invoke<DisplaySelectorState>('get_display_selector_state')
        .then((next) => {
          displaySelectorState = next;
          syncDisplaySelectorUI();
        })
        .catch(() => {});
    }
  });

  await listen<boolean>('kuro-pet-visibility', (ev) => {
    petRuntimeStatus = { ...petRuntimeStatus, visible: Boolean(ev.payload) };
    syncPetRuntimeUI();
  });

  await listen<boolean>('kuro-pause-guard', (ev) => {
    const paused = Boolean(ev.payload);
    petRuntimeStatus = {
      ...petRuntimeStatus,
      pausedGuard: paused,
      visible: paused ? false : petRuntimeStatus.visible,
    };
    syncPetRuntimeUI();
  });

  await listen<string>('kuro-pause-hotkey-status', (ev) => {
    const st = ev.payload;
    if (st === 'active' || st === 'conflict' || st === 'disabled') {
      pauseHotkeyStatus = st;
      renderPauseHotkeyUI();
    }
  });

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      baseCatList = ev.payload;
      catList = withPlazaCats(baseCatList);
      syncUI();
    }
  });

  await listen<UpdateProgressEvent>('kuro-update-status', (ev) => {
    if (ev.payload.info) {
      cachedUpdateInfo = ev.payload.info;
    }
    if (ev.payload.stage === 'available' && cachedUpdateInfo?.hasUpdate) {
      updateBusy = false;
      renderFooterUpdateState();
    } else if (
      ev.payload.stage === 'downloading' ||
      ev.payload.stage === 'verifying' ||
      ev.payload.stage === 'installing'
    ) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
    } else if (ev.payload.stage === 'up_to_date' || ev.payload.stage === 'error') {
      updateBusy = false;
      renderFooterUpdateState();
    }
  });

  await listen<MoyuSnapshot>('kuro-moyu-state', (ev) => {
    if (ev.payload) {
      moyuSnap = ev.payload;
      renderMoyuUI();
    }
  });

  await listen<FishingSnapshot>('kuro-fishing-state', (ev) => {
    applyFishingSnapshot(ev.payload);
    syncFishingMenuUI();
  });

  await listen<{ active?: boolean; todayCups?: number }>('kuro-cafe-state', (ev) => {
    cafeActive = Boolean(ev.payload?.active);
    if (typeof ev.payload?.todayCups === 'number') {
      cafeTodayCups = ev.payload.todayCups;
    }
    syncFishingMenuUI();
  });

  await listen('kuro-menu-opened', async () => {
    try {
      const [
        latestSettings,
        latestCats,
        cachedUpd,
        resolvedLoc,
        hkStatus,
        latestRuntime,
        latestDisplays,
        latestMoyu,
        latestFishing,
      ] = await Promise.all([
        invoke<AppSettings>('get_settings'),
        invoke<CatSkinConfig[]>('get_cats'),
        invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
        invoke<string>('get_resolved_locale').catch(() => ''),
        invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
        invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(() => petRuntimeStatus),
        invoke<DisplaySelectorState>('get_display_selector_state').catch(
          () => displaySelectorState,
        ),
        invoke<MoyuSnapshot>('get_moyu_state').catch(() => moyuSnap),
        invoke<FishingSnapshot | null>('get_fishing_state').catch(() => null),
      ]);
      settings = { ...latestSettings };
      petRuntimeStatus = latestRuntime;
      displaySelectorState = latestDisplays;
      if (latestMoyu) moyuSnap = latestMoyu;
      applyFishingSnapshot(latestFishing);
      moyuScheduleDirty = false;
      moyuResetArmed = false;
      recordingMoyuHotkey = null;
      recordingPauseHotkey = false;
      nameTagComposing = false;
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      if (hkStatus === 'active' || hkStatus === 'conflict' || hkStatus === 'disabled') {
        pauseHotkeyStatus = hkStatus;
      }
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        baseCatList = latestCats;
        catList = withPlazaCats(baseCatList);
      }
      try {
        cafeActive = localStorage.getItem(CAFE_ACTIVE_STORAGE_KEY) === '1';
      } catch {
        // ignore storage errors
      }
      if (cachedUpd) {
        cachedUpdateInfo = cachedUpd;
      }
      if (resolvedLoc) {
        resolvedBackendLocale = resolvedLoc;
      }
      syncUI();
      renderMoyuUI();
      renderFooterUpdateState();
      const pendingTab = await applyPendingMenuTab();
      if (!pendingTab && !settings.onboardingSeen && !onboardingDismissedThisSession) {
        openOnboardingGuide(0);
      } else if (
        shouldShowWhatsNew({
          currentVersion: currentAppVersion,
          lastSeenVersion: settings.lastSeenVersion,
          onboardingSeen: Boolean(settings.onboardingSeen),
          hasPendingTab: Boolean(pendingTab),
          dismissedThisSession: whatsNewDismissedThisSession,
        })
      ) {
        openWhatsNew('current');
      }
      if (tabBodyEl) tabBodyEl.scrollTop = 0;
    } catch {}
  });
}

void bootstrap();
