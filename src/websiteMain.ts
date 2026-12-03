import './website.css';
import { invoke } from './tauriBridge';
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
const btnMode3d = document.getElementById('btn-stage-3d');
const btnMode2d = document.getElementById('btn-stage-2d');
const btnCollar = document.getElementById('btn-stage-collar');
const btnSlack = document.getElementById('btn-stage-slack');
const btnTapKeys = document.getElementById('btn-stage-type');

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
    slackingOn = !slackingOn;
    syncToolbarVisuals();
    void invoke('toggle_moyu_mode').catch(() => {});
  });

  btnTapKeys?.addEventListener('click', () => {
    triggerSimulatedTypingBurst();
  });

  stageIframe?.addEventListener('load', () => {
    void syncShowcaseToPet(getCurrentShowcasePatch());
  });

  void syncShowcaseToPet(getCurrentShowcasePatch()).then(() => {
    if (stageIframe && !stageIframe.src) {
      stageIframe.src = '/pet.html?preview=1';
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
initInstallGuide();
