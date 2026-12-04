import './website.css';
import { invoke, listen } from './tauriBridge';
import {
  computeRatePreview,
  formatYuanFromCents,
  type MoyuSnapshot,
} from './moyuTypes';
import {
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
  normalizeSleepMaskStyle,
  type MoyuCoffeeCupStyle,
  type MoyuPiggyBankStyle,
  type MoyuSleepMaskStyle,
} from './moyuVisualTypes';
import {
  CHANGELOG_RELEASES,
  SHOWCASE_CATS,
  SITE_RELEASE_CONFIG,
  buildDefaultDownloadPackages,
  detectVisitorPlatform,
  type DownloadPackage,
} from './websiteData';

const stageIframe = document.getElementById('hero-pet-iframe') as HTMLIFrameElement | null;
const breedGrid = document.getElementById('showcase-breeds');
const catTitleEl = document.getElementById('stage-cat-title');
const catDescEl = document.getElementById('stage-cat-desc');
const stageMoyuPillEl = document.getElementById('stage-moyu-pill');
const stageMoyuEarnedEl = document.getElementById('stage-moyu-earned');
const btnMode3d = document.getElementById('btn-stage-3d');
const btnMode2d = document.getElementById('btn-stage-2d');
const btnCollar = document.getElementById('btn-stage-collar');
const btnSlack = document.getElementById('btn-stage-slack');
const btnStageReport = document.getElementById('btn-stage-report');
const btnTapKeys = document.getElementById('btn-stage-type');
const stageCoffeeBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-stage-coffee]'),
);
const stagePiggyBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-stage-piggy]'),
);
const stageMaskBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-stage-mask]'),
);

const calcAnnualWanEl = document.getElementById('calc-annual-wan') as HTMLInputElement | null;
const calcMonthlyDaysEl = document.getElementById('calc-monthly-days') as HTMLInputElement | null;
const calcDailyHoursEl = document.getElementById('calc-daily-hours') as HTMLInputElement | null;
const calcPresetBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-salary-preset]'),
);
const calcDailyValEl = document.getElementById('calc-daily-val');
const calcHourlyValEl = document.getElementById('calc-hourly-val');
const calcPerSecValEl = document.getElementById('calc-persec-val');
const calcTenMinValEl = document.getElementById('calc-tenmin-val');
const btnCalcToggleFish = document.getElementById('btn-calc-toggle-fish');
const btnCalcOpenReceipt = document.getElementById('btn-calc-open-receipt');

const heroDownloadBtn = document.getElementById('hero-download-btn') as HTMLAnchorElement | null;
const versionMetaEl = document.getElementById('hero-version-meta');
const downloadGrid = document.getElementById('download-grid');

const tabWinBtn = document.getElementById('tab-install-win');
const tabMacBtn = document.getElementById('tab-install-mac');
const panelWin = document.getElementById('install-panel-win');
const panelMac = document.getElementById('install-panel-mac');

const changelogListEl = document.getElementById('changelog-list');

let activeCatId = 'british-blue';
let activeRenderMode: '3d' | '2d' = '3d';
let collarOn = true;
let slackingOn = false;
let activeCoffeeStyle: MoyuCoffeeCupStyle = 'classic';
let activePiggyStyle: MoyuPiggyBankStyle = 'classic';
let activeMaskStyle: MoyuSleepMaskStyle = 'classic';

const currentPackages: DownloadPackage[] = buildDefaultDownloadPackages();
const currentVersion: string = SITE_RELEASE_CONFIG.version;

const visitorPlatform = detectVisitorPlatform(
  navigator.userAgent || '',
  (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '',
);

async function syncShowcaseToPet(patch: Record<string, unknown>): Promise<void> {
  try {
    await invoke('update_settings', { patch });
  } catch {
    // Web bridge persists settings in localStorage and broadcasts via BroadcastChannel.
  }
}

function getCurrentShowcasePatch(): Record<string, unknown> {
  return {
    catBreed: activeCatId,
    renderMode: activeRenderMode,
    collarColor: collarOn ? 'red' : 'none',
    scale: 0.92,
    language: 'zh-CN',
  };
}

function updateShowcaseCaption(): void {
  const cat = SHOWCASE_CATS.find((c) => c.id === activeCatId) ?? SHOWCASE_CATS[0];
  if (catTitleEl) {
    catTitleEl.textContent = cat.name;
  }
  if (catDescEl) {
    catDescEl.textContent = cat.subtitle;
  }
}

function renderBreedButtons(): void {
  if (!breedGrid) return;
  breedGrid.innerHTML = '';
  for (const cat of SHOWCASE_CATS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `breed-btn${cat.id === activeCatId ? ' active' : ''}`;
    btn.dataset.showcaseBreed = cat.id;
    btn.setAttribute('aria-pressed', cat.id === activeCatId ? 'true' : 'false');

    const swatch = document.createElement('span');
    swatch.className = 'coat-swatch';
    swatch.style.backgroundColor = cat.coatHex;
    swatch.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.textContent = cat.name;

    btn.append(swatch, label);
    btn.addEventListener('click', () => {
      activeCatId = cat.id;
      renderBreedButtons();
      updateShowcaseCaption();
      void syncShowcaseToPet(getCurrentShowcasePatch());
    });
    breedGrid.appendChild(btn);
  }
}

function syncToolbarVisuals(): void {
  btnMode3d?.classList.toggle('active', activeRenderMode === '3d');
  btnMode2d?.classList.toggle('active', activeRenderMode === '2d');
  btnMode3d?.setAttribute('aria-pressed', activeRenderMode === '3d' ? 'true' : 'false');
  btnMode2d?.setAttribute('aria-pressed', activeRenderMode === '2d' ? 'true' : 'false');
  btnCollar?.setAttribute('aria-pressed', collarOn ? 'true' : 'false');
  btnSlack?.setAttribute('aria-pressed', slackingOn ? 'true' : 'false');

  for (const btn of stageCoffeeBtns) {
    const active = btn.dataset.stageCoffee === activeCoffeeStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  for (const btn of stagePiggyBtns) {
    const active = btn.dataset.stagePiggy === activePiggyStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  for (const btn of stageMaskBtns) {
    const active = btn.dataset.stageMask === activeMaskStyle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

function triggerSimulatedTypingBurst(): void {
  const win = stageIframe?.contentWindow;
  if (!win) return;
  const sequence = ['KeyM', 'KeyO', 'KeyY', 'KeyU', 'Space', 'KeyC', 'KeyA', 'KeyT', 'Enter'];
  sequence.forEach((code, idx) => {
    window.setTimeout(() => {
      try {
        win.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        window.setTimeout(() => {
          win.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        }, 70);
      } catch {
        // Ignore cross-origin edge cases
      }
    }, idx * 95);
  });
}

function renderDownloadCards(): void {
  if (!downloadGrid) return;
  downloadGrid.innerHTML = '';

  const preferredId: DownloadPackage['id'] =
    visitorPlatform === 'macos' ? 'macos-dmg' : 'windows-setup';

  if (heroDownloadBtn) {
    heroDownloadBtn.textContent =
      visitorPlatform === 'macos'
        ? '下载 macOS 版'
        : visitorPlatform === 'windows'
          ? '下载 Windows 版'
          : '免费下载';
  }

  if (versionMetaEl) {
    versionMetaEl.textContent = `v${currentVersion} · macOS & Windows`;
  }

  for (const pkg of currentPackages) {
    const isRecommended = pkg.id === preferredId;
    const card = document.createElement('article');
    card.className = `download-card${isRecommended ? ' recommended' : ''}`;
    card.dataset.downloadCard = pkg.id;

    const top = document.createElement('div');

    const meta = document.createElement('div');
    meta.className = 'download-card-meta';
    const verSpan = document.createElement('span');
    verSpan.textContent = `v${currentVersion}`;
    meta.appendChild(verSpan);

    if (isRecommended) {
      const rec = document.createElement('span');
      rec.className = 'download-recommend-text';
      rec.textContent = pkg.recommendedLabel;
      meta.appendChild(rec);
    }

    const title = document.createElement('h3');
    title.className = 'download-card-title';
    title.textContent = pkg.title;

    const sub = document.createElement('p');
    sub.className = 'download-card-sub';
    sub.textContent = pkg.subtitle;

    top.append(meta, title, sub);

    const footer = document.createElement('div');
    footer.className = 'download-card-footer';

    const link = document.createElement('a');
    link.className = 'download-btn';
    link.href = pkg.url;
    link.setAttribute('download', '');
    link.textContent = pkg.buttonLabel;

    const req = document.createElement('span');
    req.className = 'download-req';
    req.textContent = pkg.requirement;

    footer.append(link, req);
    card.append(top, footer);
    downloadGrid.appendChild(card);
  }
}

function setInstallTab(platform: 'windows' | 'macos'): void {
  const isMac = platform === 'macos';
  tabWinBtn?.classList.toggle('active', !isMac);
  tabMacBtn?.classList.toggle('active', isMac);
  tabWinBtn?.setAttribute('aria-selected', !isMac ? 'true' : 'false');
  tabMacBtn?.setAttribute('aria-selected', isMac ? 'true' : 'false');
  panelWin?.classList.toggle('hidden', isMac);
  panelMac?.classList.toggle('hidden', !isMac);
}

function renderChangelog(): void {
  if (!changelogListEl) return;
  changelogListEl.innerHTML = '';

  for (const rel of CHANGELOG_RELEASES) {
    const entry = document.createElement('article');
    entry.className = 'release-entry';

    const aside = document.createElement('div');
    const ver = document.createElement('div');
    ver.className = 'release-version';
    ver.textContent = rel.version;

    const meta = document.createElement('div');
    meta.className = 'release-meta';
    meta.textContent = rel.date;

    aside.append(ver, meta);

    const ul = document.createElement('ul');
    ul.className = 'release-items';
    for (const line of rel.items) {
      const li = document.createElement('li');
      li.className = 'release-item';
      li.textContent = line;
      ul.appendChild(li);
    }

    entry.append(aside, ul);
    changelogListEl.appendChild(entry);
  }
}

function initShowcaseControls(): void {
  btnMode3d?.addEventListener('click', () => {
    activeRenderMode = '3d';
    syncToolbarVisuals();
    void syncShowcaseToPet({ renderMode: '3d' });
  });

  btnMode2d?.addEventListener('click', () => {
    activeRenderMode = '2d';
    syncToolbarVisuals();
    void syncShowcaseToPet({ renderMode: '2d' });
  });

  btnCollar?.addEventListener('click', () => {
    collarOn = !collarOn;
    syncToolbarVisuals();
    void syncShowcaseToPet({ collarColor: collarOn ? 'red' : 'none' });
  });

  btnSlack?.addEventListener('click', () => {
    void invoke<MoyuSnapshot>('toggle_moyu_mode')
      .then((snap) => {
        if (snap) renderMoyuSnapshot(snap);
      })
      .catch(() => {});
  });

  btnStageReport?.addEventListener('click', () => {
    void invoke('open_moyu_report_from_menu').catch(() => {});
  });

  btnTapKeys?.addEventListener('click', () => {
    triggerSimulatedTypingBurst();
  });

  for (const btn of stageCoffeeBtns) {
    btn.addEventListener('click', () => {
      const style = normalizeCoffeeCupStyle(btn.dataset.stageCoffee);
      activeCoffeeStyle = style;
      syncToolbarVisuals();
      void invoke<MoyuSnapshot>('update_moyu_settings', {
        patch: { coffeeCupStyle: style, propCoffeeCup: true },
      })
        .then((snap) => {
          if (snap) renderMoyuSnapshot(snap);
        })
        .catch(() => {});
    });
  }

  for (const btn of stagePiggyBtns) {
    btn.addEventListener('click', () => {
      const style = normalizePiggyBankStyle(btn.dataset.stagePiggy);
      activePiggyStyle = style;
      syncToolbarVisuals();
      void invoke<MoyuSnapshot>('update_moyu_settings', {
        patch: { piggyBankStyle: style, hudVisible: true },
      })
        .then((snap) => {
          if (snap) renderMoyuSnapshot(snap);
        })
        .catch(() => {});
    });
  }

  for (const btn of stageMaskBtns) {
    btn.addEventListener('click', () => {
      const style = normalizeSleepMaskStyle(btn.dataset.stageMask);
      activeMaskStyle = style;
      syncToolbarVisuals();
      void invoke<MoyuSnapshot>('update_moyu_settings', {
        patch: { sleepMaskStyle: style, propSleepMask: true },
      })
        .then((snap) => {
          if (snap) renderMoyuSnapshot(snap);
        })
        .catch(() => {});
    });
  }

  stageIframe?.addEventListener('load', () => {
    void syncShowcaseToPet(getCurrentShowcasePatch());
  });

  void syncShowcaseToPet(getCurrentShowcasePatch()).then(() => {
    if (stageIframe && !stageIframe.src) {
      stageIframe.src = '/pet.html?preview=1';
    }
  });
}

function renderMoyuSnapshot(snap: MoyuSnapshot): void {
  slackingOn = Boolean(snap.isFishing);
  activeCoffeeStyle = normalizeCoffeeCupStyle(snap.settings?.coffeeCupStyle);
  activePiggyStyle = normalizePiggyBankStyle(snap.settings?.piggyBankStyle);
  activeMaskStyle = normalizeSleepMaskStyle(snap.settings?.sleepMaskStyle);
  syncToolbarVisuals();

  if (stageMoyuPillEl) {
    stageMoyuPillEl.textContent = snap.isFishing ? '带薪摸鱼中' : '搬砖计薪中';
    stageMoyuPillEl.classList.toggle('is-fishing', snap.isFishing);
    stageMoyuPillEl.classList.toggle('is-working', !snap.isFishing);
  }

  if (stageMoyuEarnedEl) {
    stageMoyuEarnedEl.textContent = `今日 ¥${formatYuanFromCents(snap.earnedTotalCents)} · 摸鱼 ¥${formatYuanFromCents(snap.fishEarnedCents)}`;
  }

  if (btnCalcToggleFish) {
    btnCalcToggleFish.textContent = snap.isFishing ? '切回认真搬砖' : '让上方小猫开始摸鱼';
    btnCalcToggleFish.setAttribute('aria-pressed', snap.isFishing ? 'true' : 'false');
  }
}

function readCalculatorInputs(): {
  annualWan: number;
  annualYuan: number;
  monthlyDays: number;
  dailyHours: number;
} {
  const rawWan = Number(calcAnnualWanEl?.value ?? 24);
  const annualWan = Number.isFinite(rawWan) ? Math.max(1, Math.min(500, rawWan)) : 24;
  const rawDays = Number(calcMonthlyDaysEl?.value ?? 21.75);
  const monthlyDays = Number.isFinite(rawDays) ? Math.max(1, Math.min(31, rawDays)) : 21.75;
  const rawHours = Number(calcDailyHoursEl?.value ?? 8);
  const dailyHours = Number.isFinite(rawHours) ? Math.max(1, Math.min(24, rawHours)) : 8;
  return {
    annualWan,
    annualYuan: annualWan * 10_000,
    monthlyDays,
    dailyHours,
  };
}

function renderCalculatorRates(): {
  annualYuan: number;
  monthlyDays: number;
  dailyHours: number;
} {
  const { annualWan, annualYuan, monthlyDays, dailyHours } = readCalculatorInputs();
  const rate = computeRatePreview(annualYuan, monthlyDays, dailyHours);
  const tenMin = (Number(rate.hourly) / 6).toFixed(2);

  if (calcDailyValEl) calcDailyValEl.textContent = `¥${rate.daily}`;
  if (calcHourlyValEl) calcHourlyValEl.textContent = `¥${rate.hourly}`;
  if (calcPerSecValEl) calcPerSecValEl.textContent = `¥${rate.perSec}`;
  if (calcTenMinValEl) calcTenMinValEl.textContent = `¥${tenMin}`;

  for (const btn of calcPresetBtns) {
    const presetVal = Number(btn.dataset.salaryPreset);
    const active = Math.abs(presetVal - annualWan) < 0.001;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  return { annualYuan, monthlyDays, dailyHours };
}

function initMoyuCalculator(): void {
  let syncTimer: number | null = null;

  const pushCalculatorToPet = (immediate: boolean): void => {
    const { annualYuan, monthlyDays, dailyHours } = renderCalculatorRates();
    const run = () => {
      void invoke<MoyuSnapshot>('update_moyu_settings', {
        patch: {
          annualSalaryCents: Math.round(annualYuan * 100),
          monthlyPaidDaysHundredths: Math.round(monthlyDays * 100),
          dailyStandardSeconds: Math.round(dailyHours * 3600),
        },
      })
        .then((snap) => {
          if (snap) renderMoyuSnapshot(snap);
        })
        .catch(() => {});
    };

    if (syncTimer !== null) {
      window.clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (immediate) {
      run();
    } else {
      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        run();
      }, 120);
    }
  };

  for (const btn of calcPresetBtns) {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.salaryPreset;
      if (preset && calcAnnualWanEl) {
        calcAnnualWanEl.value = preset;
      }
      pushCalculatorToPet(true);
    });
  }

  for (const input of [calcAnnualWanEl, calcMonthlyDaysEl, calcDailyHoursEl]) {
    input?.addEventListener('input', () => pushCalculatorToPet(false));
    input?.addEventListener('change', () => pushCalculatorToPet(true));
  }

  btnCalcToggleFish?.addEventListener('click', () => {
    void invoke<MoyuSnapshot>('toggle_moyu_mode')
      .then((snap) => {
        if (snap) renderMoyuSnapshot(snap);
      })
      .catch(() => {});
  });

  btnCalcOpenReceipt?.addEventListener('click', () => {
    void invoke('open_moyu_report_from_menu').catch(() => {});
    document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  void invoke<MoyuSnapshot>('get_moyu_state')
    .then((snap) => {
      if (!snap) return;
      if (calcAnnualWanEl && snap.settings.annualSalaryCents > 0) {
        const wan = snap.settings.annualSalaryCents / 1_000_000;
        calcAnnualWanEl.value = Number.isInteger(wan) ? String(wan) : wan.toFixed(1).replace(/\.0$/, '');
      }
      if (calcMonthlyDaysEl && snap.settings.monthlyPaidDaysHundredths > 0) {
        calcMonthlyDaysEl.value = String(snap.settings.monthlyPaidDaysHundredths / 100);
      }
      if (calcDailyHoursEl && snap.settings.dailyStandardSeconds > 0) {
        const hrs = snap.settings.dailyStandardSeconds / 3600;
        calcDailyHoursEl.value = Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1).replace(/\.0$/, '');
      }
      renderCalculatorRates();
      renderMoyuSnapshot(snap);
    })
    .catch(() => {
      renderCalculatorRates();
    });

  void listen<MoyuSnapshot>('kuro-moyu-state', (ev) => {
    if (ev.payload) {
      renderMoyuSnapshot(ev.payload);
    }
  });
}

function initInstallGuide(): void {
  setInstallTab(visitorPlatform === 'macos' ? 'macos' : 'windows');
  tabWinBtn?.addEventListener('click', () => setInstallTab('windows'));
  tabMacBtn?.addEventListener('click', () => setInstallTab('macos'));
}

renderBreedButtons();
updateShowcaseCaption();
syncToolbarVisuals();
renderDownloadCards();
renderChangelog();
initShowcaseControls();
initMoyuCalculator();
initInstallGuide();
