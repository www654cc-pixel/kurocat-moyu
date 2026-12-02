import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { catAudio } from './audio';
import { t, onLocaleLoaded } from './i18n';
import { renderMoyuReceiptPngDataUrl } from './moyuReceipt';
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
import type { MoyuVisualOptions } from './moyuVisualTypes';

export interface MoyuEngineTarget {
  setMoyuVisualState(opts: MoyuVisualOptions): void;
  setMoyuForcedIdle(enabled: boolean): void;
  triggerMoyuCoinFx(count?: number): void;
  triggerMoyuFishFx(): void;
  triggerMoyuCelebrateFx(): void;
}

export interface MoyuHost {
  getActiveEngine: () => MoyuEngineTarget | null;
  isSuppressed: () => boolean;
  onShowToast?: (text: string) => void;
  onWin7OverlayChange?: () => void;
}

export interface MoyuController {
  syncEngineProps(): void;
  syncHudBounds(): void;
  getHudRect(): DOMRect | null;
  getReportRect(): DOMRect | null;
  isBossConcealed(): boolean;
  isReportOpen(): boolean;
}

export async function initMoyuController(host: MoyuHost): Promise<MoyuController> {
  const hudEl = document.getElementById('moyu-hud') as HTMLDivElement | null;
  const hudPopEl = document.getElementById('moyu-hud-pop') as HTMLDivElement | null;
  const hudAmountEl = document.getElementById('moyu-hud-amount') as HTMLSpanElement | null;
  const hudSubEl = document.getElementById('moyu-hud-sub') as HTMLSpanElement | null;
  const hudBarEl = document.getElementById('moyu-hud-bar') as HTMLSpanElement | null;
  const hudBarWorkEl = document.getElementById('moyu-hud-bar-work') as HTMLSpanElement | null;
  const hudBarFishEl = document.getElementById('moyu-hud-bar-fish') as HTMLSpanElement | null;
  const btnToggleEl = document.getElementById('btn-moyu-toggle') as HTMLButtonElement | null;
  const btnReportEl = document.getElementById('btn-moyu-report') as HTMLButtonElement | null;
  const btnBossEl = document.getElementById('btn-moyu-boss') as HTMLButtonElement | null;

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
  let milestonePopTimer: number | null = null;
  let lastSentBoundsKey = '';

  const petStageEl = document.getElementById('pet-stage');

  const isReportOpen = (): boolean => Boolean(modalEl && !modalEl.classList.contains('hidden'));

  const syncHudBounds = (): void => {
    if (!hudEl || hudEl.classList.contains('hidden') || host.isSuppressed() || currentSnap?.bossConcealed) {
      if (lastSentBoundsKey !== 'null') {
        lastSentBoundsKey = 'null';
        void invoke('set_moyu_hud_bounds', { bounds: null }).catch(() => {});
      }
      return;
    }

    const r = hudEl.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) {
      if (lastSentBoundsKey !== 'null') {
        lastSentBoundsKey = 'null';
        void invoke('set_moyu_hud_bounds', { bounds: null }).catch(() => {});
      }
      return;
    }

    const stageRect = petStageEl?.getBoundingClientRect();
    const baseLeft = stageRect && stageRect.width >= 4 ? stageRect.left : 0;
    const baseTop = stageRect && stageRect.height >= 4 ? stageRect.top : 0;
    const baseW = stageRect && stageRect.width >= 4 ? stageRect.width : Math.max(1, window.innerWidth);
    const baseH = stageRect && stageRect.height >= 4 ? stageRect.height : Math.max(1, window.innerHeight);

    const bounds: [number, number, number, number] = [
      (r.left - baseLeft) / baseW,
      (r.top - baseTop) / baseH,
      (r.right - baseLeft) / baseW,
      (r.bottom - baseTop) / baseH,
    ];
    const key = bounds.map((v) => v.toFixed(4)).join(',');
    if (key === lastSentBoundsKey) return;
    lastSentBoundsKey = key;
    void invoke('set_moyu_hud_bounds', { bounds }).catch(() => {});
  };

  const syncEngineProps = (): void => {
    const eng = host.getActiveEngine();
    if (!eng) return;
    const snap = currentSnap;
    if (!snap || snap.bossConcealed) {
      eng.setMoyuVisualState({
        active: false,
        forcedIdle: false,
        sleepMask: false,
        coffeeCup: false,
        collarTagOverride: false,
        instant: Boolean(snap?.bossConcealed),
      });
      return;
    }
    const fishing = snap.isFishing;
    eng.setMoyuVisualState({
      active: fishing,
      forcedIdle: fishing,
      sleepMask: fishing && snap.settings.propSleepMask,
      coffeeCup: fishing && snap.settings.propCoffeeCup,
      collarTagOverride: fishing && snap.settings.propCollarTagSync,
      collarText: t('moyu.collar_tag_text'),
    });
  };

  const renderHud = (): void => {
    if (!hudEl) return;
    const snap = currentSnap;
    const shouldHide =
      !snap ||
      snap.bossConcealed ||
      !snap.settings.hudVisible ||
      host.isSuppressed();

    hudEl.classList.toggle('boss-concealed', Boolean(snap?.bossConcealed));
    hudEl.classList.toggle('hidden', shouldHide);

    if (shouldHide || !snap) {
      syncHudBounds();
      host.onWin7OverlayChange?.();
      return;
    }

    hudEl.classList.toggle('is-fishing', snap.isFishing);
    hudEl.classList.toggle('in-window', snap.inPaidWindow && !snap.isFishing);

    const hasSalary = snap.settings.annualSalaryCents > 0;
    if (hudAmountEl) {
      if (!hasSalary) {
        hudAmountEl.textContent = `🐟 ${t('moyu.hud_setup_hint')}`;
      } else if (snap.isFishing) {
        hudAmountEl.textContent = t('moyu.hud_fish_haul', {
          amount: formatYuanFromCents(snap.fishEarnedCents),
        });
      } else {
        hudAmountEl.textContent = t('moyu.hud_total_earned', {
          amount: formatYuanFromCents(snap.earnedTotalCents),
        });
      }
    }

    if (hudSubEl) {
      if (!hasSalary) {
        hudSubEl.classList.add('hidden');
      } else if (snap.isFishing) {
        hudSubEl.classList.remove('hidden');
        hudSubEl.textContent = `/ ¥${formatYuanFromCents(snap.earnedTotalCents)}`;
      } else if (snap.fishSeconds > 0) {
        hudSubEl.classList.remove('hidden');
        hudSubEl.textContent = `🐟 ¥${formatYuanFromCents(snap.fishEarnedCents)}`;
      } else {
        hudSubEl.classList.add('hidden');
      }
    }

    if (hudBarEl && hudBarWorkEl && hudBarFishEl) {
      hudBarEl.classList.toggle('hidden', !hasSalary);
      const workPct = Math.max(0, Math.min(100, snap.progressWorkPct));
      const fishPct = Math.max(0, Math.min(100 - workPct, snap.progressFishPct));
      hudBarWorkEl.style.width = `${workPct.toFixed(1)}%`;
      hudBarFishEl.style.width = `${fishPct.toFixed(1)}%`;
    }

    if (btnToggleEl) {
      btnToggleEl.textContent = snap.isFishing ? '⌨️' : '🐟';
      const toggleLabel = snap.isFishing ? t('moyu.btn_back_work') : t('moyu.btn_start_fish');
      btnToggleEl.title = toggleLabel;
      btnToggleEl.setAttribute('aria-label', toggleLabel);
    }
    if (btnReportEl) {
      const reportLabel = t('moyu.btn_open_report');
      btnReportEl.title = reportLabel;
      btnReportEl.setAttribute('aria-label', reportLabel);
    }
    if (btnBossEl) {
      const bossLabel = t('moyu.btn_boss_hide');
      btnBossEl.title = bossLabel;
      btnBossEl.setAttribute('aria-label', bossLabel);
    }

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
      const showUnlogged = report.unloggedSeconds > 0;
      unloggedRowEl.classList.toggle('hidden', !showUnlogged);
      if (showUnlogged) {
        unloggedEl.textContent = formatDurationHm(report.unloggedSeconds);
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
    void invoke('set_moyu_report_open', { open: true }).catch(() => {});
    if (currentSnap?.settings.sfxEnabled ?? true) {
      catAudio.playMoyuStamp();
    }
    renderHud();
    host.onWin7OverlayChange?.();
  };

  const concealImmediately = (): void => {
    if (milestonePopTimer !== null) {
      window.clearTimeout(milestonePopTimer);
      milestonePopTimer = null;
    }
    if (hudPopEl) hudPopEl.classList.add('hidden');
    if (hudEl) hudEl.classList.add('boss-concealed', 'hidden');
    if (modalEl) modalEl.classList.add('boss-concealed', 'hidden');
    statusEl?.classList.add('hidden');

    catAudio.stopAllMoyuAudio();
    lastSentBoundsKey = 'null';
    void invoke('set_moyu_hud_bounds', { bounds: null }).catch(() => {});
    void invoke('set_moyu_report_open', { open: false }).catch(() => {});

    host.getActiveEngine()?.setMoyuVisualState({
      active: false,
      forcedIdle: false,
      sleepMask: false,
      coffeeCup: false,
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
    renderHud();
  };

  // Block pet drag/tap events underneath HUD & modal
  const blockPetPointer = (el: HTMLElement | null): void => {
    if (!el) return;
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  };
  blockPetPointer(hudEl);
  blockPetPointer(cardEl);

  btnToggleEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'hud' })
      .then((snap) => applySnapshot(snap))
      .catch(() => {});
  });

  btnReportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void openReportModal();
  });

  btnBossEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    void invoke<MoyuSnapshot>('trigger_moyu_boss_key')
      .then((snap) => applySnapshot(snap))
      .catch(() => {});
  });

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

  if (typeof ResizeObserver !== 'undefined' && hudEl) {
    const ro = new ResizeObserver(() => {
      syncHudBounds();
    });
    ro.observe(hudEl);
  }

  onLocaleLoaded(() => {
    renderHud();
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
      renderHud();
      syncEngineProps();
    }
  });

  await listen<MoyuMilestoneEvent>('kuro-moyu-milestone', (ev) => {
    if (!ev.payload || currentSnap?.bossConcealed) return;
    host.getActiveEngine()?.triggerMoyuCoinFx(2);
    if (currentSnap?.settings.sfxEnabled && currentSnap?.settings.sfxMilestoneEnabled) {
      catAudio.playMoyuMilestone();
    }
    if (hudPopEl && hudEl && !hudEl.classList.contains('hidden')) {
      hudPopEl.textContent = t('moyu.hud_milestone_pop', { yuan: ev.payload.yuan });
      hudPopEl.classList.remove('hidden');
      if (milestonePopTimer !== null) {
        window.clearTimeout(milestonePopTimer);
      }
      milestonePopTimer = window.setTimeout(() => {
        hudPopEl.classList.add('hidden');
        milestonePopTimer = null;
      }, 2200);
    }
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
    getHudRect: () =>
      hudEl && !hudEl.classList.contains('hidden') ? hudEl.getBoundingClientRect() : null,
    getReportRect: () =>
      isReportOpen() && cardEl ? cardEl.getBoundingClientRect() : null,
    isBossConcealed: () => Boolean(currentSnap?.bossConcealed),
    isReportOpen,
  };
}
