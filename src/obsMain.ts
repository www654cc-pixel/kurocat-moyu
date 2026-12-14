import type { PadPoint } from './trackpad';
import {
  DEFAULT_TAIL_KEY_IDS,
  type KeyboardOrientation,
  type TailKeyMode,
} from './tailKeyTypes';
import { catAudio } from './audio';
import {
  AgentCompanionController,
  computeAgentBubbleAnchor,
  type AgentBubbleHeadwearTier,
  type AgentCompanionEvent,
} from './agentCompanion';
import { withPlazaCats, type PlazaCatSkin } from './plazaCats';
import { applyPetInteraction, type PetInteractionEvent } from './petInteraction';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import {
  buildNameTagConfigForCat,
  isNameTagMaterial,
  sanitizeTagName,
  type CatNameTagConfig,
  type CatNameTagMap,
  type NameTagMaterial,
} from './catNameTag';
import { isKeyboardLayoutId, normalizeKeyboardLayout, type KeyboardLayoutId } from './keyboardLayout';
import {
  mapScreenCursorToAnchoredRel,
  normalizeObsEyeAnchor,
  obsEyeAnchorCoords,
  parseObsEyeAnchor,
  type ObsEyeAnchor,
} from './obsEyeAnchor';
import {
  KNITTING_STORAGE_KEY,
  KNITTING_TARGET_SECONDS,
  loadKnittingPersisted,
  mergeKnittingPersisted,
  type KnittingPersistedState,
} from './knittingState';
import { onLocaleLoaded, setActiveLocale } from './i18n';
import type { CollarColorId, KuroCatEngine3D } from './catEngine3d';
import type { GamepadInputState } from './keyboard3d';
import type { AccessoryStage3D } from './wardrobeAccessories';

type ObsHeadphoneMode = 'auto' | 'on' | 'off';
type LiveChromaColor = 'blue' | 'green' | 'magenta';

const CHROMA_HEX_MAP: Record<LiveChromaColor, string> = {
  blue: '#0047ff',
  green: '#00b140',
  magenta: '#ff00ff',
};

function parseChromaColor(raw: string | null | undefined): LiveChromaColor | null {
  const norm = raw?.trim().toLowerCase();
  if (norm === 'blue' || norm === 'green' || norm === 'magenta') {
    return norm;
  }
  return null;
}

interface ObsAppSettings {
  scale?: number;
  showKeyBubbles?: boolean;
  catBreed?: string;
  laoWuHandover?: boolean;
  keyboardLayout?: KeyboardLayoutId;
  trackpadEnabled?: boolean;
  whiteKeyboard?: boolean;
  keyboardOrientation?: KeyboardOrientation;
  tailKeyMode?: TailKeyMode;
  tailKeyIds?: string[];
  collarColor?: CollarColorId;
  catNameTags?: CatNameTagMap;
  headphoneMode?: ObsHeadphoneMode;
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  gamepadMode?: 'auto' | 'off' | 'on';
  liveChromaColor?: LiveChromaColor;
  language?: string;
  obsEyeAnchor?: string;
}

type InputEvent =
  | { kind: 'keyDown'; vk: number; scan: number; repeat: boolean }
  | { kind: 'keyUp'; vk: number; scan: number }
  | { kind: 'trackpad'; points: PadPoint[] }
  | { kind: 'mouseDown'; button: string; point?: PadPoint }
  | { kind: 'mouseUp'; button: string }
  | { kind: 'mouseWheel'; delta: number }
  | { kind: 'mouseMove'; x: number; y: number; nx: number; ny: number }
  | { kind: 'privacyTyping' };

interface ObsStateSnapshot {
  settings?: ObsAppSettings;
  resolvedLocale?: string;
  cats?: CatSkinConfig[];
  privacy?: boolean;
  gameActive?: boolean;
  tabletActive?: boolean;
  gamepadActive?: boolean;
}

const canvas3d = document.getElementById('obs-canvas-3d') as HTMLCanvasElement;
const liveToolbarEl = document.getElementById('live-toolbar') as HTMLDivElement | null;
const liveCloseBtnEl = document.getElementById('live-close-btn') as HTMLButtonElement | null;
const liveSwatchButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('#live-toolbar [data-chroma]'),
);
const agentBubbleEl = document.getElementById('agent-bubble') as HTMLDivElement | null;

let engine3d: KuroCatEngine3D | null = null;
let obsWardrobeAcc3d: AccessoryStage3D | null = null;
let loading3d: Promise<void> | null = null;
let lastPadPoints: readonly PadPoint[] = [];
let active3d = false;
let displaySleeping = false;
let webglBlocked = false;
let privacyActive = false;
let gameActive = false;
let gpuEcoActive = false;
let tabletActive = false;
let gamepadActive = false;
let appliedObsCatId: string | null = null;
let appliedObsCatSkin: CatSkinConfig | null = null;

function applyObsPlazaAccessories(activeCat: CatSkinConfig | undefined): void {
  if (!obsWardrobeAcc3d) return;
  const acc = (activeCat as PlazaCatSkin | undefined)?.accessories ?? null;
  obsWardrobeAcc3d.apply(
    acc
      ? {
          headTop: acc.headTop ?? null,
          headTopColor: acc.headTopColor,
          headTopAccent: acc.headTopAccent,
          face: acc.face ?? null,
          neck: acc.neck ?? null,
          neckColor: acc.neckColor,
          neckAccent: acc.neckAccent,
        }
      : { headTop: null, face: null, neck: null },
  );
}

/** Plaza headwear tier for the OBS bubble anchor (the OBS window tracks no crown/santa state). */
function obsHeadwearTier(cat: CatSkinConfig | null | undefined): AgentBubbleHeadwearTier {
  const headId = (cat as PlazaCatSkin | null | undefined)?.accessories?.headTop ?? null;
  if (headId === 'witch-hat' || headId === 'chef-hat' || headId === 'halo') return 'tall';
  if (headId) return 'hat';
  return 'none';
}

function syncObsAgentBubbleLayout(): void {
  if (!agentBubbleEl) return;
  const peek = engine3d?.getPeekEdge() ?? 'none';
  agentBubbleEl.dataset.peek = peek;
  const stageH = Math.max(1, window.innerHeight);
  const breedId = overrideBreed || currentSettings.catBreed || 'black';
  const activeCat =
    catList.find((c) => c.id === breedId) ??
    catList.find((c) => c.id === 'black') ??
    catList[0];
  const anchor = computeAgentBubbleAnchor({
    stageHeight: stageH,
    peekEdge: peek,
    is3D: true,
    keyboardLayout: overrideLayout || normalizeKeyboardLayout(currentSettings.keyboardLayout),
    headphonesOn: computeObsHeadphonesOn(activeCat),
    catBreed: breedId,
    headwear: obsHeadwearTier(activeCat),
  });
  const visible =
    !agentBubbleEl.classList.contains('hidden') && obsAgentCompanion.getActiveSessionCount() > 0;
  const stackH = visible ? agentBubbleEl.offsetHeight : 0;
  const maxSafeBottom = Math.max(0, Math.floor(stageH - stackH - 6));
  const finalBottom = visible
    ? Math.min(anchor.desiredBottomPx, maxSafeBottom)
    : anchor.desiredBottomPx;
  agentBubbleEl.style.setProperty('--agent-bubble-bottom', `${finalBottom}px`);
}

const obsAgentCompanion = new AgentCompanionController({
  bubbleEl: agentBubbleEl,
  getTarget: () => engine3d,
  is3DTarget: () => true,
  allowSound: () => false,
  onLayoutChange: () => requestAnimationFrame(syncObsAgentBubbleLayout),
});
window.addEventListener('resize', () => requestAnimationFrame(syncObsAgentBubbleLayout));

// Mute audio inside OBS Browser Source and Live Companion Capture Window so sounds never double-play on stream
catAudio.setEnabled(false);
catAudio.setTypingSoundEnabled(false);

// Optional query overrides for streamers (e.g. /obs?collar=red&scale=1.15&bubbles=0&breed=ragdoll&layout=108&orient=viewer&bg=blue&anchor=bottom-left)
const params = new URLSearchParams(window.location.search);
const isLiveMode = params.get('live') === '1' || params.get('live') === 'true';
const isTauriRuntime = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
// #218: streamer eye-anchor overrides so a corner-placed overlay cat looks into the scene.
const overrideEyeAnchor: ObsEyeAnchor | null =
  parseObsEyeAnchor(params.get('anchor')) ??
  parseObsEyeAnchor(params.get('pos')) ??
  parseObsEyeAnchor(params.get('eyeAnchor'));
const overrideBg = parseChromaColor(params.get('bg'));
const overrideBreed = params.get('breed')?.trim() || null;
const overrideCollarRaw = params.get('collar')?.trim().toLowerCase() || null;
const overrideCollar: CollarColorId | null =
  overrideCollarRaw === 'none' ||
  overrideCollarRaw === 'red' ||
  overrideCollarRaw === 'blue' ||
  overrideCollarRaw === 'pink' ||
  overrideCollarRaw === 'green'
    ? overrideCollarRaw
    : null;
const overrideNameTagRaw = params.get('nametag');
const overrideNameTag: string | null =
  overrideNameTagRaw !== null ? sanitizeTagName(overrideNameTagRaw) : null;
const overrideLang: string | null = params.get('lang')?.trim() || null;
const overrideTagMatRaw = params.get('tagmat')?.trim().toLowerCase() || null;
const overrideTagMat: NameTagMaterial | null = isNameTagMaterial(overrideTagMatRaw)
  ? overrideTagMatRaw
  : null;
const overrideHeadphoneRaw = params.get('headphones')?.trim().toLowerCase() || null;
const overrideHeadphones: ObsHeadphoneMode | null =
  overrideHeadphoneRaw === 'auto' || overrideHeadphoneRaw === 'on' || overrideHeadphoneRaw === 'off'
    ? overrideHeadphoneRaw
    : null;
const overrideTabletRaw = params.get('tablet')?.trim().toLowerCase() || null;
const overrideTablet: 'auto' | 'mouse' | 'tablet' | null =
  overrideTabletRaw === 'auto' || overrideTabletRaw === 'mouse' || overrideTabletRaw === 'tablet'
    ? overrideTabletRaw
    : null;
const overrideGamepadRaw = params.get('gamepad')?.trim().toLowerCase() || null;
const overrideGamepad: 'auto' | 'off' | 'on' | null =
  overrideGamepadRaw === 'auto' || overrideGamepadRaw === 'off' || overrideGamepadRaw === 'on'
    ? overrideGamepadRaw
    : null;
const overrideLayoutRaw = params.get('layout');
const overrideLayout: KeyboardLayoutId | null = isKeyboardLayoutId(overrideLayoutRaw)
  ? overrideLayoutRaw
  : null;
const overrideOrient = params.get('orient') === 'viewer' ? 'viewer' : params.get('orient') === 'cat' ? 'cat' : null;
const overrideBubbles = params.has('bubbles') ? params.get('bubbles') !== '0' && params.get('bubbles') !== 'false' : null;
const rawScaleParam = params.get('scale');
const overrideScale =
  rawScaleParam !== null && Number.isFinite(Number(rawScaleParam))
    ? Math.max(0.2, Math.min(2.0, Number(rawScaleParam)))
    : null;

let activeChromaColor: LiveChromaColor = overrideBg ?? 'blue';
let hasLocalChromaOverride = overrideBg !== null;
let fullSettings: Record<string, unknown> | null = null;
let settingsPatchSeq = 0;
// Last global cursor position (screen-normalized), re-mapped through the active eye anchor (#218).
let lastObsMouseNX: number | null = null;
let lastObsMouseNY: number | null = null;

// Rest-time knitting state (shared localStorage with the pet window; hat=santa URL override for streamers)
let obsKnittingState: KnittingPersistedState = loadKnittingPersisted();
const overrideHat = params.get('hat')?.trim().toLowerCase() === 'santa' ? 'santa' : null;

function getEffectiveObsKnittingState(): KnittingPersistedState {
  if (overrideHat === 'santa') {
    return {
      ...obsKnittingState,
      totalSeconds: KNITTING_TARGET_SECONDS,
      santaHatUnlocked: true,
      wearSantaHat: true,
    };
  }
  return obsKnittingState;
}

function applyObsKnittingState(raw: unknown): void {
  obsKnittingState = mergeKnittingPersisted(obsKnittingState, raw);
  engine3d?.setKnittingState(getEffectiveObsKnittingState());
}

if (typeof BroadcastChannel !== 'undefined') {
  const knittingChannel = new BroadcastChannel('kurocat-knitting-v1');
  knittingChannel.onmessage = (ev) => {
    const msg = ev.data as { type?: string; state?: unknown } | null;
    if (msg?.type === 'set-state') {
      applyObsKnittingState(msg.state);
    }
  };
}
window.addEventListener('storage', (ev) => {
  if (ev.key === KNITTING_STORAGE_KEY && ev.newValue) {
    try {
      applyObsKnittingState(JSON.parse(ev.newValue));
    } catch {
      // ignore malformed payloads
    }
  }
});

let tauriInvokeFn: (<T>(cmd: string, args?: Record<string, unknown>) => Promise<T>) | null = null;
let tauriCloseFallbackFn: (() => Promise<void>) | null = null;
let resolveTauriInit!: () => void;
const tauriInitPromise = new Promise<void>((resolve) => {
  resolveTauriInit = resolve;
});

let catList: CatSkinConfig[] = withPlazaCats([...DEFAULT_BUILTIN_CATS]);
let resolvedObsLocale: string | null = null;
let currentSettings: ObsAppSettings = {
  scale: 1,
  showKeyBubbles: true,
  catBreed: 'black',
  keyboardLayout: '65',
  keyboardOrientation: 'cat',
  tailKeyMode: 'smart',
  tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
  collarColor: 'none',
  catNameTags: {},
  headphoneMode: 'off',
  tabletMode: 'auto',
  liveChromaColor: 'blue',
  language: 'auto',
};

function resolveActiveObsEyeAnchor(): ObsEyeAnchor {
  return overrideEyeAnchor ?? normalizeObsEyeAnchor(currentSettings.obsEyeAnchor);
}

function getActiveChromaHex(): string | null {
  if (isLiveMode) {
    return CHROMA_HEX_MAP[activeChromaColor];
  }
  if (overrideBg) {
    return CHROMA_HEX_MAP[overrideBg];
  }
  return null;
}

function syncChromaAppearance(): void {
  const chromaHex = getActiveChromaHex();
  const pageBg = chromaHex ?? 'transparent';
  document.documentElement.style.background = pageBg;
  document.body.style.background = pageBg;

  engine3d?.setChromaKeyBg(chromaHex);

  if (isLiveMode) {
    for (const btn of liveSwatchButtons) {
      const isActive = btn.dataset.chroma === activeChromaColor;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }
}

async function persistLiveChromaColor(nextColor: LiveChromaColor): Promise<void> {
  if (!isLiveMode || !isTauriRuntime) return;
  const seq = ++settingsPatchSeq;
  await tauriInitPromise;
  if (!tauriInvokeFn) return;
  try {
    let base = fullSettings;
    if (!base) {
      base = await tauriInvokeFn<Record<string, unknown>>('get_settings');
      fullSettings = { ...base };
    }
    const patchPayload = { ...base, liveChromaColor: nextColor };
    const updated = await tauriInvokeFn<ObsAppSettings & Record<string, unknown>>('update_settings', {
      patch: patchPayload,
    });
    if (seq !== settingsPatchSeq) return;
    if (updated && typeof updated === 'object') {
      fullSettings = { ...updated };
      currentSettings = { ...currentSettings, ...updated };
      const persistedColor = parseChromaColor(updated.liveChromaColor);
      if (persistedColor) {
        activeChromaColor = persistedColor;
      }
      applyState();
    }
  } catch (err) {
    console.warn('[MoyuBox Live] Failed to persist chroma color:', err);
  }
}

function setupLiveModeUI(): void {
  if (!isLiveMode) return;
  document.title = 'MoyuBox Live';
  document.body.classList.add('live-mode');
  liveToolbarEl?.classList.remove('hidden');

  window.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
  });

  for (const btn of liveSwatchButtons) {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const nextColor = parseChromaColor(btn.dataset.chroma);
      if (!nextColor) return;
      activeChromaColor = nextColor;
      hasLocalChromaOverride = true;
      currentSettings = { ...currentSettings, liveChromaColor: nextColor };
      syncChromaAppearance();
      btn.blur();
      if (isTauriRuntime) {
        void persistLiveChromaColor(nextColor);
      }
    });
  }

  liveCloseBtnEl?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    liveCloseBtnEl.blur();
    if (isTauriRuntime) {
      const doClose = () => {
        if (tauriInvokeFn) {
          void tauriInvokeFn('close_live_capture_window').catch(() => {
            void tauriCloseFallbackFn?.().catch(() => {});
          });
        } else {
          void tauriCloseFallbackFn?.().catch(() => {});
        }
      };
      if (tauriInvokeFn) {
        doClose();
      } else {
        void tauriInitPromise.then(doClose);
      }
    } else {
      window.close();
    }
  });
}

function computeObsHeadphonesOn(activeCat: CatSkinConfig | undefined): boolean {
  if (activeCat?.id === 'dafeiyu') return false;
  if ((activeCat as PlazaCatSkin | undefined)?.accessories?.headset === true) return true;
  const hm: ObsHeadphoneMode =
    overrideHeadphones ||
    (currentSettings.headphoneMode === 'auto' || currentSettings.headphoneMode === 'on'
      ? currentSettings.headphoneMode
      : 'off');
  if (hm === 'on') return true;
  if (hm === 'off') return false;
  return gameActive || gamepadActive;
}

function computeObsTabletOn(activeCat: CatSkinConfig | undefined): boolean {
  if (activeCat?.id === 'dafeiyu') return false;
  const tm =
    overrideTablet ||
    (currentSettings.tabletMode === 'mouse' || currentSettings.tabletMode === 'tablet'
      ? currentSettings.tabletMode
      : 'auto');
  if (tm === 'tablet') return true;
  if (tm === 'mouse') return false;
  return tabletActive;
}

function computeObsGamepadOn(activeCat: CatSkinConfig | undefined): boolean {
  if (activeCat?.id === 'dafeiyu') return false;
  const gm =
    overrideGamepad ||
    (currentSettings.gamepadMode === 'off' || currentSettings.gamepadMode === 'on'
      ? currentSettings.gamepadMode
      : 'auto');
  if (gm === 'on') return true;
  if (gm === 'off') return false;
  return gamepadActive;
}

function syncObs3D(
  activeCat: CatSkinConfig | undefined,
  collar: CollarColorId,
  nameTagCfg: CatNameTagConfig,
  layout: KeyboardLayoutId,
  orient: KeyboardOrientation,
  tailMode: TailKeyMode,
  tailIds: string[],
  showBubbles: boolean,
): void {
  if (engine3d) {
    engine3d.showKeyBubbles = showBubbles;
    engine3d.setRenderStyle('3d');
    if (activeCat && !engine3d.isHandoverActive()) engine3d.setCatSkin(activeCat);
    applyObsPlazaAccessories(activeCat);
    const hasPlazaNeck = Boolean((activeCat as PlazaCatSkin | undefined)?.accessories?.neck);
    engine3d.setCollar(activeCat?.id === 'dafeiyu' || hasPlazaNeck ? 'none' : collar);
    engine3d.setNameTag(nameTagCfg);
    engine3d.setHeadphones(computeObsHeadphonesOn(activeCat));
    engine3d.setTabletActive(computeObsTabletOn(activeCat));
    engine3d.setGamepadActive(computeObsGamepadOn(activeCat));
    if (!currentSettings.trackpadEnabled) lastPadPoints = [];
    engine3d.setTrackpad(currentSettings.trackpadEnabled === true);
    engine3d.onTrackpad(lastPadPoints);
    engine3d.setKeyboardConfig(layout, orient, currentSettings.whiteKeyboard === true);
    engine3d.setTailKeyConfig(tailMode, tailIds);
    engine3d.setRenderScale(overrideScale ?? 1.0);
    engine3d.setPrivacyMode(privacyActive);
    engine3d.setGameActive(gameActive || gpuEcoActive);
    engine3d.setScreenGazeAnchor(obsEyeAnchorCoords(resolveActiveObsEyeAnchor()));
    engine3d.setKnittingState(getEffectiveObsKnittingState());
    engine3d.setChromaKeyBg(getActiveChromaHex());
    if (!active3d) {
      canvas3d.classList.remove('hidden');
      engine3d.resize();
      if (!displaySleeping) {
        engine3d.start();
      }
      active3d = true;
    }
    return;
  }

  if (!loading3d && !webglBlocked) {
    loading3d = import('./catEngine3d')
      .then(({ KuroCatEngine3D }) => {
        const created = new KuroCatEngine3D(canvas3d, { embedded: false });
        engine3d = created;
        engine3d.setChromaKeyBg(getActiveChromaHex());
        window.addEventListener('resize', () => engine3d?.resize());
        void import('./wardrobeAccessories')
          .then((mod) => {
            if (engine3d !== created || obsWardrobeAcc3d) return;
            obsWardrobeAcc3d = new mod.AccessoryStage3D(created);
            applyState();
          })
          .catch(() => {});
        applyState();
      })
      .catch(() => {
        webglBlocked = true;
      })
      .finally(() => {
        loading3d = null;
      });
  }
}

function applyState(): void {
  const breedId = overrideBreed || currentSettings.catBreed || 'black';
  const activeCat = catList.find((c) => c.id === breedId) ?? catList[0];
  const layout: KeyboardLayoutId =
    overrideLayout || normalizeKeyboardLayout(currentSettings.keyboardLayout);
  const orient: KeyboardOrientation =
    overrideOrient || (currentSettings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat');
  const tailMode: TailKeyMode =
    currentSettings.tailKeyMode === 'custom' ||
    currentSettings.tailKeyMode === 'edge' ||
    currentSettings.tailKeyMode === 'off'
      ? currentSettings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(currentSettings.tailKeyIds)
    ? currentSettings.tailKeyIds
    : [...DEFAULT_TAIL_KEY_IDS];
  const showBubbles =
    overrideBubbles !== null ? overrideBubbles : currentSettings.showKeyBubbles !== false;
  const collar: CollarColorId =
    overrideCollar ||
    (currentSettings.collarColor === 'red' ||
    currentSettings.collarColor === 'blue' ||
    currentSettings.collarColor === 'pink' ||
    currentSettings.collarColor === 'green'
      ? currentSettings.collarColor
      : 'none');
  const resolvedTagCollar: CollarColorId =
    overrideNameTag && overrideCollar === null && collar === 'none' ? 'red' : collar;
  const tagLocale =
    overrideLang ||
    (currentSettings.language && currentSettings.language !== 'auto'
      ? currentSettings.language
      : resolvedObsLocale);
  setActiveLocale(overrideLang || currentSettings.language, resolvedObsLocale);
  engine3d?.syncPrivacyLabel();
  const nameTagCfg = buildNameTagConfigForCat({
    catId: activeCat?.id ?? breedId,
    customCatName: activeCat?.name,
    builtin: activeCat?.builtin !== false,
    collarColor: resolvedTagCollar,
    catNameTags: currentSettings.catNameTags,
    overrideName: overrideNameTag,
    overrideMaterial: overrideTagMat,
    locale: tagLocale,
  });

  syncChromaAppearance();
  const nextObsId = activeCat?.id || 'black';
  const prevObsId = appliedObsCatId;
  const prevObsSkin = appliedObsCatSkin;
  const obsBreedChanged = prevObsId !== null && prevObsId !== nextObsId;
  const allowObsHandover = currentSettings.laoWuHandover !== false && !privacyActive;

  if (!allowObsHandover || nextObsId === 'dafeiyu' || webglBlocked) {
    engine3d?.cancelHandover();
  } else if (
    obsBreedChanged &&
    active3d &&
    engine3d &&
    !engine3d.isContextLost() &&
    prevObsId !== 'dafeiyu' &&
    activeCat
  ) {
    engine3d.transitionToSkin(activeCat, prevObsSkin ?? undefined);
  }
  appliedObsCatId = nextObsId;
  appliedObsCatSkin = activeCat ? { ...activeCat } : null;

  if (lastObsMouseNX !== null && lastObsMouseNY !== null) {
    const anchoredRel = mapScreenCursorToAnchoredRel(
      lastObsMouseNX,
      lastObsMouseNY,
      obsEyeAnchorCoords(resolveActiveObsEyeAnchor()),
    );
    engine3d?.onWindowCursor(anchoredRel.relX, anchoredRel.relY, false);
  }
  syncObs3D(activeCat, resolvedTagCollar, nameTagCfg, layout, orient, tailMode, tailIds, showBubbles);
  requestAnimationFrame(syncObsAgentBubbleLayout);
}

function handleInput(p: InputEvent): void {
  if (
    displaySleeping &&
    p.kind !== 'keyUp' &&
    p.kind !== 'mouseUp' &&
    !(p.kind === 'trackpad' && p.points.length === 0)
  ) {
    return;
  }
  switch (p.kind) {
    case 'keyDown':
      obsAgentCompanion.notifyRealUserInput();
      engine3d?.onKeyDown(p.vk, p.repeat);
      break;
    case 'keyUp':
      engine3d?.onKeyUp(p.vk);
      break;
    case 'mouseMove': {
      lastObsMouseNX = p.nx;
      lastObsMouseNY = p.ny;
      if (engine3d) {
        engine3d.onGlobalMouseMove(p.nx, p.ny);
        const anchoredRel = mapScreenCursorToAnchoredRel(
          p.nx,
          p.ny,
          obsEyeAnchorCoords(resolveActiveObsEyeAnchor()),
        );
        engine3d.onWindowCursor(anchoredRel.relX, anchoredRel.relY, false);
      }
      break;
    }
    case 'trackpad':
      lastPadPoints = p.points;
      engine3d?.onTrackpad(p.points);
      break;
    case 'mouseDown':
      engine3d?.onMouseDown(p.button, p.point);
      break;
    case 'mouseUp':
      engine3d?.onMouseUp(p.button);
      break;
    case 'mouseWheel':
      engine3d?.onMouseWheel(p.delta);
      break;
    case 'privacyTyping':
      engine3d?.onPrivacyTyping();
      break;
  }
}

async function connectTauriLive(): Promise<void> {
  try {
    const [{ invoke }, { listen }, { getCurrentWindow }] = await Promise.all([
      import('@tauri-apps/api/core'),
      import('@tauri-apps/api/event'),
      import('@tauri-apps/api/window'),
    ]);

    const currentWin = getCurrentWindow();
    tauriInvokeFn = invoke;
    tauriCloseFallbackFn = () => currentWin.close();

    window.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest('button, .live-swatch, #live-close-btn')) return;
      ev.preventDefault();
      void currentWin.startDragging().catch(() => {});
    });

    const [
      loadedSettings,
      loadedCats,
      loadedGameActive,
      loadedTabletActive,
      loadedGamepadActive,
      loadedResolvedLocale,
      loadedDisplaySleeping,
    ] = await Promise.all([
      invoke<ObsAppSettings & Record<string, unknown>>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<boolean>('get_game_active').catch(() => false),
      invoke<boolean>('get_tablet_active').catch(() => false),
      invoke<boolean>('get_gamepad_active').catch(() => false),
      invoke<string>('get_resolved_locale').catch(() => null),
      invoke<boolean>('get_display_sleeping').catch(() => false),
    ]);

    if (typeof loadedResolvedLocale === 'string' && loadedResolvedLocale.trim()) {
      resolvedObsLocale = loadedResolvedLocale.trim();
    }

    if (loadedSettings && typeof loadedSettings === 'object') {
      fullSettings = { ...loadedSettings };
      currentSettings = { ...currentSettings, ...loadedSettings };
      if (settingsPatchSeq === 0 && !overrideBg) {
        const savedColor = parseChromaColor(loadedSettings.liveChromaColor);
        if (savedColor) {
          activeChromaColor = savedColor;
        }
      }
    }
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = withPlazaCats(loadedCats);
    }
    gameActive = Boolean(loadedGameActive);
    tabletActive = Boolean(loadedTabletActive);
    gamepadActive = Boolean(loadedGamepadActive);
    displaySleeping = Boolean(loadedDisplaySleeping);
    resolveTauriInit();
    applyState();

    await Promise.all([
      listen<InputEvent>('kuro-input', (ev) => {
        if (ev.payload) handleInput(ev.payload);
      }),
      listen<ObsAppSettings & Record<string, unknown>>('kuro-settings', (ev) => {
        if (!ev.payload || typeof ev.payload !== 'object') return;
        fullSettings = { ...ev.payload };
        currentSettings = { ...currentSettings, ...ev.payload };
        if (!overrideBg) {
          const nextColor = parseChromaColor(ev.payload.liveChromaColor);
          if (nextColor) {
            activeChromaColor = nextColor;
          }
        }
        applyState();
      }),
      listen<CatSkinConfig[]>('kuro-cats', (ev) => {
        if (Array.isArray(ev.payload) && ev.payload.length > 0) {
          catList = withPlazaCats(ev.payload);
          applyState();
        }
      }),
      listen<boolean>('kuro-display-sleep', (ev) => {
        displaySleeping = Boolean(ev.payload);
        if (displaySleeping) {
          engine3d?.stop();
        } else if (active3d) {
          engine3d?.start();
        }
      }),
      listen<boolean>('kuro-privacy', (ev) => {
        privacyActive = Boolean(ev.payload);
        engine3d?.setPrivacyMode(privacyActive);
        obsAgentCompanion.setPrivacyMode(privacyActive);
      }),
      listen<boolean | { active?: boolean; gpuEco?: boolean }>('kuro-game-active', (ev) => {
        const parsed = ev.payload;
        gameActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.active);
        gpuEcoActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.gpuEco) || gameActive;
        applyState();
      }),
      listen<boolean | { active?: boolean }>('kuro-tablet-active', (ev) => {
        const parsed = ev.payload;
        tabletActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.active);
        applyState();
      }),
      listen<GamepadInputState>('kuro-gamepad', (ev) => {
        const p = ev.payload;
        if (!p) return;
        const prev = gamepadActive;
        gamepadActive = Boolean(p.active);
        if (gamepadActive !== prev) applyState();
        const breedId = overrideBreed || currentSettings.catBreed || 'black';
        const activeCat = catList.find((c) => c.id === breedId) ?? catList[0];
        if (computeObsGamepadOn(activeCat)) {
          engine3d?.onGamepadState(p);
        }
      }),
      listen<AgentCompanionEvent>('kuro-agent-event', (ev) => {
        if (ev.payload) obsAgentCompanion.handleEvent(ev.payload);
      }),
      listen<PetInteractionEvent>('kuro-pet-interaction', (ev) => {
        if (!ev.payload || privacyActive) return;
        applyPetInteraction(engine3d, true, ev.payload);
      }),
    ]);
  } catch (err) {
    resolveTauriInit();
    console.warn('[MoyuBox Live] Failed to attach Tauri IPC:', err);
  }
}

function connectStream(): void {
  if (typeof EventSource === 'undefined') return;
  const obsToken =
    document
      .querySelector<HTMLMetaElement>('meta[name="kuro-obs-token"]')
      ?.content?.trim() ?? '';
  const eventsUrl = obsToken
    ? `/obs/events?token=${encodeURIComponent(obsToken)}`
    : '/obs/events';
  let es: EventSource;
  try {
    es = new EventSource(eventsUrl);
  } catch {
    return;
  }

  let reloadScheduled = false;
  es.addEventListener('error', () => {
    // In standalone browser preview (?live=1 without OBS HTTP backend), close quietly on fatal error
    if (isLiveMode && es.readyState === EventSource.CLOSED) {
      es.close();
      return;
    }
    // When MoyuBox restarts the OBS server with a fresh per-session token, EventSource transitions
    // to CLOSED on HTTP 403. Gently reload once so OBS Browser Source fetches the new token automatically.
    if (!isLiveMode && es.readyState === EventSource.CLOSED && !reloadScheduled) {
      reloadScheduled = true;
      const now = Date.now();
      let lastReload = 0;
      try {
        lastReload = Number(sessionStorage.getItem('moyubox_obs_token_reload') || '0');
      } catch {}
      const delayMs = now - lastReload < 5000 ? 5000 : 1500;
      window.setTimeout(() => {
        try {
          sessionStorage.setItem('moyubox_obs_token_reload', String(Date.now()));
        } catch {}
        window.location.reload();
      }, delayMs);
    }
  });

  es.addEventListener('state', (ev) => {
    try {
      const snap = JSON.parse((ev as MessageEvent).data) as ObsStateSnapshot;
      if (Array.isArray(snap.cats) && snap.cats.length > 0) {
        catList = withPlazaCats(snap.cats);
      }
      if (typeof snap.resolvedLocale === 'string' && snap.resolvedLocale.trim()) {
        resolvedObsLocale = snap.resolvedLocale.trim();
      }
      if (snap.settings) {
        currentSettings = { ...currentSettings, ...snap.settings };
        if (isLiveMode && !hasLocalChromaOverride) {
          const savedColor = parseChromaColor(snap.settings.liveChromaColor);
          if (savedColor) activeChromaColor = savedColor;
        }
      }
      if (typeof snap.privacy === 'boolean') {
        privacyActive = snap.privacy;
      }
      if (typeof snap.gameActive === 'boolean') {
        gameActive = snap.gameActive;
      }
      if (typeof snap.tabletActive === 'boolean') {
        tabletActive = snap.tabletActive;
      }
      if (typeof snap.gamepadActive === 'boolean') {
        gamepadActive = snap.gamepadActive;
      }
      applyState();
      if (typeof snap.privacy === 'boolean') {
        engine3d?.setPrivacyMode(privacyActive);
        obsAgentCompanion.setPrivacyMode(privacyActive);
      }
    } catch {}
  });

  es.addEventListener('settings', (ev) => {
    try {
      const next = JSON.parse((ev as MessageEvent).data) as ObsAppSettings;
      currentSettings = { ...currentSettings, ...next };
      if (isLiveMode && !hasLocalChromaOverride) {
        const savedColor = parseChromaColor(next.liveChromaColor);
        if (savedColor) activeChromaColor = savedColor;
      }
      applyState();
    } catch {}
  });

  es.addEventListener('cats', (ev) => {
    try {
      const next = JSON.parse((ev as MessageEvent).data) as CatSkinConfig[];
      if (Array.isArray(next) && next.length > 0) {
        catList = withPlazaCats(next);
        applyState();
      }
    } catch {}
  });

  es.addEventListener('privacy', (ev) => {
    try {
      const active = JSON.parse((ev as MessageEvent).data) === true;
      privacyActive = active;
      engine3d?.setPrivacyMode(active);
      obsAgentCompanion.setPrivacyMode(active);
    } catch {}
  });

  es.addEventListener('agentEvent', (ev) => {
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as AgentCompanionEvent;
      obsAgentCompanion.handleEvent(payload);
    } catch {}
  });

  es.addEventListener('petInteraction', (ev) => {
    try {
      if (privacyActive) return;
      const payload = JSON.parse((ev as MessageEvent).data) as PetInteractionEvent;
      applyPetInteraction(engine3d, true, payload);
    } catch {}
  });

  es.addEventListener('gameActive', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as boolean | { active?: boolean; gpuEco?: boolean };
      gameActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.active);
      gpuEcoActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.gpuEco) || gameActive;
      applyState();
    } catch {}
  });

  es.addEventListener('tabletActive', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as boolean | { active?: boolean };
      tabletActive = typeof parsed === 'boolean' ? parsed : Boolean(parsed?.active);
      applyState();
    } catch {}
  });

  es.addEventListener('gamepad', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as GamepadInputState;
      const prev = gamepadActive;
      gamepadActive = Boolean(parsed?.active);
      if (gamepadActive !== prev) applyState();
      const breedId = overrideBreed || currentSettings.catBreed || 'black';
      const activeCat = catList.find((c) => c.id === breedId) ?? catList[0];
      if (computeObsGamepadOn(activeCat)) {
        engine3d?.onGamepadState(parsed);
      }
    } catch {}
  });

  es.addEventListener('input', (ev) => {
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as InputEvent;
      handleInput(payload);
    } catch {}
  });
}

onLocaleLoaded(() => {
  engine3d?.syncPrivacyLabel();
});

setupLiveModeUI();
applyState();

if (isLiveMode && isTauriRuntime) {
  void connectTauriLive();
} else {
  resolveTauriInit();
  connectStream();
}
