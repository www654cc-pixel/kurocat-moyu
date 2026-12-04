import { invoke, listen } from './tauriBridge';
import { catAudio } from './audio';
import { t, onLocaleLoaded } from './i18n';
import { renderMoyuReceiptPngDataUrl } from './moyuReceipt';
import { computeTooltipPosition, normalizePropRectsForStage } from './moyuPropFormat';
import {
  formatDurationHm,
  formatYuanFromCents,
  rankBadgeUrl,
  rankLabelKey,
  rankQuoteKey,
  type MoyuBossEvent,
  type MoyuDailyReport,
  type MoyuMilestoneEvent,
  type MoyuSnapshot,
} from './moyuTypes';
import type {
  MoyuDeskPropId,
  MoyuPiggyDisplayState,
  MoyuPropClientRects,
  MoyuVisualOptions,
} from './moyuVisualTypes';

export interface MoyuEngineTarget {
  setMoyuVisualState(opts: MoyuVisualOptions): void;
  setMoyuForcedIdle(enabled: boolean): void;
  triggerMoyuCoinFx(count?: number): void;
  triggerMoyuFishFx(): void;
  triggerMoyuCelebrateFx(): void;
  setMoyuPropHover?(prop: MoyuDeskPropId | null): void;
  triggerMoyuPropTap?(prop: MoyuDeskPropId): void;
  getMoyuPropClientRects?(): MoyuPropClientRects;
}

export interface MoyuHost {
  getActiveEngine: () => MoyuEngineTarget | null;
  isSuppressed: () => boolean;
  onShowToast?: (text: string) => void;
  onWin7OverlayChange?: () => void;
  /** Open the control panel on the salary form (used by clicking the unset piggy bank). */
  openSalarySettings?: () => void;
}

export interface MoyuController {
  syncEngineProps(): void;
  syncHudBounds(): void;
  setHoveredProp(prop: MoyuDeskPropId | null): void;
  handlePropClick(prop: MoyuDeskPropId): void;
  getHudRect(): DOMRect | null;
  getReportRect(): DOMRect | null;
  isBossConcealed(): boolean;
  isReportOpen(): boolean;
}

export async function initMoyuController(host: MoyuHost): Promise<MoyuController> {
  const tooltipEl = document.getElementById('moyu-prop-tooltip') as HTMLDivElement | null;

  const modalEl = document.getElementById('moyu-report-modal') as HTMLDivElement | null;
  const cardEl = document.getElementById('moyu-receipt-card') as HTMLDivElement | null;
  const btnCloseTopEl = document.getElementById('btn-moyu-report-close') as HTMLButtonElement | null;
  const btnDismissEl = document.getElementById('btn-moyu-report-dismiss') as HTMLButtonElement | null;
  const btnExportEl = document.getElementById('btn-moyu-report-export') as HTMLButtonElement | null;
  const dateSelectEl = document.getElementById('moyu-report-date-select') as HTMLSelectElement | null;
  const codeEl = document.getElementById('moyu-report-code') as HTMLSpanElement | null;
  const earnedEl = document.getElementById('moyu-report-earned') as HTMLSpanElement | null;
  const barWorkEl = document.getElementById('moyu-report-bar-work') as HTMLSpanElement | null;
  const barFishEl = document.getElementById('moyu-report-bar-fish') as HTMLSpanElement | null;
  const workEl = document.getElementById('moyu-report-work') as HTMLSpanElement | null;
  const fishEl = document.getElementById('moyu-report-fish') as HTMLSpanElement | null;
  const dailyEl = document.getElementById('moyu-report-daily') as HTMLSpanElement | null;
  const ratioEl = document.getElementById('moyu-report-ratio') as HTMLSpanElement | null;
  const unloggedRowEl = document.getElementById('moyu-report-unlogged-row') as HTMLDivElement | null;
  const unloggedEl = document.getElementById('moyu-report-unlogged') as HTMLSpanElement | null;
  const badgeEl = document.getElementById('moyu-report-badge') as HTMLImageElement | null;
  const rankEl = document.getElementById('moyu-report-rank') as HTMLSpanElement | null;
  const quoteEl = document.getElementById('moyu-report-quote') as HTMLParagraphElement | null;
  const statusEl = document.getElementById('moyu-report-status') as HTMLDivElement | null;

  let currentSnap: MoyuSnapshot | null = null;
  let currentReport: MoyuDailyReport | null = null;
  let prevFishing: boolean | null = null;
  let prevBossConcealed = false;
  let milestoneFlashText: string | null = null;
  let milestoneFlashTimer: number | null = null;
  let hoveredProp: MoyuDeskPropId | null = null;
  let lastSentBoundsKey = '';

  const petStageEl = document.getElementById('pet-stage');
  const isPreviewEmbed = (): boolean =>
    document.documentElement.classList.contains('pet-preview-embed');

  const isReportOpen = (): boolean => Boolean(modalEl && !modalEl.classList.contains('hidden'));

  const buildPiggyDisplayState = (
    snap: MoyuSnapshot | null,
    visible: boolean,
  ): MoyuPiggyDisplayState => ({
    visible,
    hasSalary: Boolean(snap && snap.settings.annualSalaryCents > 0),
    isFishing: Boolean(snap?.isFishing),
    inPaidWindow: Boolean(snap?.inPaidWindow),
    earnedTotalCents: snap?.earnedTotalCents ?? 0,
    fishEarnedCents: snap?.fishEarnedCents ?? 0,
    progressWorkPct: snap?.progressWorkPct ?? 0,
    progressFishPct: snap?.progressFishPct ?? 0,
    setupLabel: t('moyu.piggy_setup_short'),
    milestoneFlashText,
  });

  const renderTooltip = (): void => {
    if (!tooltipEl) return;
    const snap = currentSnap;
    if (
      hoveredProp === null ||
      host.isSuppressed() ||
      isReportOpen() ||
      !snap ||
      snap.bossConcealed
    ) {
      tooltipEl.classList.add('hidden');
      return;
    }

    const rects = host.getActiveEngine()?.getMoyuPropClientRects?.();
    const propRect = hoveredProp === 'piggy' ? rects?.piggy : rects?.coffee;
    if (!propRect || propRect.width < 4 || propRect.height < 4) {
      tooltipEl.classList.add('hidden');
      return;
    }

    let tipText = '';
    if (hoveredProp === 'coffee') {
      tipText = snap.isFishing ? t('moyu.prop_coffee_stop_tip') : t('moyu.prop_coffee_start_tip');
    } else if (snap.settings.annualSalaryCents <= 0) {
      tipText = t('moyu.prop_piggy_setup_tip');
    } else if (snap.isFishing) {
      tipText = t('moyu.prop_piggy_tip_fishing', {
        fish: formatYuanFromCents(snap.fishEarnedCents),
        total: formatYuanFromCents(snap.earnedTotalCents),
      });
    } else if (snap.fishSeconds > 0) {
      tipText = t('moyu.prop_piggy_tip_with_fish', {
        total: formatYuanFromCents(snap.earnedTotalCents),
        fish: formatYuanFromCents(snap.fishEarnedCents),
      });
    } else {
      tipText = t('moyu.prop_piggy_tip', {
        total: formatYuanFromCents(snap.earnedTotalCents),
      });
    }

    tooltipEl.textContent = tipText;
    tooltipEl.classList.toggle('is-fishing', snap.isFishing);
    tooltipEl.classList.remove('hidden');

    const tipW = tooltipEl.offsetWidth || 120;
    const tipH = tooltipEl.offsetHeight || 22;
    const pos = computeTooltipPosition(
      propRect,
      tipW,
      tipH,
      window.innerWidth || 420,
      window.innerHeight || 440,
      8,
    );
    tooltipEl.style.left = `${pos.left}px`;
    tooltipEl.style.top = `${pos.top}px`;
  };

  const syncHudBounds = (): void => {
    if (
      !currentSnap ||
      currentSnap.bossConcealed ||
      host.isSuppressed() ||
      isReportOpen() ||
      isPreviewEmbed()
    ) {
      if (lastSentBoundsKey !== '') {
        lastSentBoundsKey = '';
        void invoke('set_moyu_hud_bounds', { rects: [] }).catch(() => {});
      }
      renderTooltip();
      return;
    }

    const rects = host.getActiveEngine()?.getMoyuPropClientRects?.();
    if (!rects) {
      if (lastSentBoundsKey !== '') {
        lastSentBoundsKey = '';
        void invoke('set_moyu_hud_bounds', { rects: [] }).catch(() => {});
      }
      renderTooltip();
      return;
    }

    const rawStage = petStageEl?.getBoundingClientRect();
    const stageRect =
      rawStage && rawStage.width >= 4 && rawStage.height >= 4
        ? rawStage
        : {
            left: 0,
            top: 0,
            right: Math.max(1, window.innerWidth),
            bottom: Math.max(1, window.innerHeight),
            width: Math.max(1, window.innerWidth),
            height: Math.max(1, window.innerHeight),
          };
    const normalized = normalizePropRectsForStage(rects, stageRect, 4);
    const key = normalized.map((r) => r.map((v) => v.toFixed(4)).join(',')).join(';');
    if (key !== lastSentBoundsKey) {
      lastSentBoundsKey = key;
      void invoke('set_moyu_hud_bounds', { rects: normalized }).catch(() => {});
    }
    renderTooltip();
  };

  const syncEngineProps = (): void => {
    const eng = host.getActiveEngine();
    if (!eng) return;
    const snap = currentSnap;
    if (!snap || snap.bossConcealed) {
      hoveredProp = null;
      tooltipEl?.classList.add('hidden');
      eng.setMoyuVisualState({
        active: false,
        forcedIdle: false,
        sleepMask: false,
        coffeeCup: false,
        coffeeSteaming: false,
        piggyBank: buildPiggyDisplayState(null, false),
        collarTagOverride: false,
        instant: Boolean(snap?.bossConcealed),
      });
      syncHudBounds();
      return;
    }

    const fishing = snap.isFishing;
    const suppressed = host.isSuppressed();
    const showPiggy = !suppressed && snap.settings.hudVisible;
    const showCoffee = !suppressed && snap.settings.propCoffeeCup;

    eng.setMoyuVisualState({
      active: fishing,
      forcedIdle: fishing,
      sleepMask: fishing && snap.settings.propSleepMask,
      sleepMaskStyle: snap.settings.sleepMaskStyle,
      coffeeCup: showCoffee,
      coffeeSteaming: fishing,
      coffeeCupStyle: snap.settings.coffeeCupStyle,
      piggyBankStyle: snap.settings.piggyBankStyle,
      piggyBank: buildPiggyDisplayState(snap, showPiggy),
      collarTagOverride: fishing && snap.settings.propCollarTagSync,
      collarText: t('moyu.collar_tag_text'),
    });

    requestAnimationFrame(() => {
      syncHudBounds();
      host.onWin7OverlayChange?.();
    });
  };

  const renderReportCard = (report: MoyuDailyReport): void => {
    currentReport = report;
    if (codeEl) codeEl.textContent = `#MC-${report.date.replace(/-/g, '')}`;
    if (earnedEl) earnedEl.textContent = `¥${formatYuanFromCents(report.earnedTotalCents)}`;

    const stdSecs = Math.max(1, report.dailyStandardSeconds);
    const workPct = Math.min(100, (report.workSeconds / stdSecs) * 100);
    const fishPct = Math.min(100 - workPct, (report.fishSeconds / stdSecs) * 100);
    if (barWorkEl) barWorkEl.style.width = `${workPct.toFixed(1)}%`;
    if (barFishEl) barFishEl.style.width = `${fishPct.toFixed(1)}%`;

    if (workEl) {
      workEl.textContent = `¥${formatYuanFromCents(report.workEarnedCents)} (${formatDurationHm(report.workSeconds)})`;
    }
    if (fishEl) {
      fishEl.textContent = `¥${formatYuanFromCents(report.fishEarnedCents)} (${formatDurationHm(report.fishSeconds)})`;
    }
    if (dailyEl) {
      dailyEl.textContent = `¥${formatYuanFromCents(report.dailySalaryCents)}`;
    }
    if (ratioEl) {
      ratioEl.textContent = `${report.fishRatioPct.toFixed(1)}%`;
    }
    if (unloggedRowEl && unloggedEl) {
      if (report.unloggedSeconds > 60) {
        unloggedRowEl.classList.remove('hidden');
        unloggedEl.textContent = formatDurationHm(report.unloggedSeconds);
      } else {
        unloggedRowEl.classList.add('hidden');
      }
    }
    if (badgeEl) {
      badgeEl.src = rankBadgeUrl(report.rankId);
      badgeEl.alt = t(rankLabelKey(report.rankId));
    }
    if (rankEl) {
      rankEl.textContent = t(rankLabelKey(report.rankId));
    }
    if (quoteEl) {
      quoteEl.textContent = t(rankQuoteKey(report.rankId));
    }
  };

  const closeReportModal = (): void => {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    statusEl?.classList.add('hidden');
    void invoke('set_moyu_report_open', { open: false }).catch(() => {});
    syncHudBounds();
    host.onWin7OverlayChange?.();
  };

  const openReportModal = async (presetReport?: MoyuDailyReport): Promise<void> => {
    if (!modalEl) return;
    if (currentSnap?.bossConcealed) {
      try {
        currentSnap = await invoke<MoyuSnapshot>('set_moyu_boss_concealed', { concealed: false });
        prevBossConcealed = false;
      } catch {
        // Ignore if invoke fails outside Tauri
      }
    }

    try {
      const dates = await invoke<string[]>('list_moyu_history_dates');
      if (dateSelectEl) {
        dateSelectEl.innerHTML = '';
        const list = dates.length > 0 ? dates : [presetReport?.date ?? currentSnap?.date ?? ''];
        for (const d of list) {
          if (!d) continue;
          const opt = document.createElement('option');
          opt.value = d;
          opt.textContent = d;
          dateSelectEl.appendChild(opt);
        }
        if (presetReport?.date) {
          dateSelectEl.value = presetReport.date;
        }
      }
      const report =
        presetReport ??
        (await invoke<MoyuDailyReport>('get_moyu_daily_report', {
          date: dateSelectEl?.value || null,
        }));
      renderReportCard(report);
    } catch {
      if (presetReport) {
        renderReportCard(presetReport);
      } else {
        return;
      }
    }

    modalEl.classList.remove('boss-concealed', 'hidden');
    statusEl?.classList.add('hidden');
    hoveredProp = null;
    renderTooltip();
    void invoke('set_moyu_report_open', { open: true }).catch(() => {});
    if (currentSnap?.settings.sfxEnabled ?? true) {
      catAudio.playMoyuStamp();
    }
    syncHudBounds();
    host.onWin7OverlayChange?.();
  };

  const concealImmediately = (): void => {
    if (milestoneFlashTimer !== null) {
      window.clearTimeout(milestoneFlashTimer);
      milestoneFlashTimer = null;
    }
    milestoneFlashText = null;
    hoveredProp = null;
    tooltipEl?.classList.add('hidden');
    if (modalEl) modalEl.classList.add('boss-concealed', 'hidden');
    statusEl?.classList.add('hidden');

    catAudio.stopAllMoyuAudio();
    lastSentBoundsKey = '';
    void invoke('set_moyu_hud_bounds', { rects: [] }).catch(() => {});
    void invoke('set_moyu_report_open', { open: false }).catch(() => {});

    host.getActiveEngine()?.setMoyuVisualState({
      active: false,
      forcedIdle: false,
      sleepMask: false,
      coffeeCup: false,
      coffeeSteaming: false,
      piggyBank: buildPiggyDisplayState(null, false),
      collarTagOverride: false,
      instant: true,
    });
    host.onWin7OverlayChange?.();
  };

  const applySnapshot = (next: MoyuSnapshot, isInitial = false): void => {
    currentSnap = next;

    if (next.bossConcealed) {
      prevFishing = false;
      prevBossConcealed = true;
      concealImmediately();
      return;
    }

    if (!isInitial && prevFishing !== null) {
      if (!prevFishing && next.isFishing) {
        if (next.settings.sfxEnabled) {
          catAudio.playMoyuEnter();
        }
        host.getActiveEngine()?.triggerMoyuFishFx();
      } else if (prevFishing && !next.isFishing && !prevBossConcealed) {
        if (next.settings.sfxEnabled) {
          catAudio.playMoyuExit();
        }
      }
    }

    prevFishing = next.isFishing;
    prevBossConcealed = next.bossConcealed;
    syncEngineProps();
  };

  const setHoveredProp = (prop: MoyuDeskPropId | null): void => {
    if (hoveredProp === prop) return;
    hoveredProp = prop;
    renderTooltip();
    host.onWin7OverlayChange?.();
  };

  const handlePropClick = (prop: MoyuDeskPropId): void => {
    host.getActiveEngine()?.triggerMoyuPropTap?.(prop);
    if (prop === 'coffee') {
      void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'desk_coffee' })
        .then((snap) => applySnapshot(snap))
        .catch(() => {});
      return;
    }
    if (!currentSnap || currentSnap.settings.annualSalaryCents <= 0) {
      host.openSalarySettings?.();
    } else {
      void openReportModal();
    }
  };

  // Block pet drag/tap events underneath the modal card
  if (cardEl) {
    cardEl.addEventListener('mousedown', (e) => e.stopPropagation());
    cardEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  btnCloseTopEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeReportModal();
  });

  btnDismissEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeReportModal();
  });

  modalEl?.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    if (e.target === modalEl) {
      closeReportModal();
    }
  });

  dateSelectEl?.addEventListener('change', () => {
    const selected = dateSelectEl.value;
    if (!selected) return;
    void invoke<MoyuDailyReport>('get_moyu_daily_report', { date: selected })
      .then((report) => {
        renderReportCard(report);
        if (currentSnap?.settings.sfxEnabled ?? true) {
          catAudio.playMoyuStamp();
        }
      })
      .catch(() => {});
  });

  btnExportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const report = currentReport;
    if (!report || !btnExportEl) return;
    btnExportEl.disabled = true;
    void renderMoyuReceiptPngDataUrl(report)
      .then((pngBase64) =>
        invoke<string>('save_moyu_report_png', {
          date: report.date,
          pngBase64,
        }),
      )
      .then((savedPath) => {
        const msg = t('moyu.report_exported_toast', { path: savedPath });
        if (statusEl) {
          statusEl.textContent = msg;
          statusEl.classList.remove('hidden');
        }
        host.onShowToast?.(msg);
      })
      .catch(() => {
        const msg = t('moyu.report_export_failed');
        if (statusEl) {
          statusEl.textContent = msg;
          statusEl.classList.remove('hidden');
        }
        host.onShowToast?.(msg);
      })
      .finally(() => {
        btnExportEl.disabled = false;
      });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isReportOpen()) {
      e.preventDefault();
      e.stopPropagation();
      closeReportModal();
    }
  });

  onLocaleLoaded(() => {
    syncEngineProps();
    if (currentReport) {
      renderReportCard(currentReport);
    }
  });

  try {
    const initial = await invoke<MoyuSnapshot>('get_moyu_state');
    applySnapshot(initial, true);
  } catch {
    // Non-Tauri static verification fallback
  }

  await listen<MoyuSnapshot>('kuro-moyu-state', (ev) => {
    if (ev.payload) {
      applySnapshot(ev.payload);
    }
  });

  await listen<MoyuBossEvent>('kuro-moyu-boss', (ev) => {
    const concealed = Boolean(ev.payload?.concealed);
    if (concealed) {
      if (currentSnap) {
        currentSnap = {
          ...currentSnap,
          mode: 'working',
          isFishing: false,
          bossConcealed: true,
        };
      }
      prevFishing = false;
      prevBossConcealed = true;
      concealImmediately();
    } else if (currentSnap) {
      currentSnap = { ...currentSnap, bossConcealed: false };
      prevBossConcealed = false;
      syncEngineProps();
    }
  });

  await listen<MoyuMilestoneEvent>('kuro-moyu-milestone', (ev) => {
    if (!ev.payload || currentSnap?.bossConcealed) return;
    host.getActiveEngine()?.triggerMoyuCoinFx(2);
    if (currentSnap?.settings.sfxEnabled && currentSnap?.settings.sfxMilestoneEnabled) {
      catAudio.playMoyuMilestone();
    }
    milestoneFlashText = `+¥${ev.payload.yuan}`;
    if (milestoneFlashTimer !== null) {
      window.clearTimeout(milestoneFlashTimer);
    }
    milestoneFlashTimer = window.setTimeout(() => {
      milestoneFlashText = null;
      milestoneFlashTimer = null;
      syncEngineProps();
    }, 2000);
    syncEngineProps();
  });

  await listen<MoyuDailyReport>('kuro-moyu-day-complete', (ev) => {
    if (!ev.payload || currentSnap?.bossConcealed) return;
    host.getActiveEngine()?.triggerMoyuCelebrateFx();
    void openReportModal(ev.payload);
  });

  await listen('kuro-moyu-open-report', () => {
    void openReportModal();
  });

  return {
    syncEngineProps,
    syncHudBounds,
    setHoveredProp,
    handlePropClick,
    getHudRect: () =>
      tooltipEl && !tooltipEl.classList.contains('hidden')
        ? tooltipEl.getBoundingClientRect()
        : null,
    getReportRect: () =>
      isReportOpen() && cardEl ? cardEl.getBoundingClientRect() : null,
    isBossConcealed: () => Boolean(currentSnap?.bossConcealed),
    isReportOpen,
  };
}
