import { invoke, listen } from './tauriBridge';
import { catAudio } from './audio';
import { getActiveLocale, t, onLocaleLoaded } from './i18n';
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
  type MoyuSettings,
  type MoyuSnapshot,
} from './moyuTypes';
import type {
  MoyuDeskPropId,
  MoyuPiggyDisplayState,
  MoyuPropClientRects,
  MoyuTodoDisplayState,
  MoyuVisualOptions,
} from './moyuVisualTypes';
import {
  MOYU_TODO_STORAGE_KEY,
  addTodoItem,
  clearCompletedTodoItems,
  computeTodoSummary,
  deleteTodoItem,
  loadTodoStoreFromStorage,
  rolloverTodoStore,
  saveTodoStoreToStorage,
  togglePinTodoItem,
  toggleTodoItem,
  updateTodoItemText,
  type MoyuTodoStore,
} from './moyuTodo';
import {
  aggregateMoyuPeriodReport,
  computePriceAnchorEquivalence,
  normalizePriceAnchorId,
  type MoyuPeriodReport,
  type MoyuPriceAnchorId,
  type MoyuReportPeriod,
} from './moyuSummary';
import {
  computeOffWorkCountdown,
  computePaydayCountdown,
  createInitialOffWorkRitualState,
  markOffWorkCelebrated,
  nextPiggyScreenMode,
  stepOffWorkRitualState,
  type OffWorkRitualState,
} from './moyuCountdown';
import {
  createInitialWellnessState,
  dismissWellnessPrompt,
  endWellnessBreakEarly,
  formatMmSs,
  normalizeWellnessConfig,
  snoozeWellnessPrompt,
  startWellnessBreak,
  tickWellnessState,
  triggerWellnessPromptNow,
  type WellnessReminderKind,
  type WellnessState,
} from './moyuWellness';
import { formatLocalDateISO } from './webRuntimeState';
import { normalizeOverlayRectForWindow } from './knittingState';

export interface MoyuEngineTarget {
  setMoyuVisualState(opts: MoyuVisualOptions): void;
  setMoyuForcedIdle(enabled: boolean): void;
  triggerMoyuCoinFx(count?: number): void;
  triggerMoyuFishFx(): void;
  triggerMoyuCelebrateFx(): void;
  setMoyuPropHover?(prop: MoyuDeskPropId | null): void;
  triggerMoyuPropTap?(prop: MoyuDeskPropId): void;
  triggerMoyuTodoCheckFx?(allDone?: boolean): void;
  getMoyuPropClientRects?(): MoyuPropClientRects;
}

export interface MoyuHost {
  getActiveEngine: () => MoyuEngineTarget | null;
  isSuppressed: () => boolean;
  onShowToast?: (text: string) => void;
  onWin7OverlayChange?: () => void;
  /** Called whenever floating overlay visibility (wellness prompt / off-work banner / break pill) changes. */
  onOverlayLayoutChange?: () => void;
  /** Open the control panel on the salary form (used by clicking the unset piggy bank). */
  openSalarySettings?: () => void;
}

export interface MoyuController {
  syncEngineProps(): void;
  syncHudBounds(): void;
  setHoveredProp(prop: MoyuDeskPropId | null): void;
  handlePropClick(prop: MoyuDeskPropId, opts?: { shiftKey?: boolean }): void;
  getHudRect(): DOMRect | null;
  getReportRect(): DOMRect | null;
  isBossConcealed(): boolean;
  isReportOpen(): boolean;
  isTodoOpen(): boolean;
  closeTodoPopover(): void;
  hasInteractiveOverlay(): boolean;
}

const OFFWORK_CELEBRATED_KEY = 'moyubox_offwork_celebrated_date_v1';

function readCelebratedDate(): string {
  try {
    return window.localStorage.getItem(OFFWORK_CELEBRATED_KEY) || '';
  } catch {
    return '';
  }
}

function writeCelebratedDate(dateIso: string): void {
  try {
    window.localStorage.setItem(OFFWORK_CELEBRATED_KEY, dateIso);
  } catch {
    // ignore storage errors
  }
}

function getWellnessCopy(
  kind: WellnessReminderKind,
  breakMinutes: number,
): { title: string; body: string } {
  if (kind === 'eyes') {
    return {
      title: t('moyu.wellness_eyes_title'),
      body: t('moyu.wellness_eyes_body', { mins: breakMinutes }),
    };
  }
  if (kind === 'stretch') {
    return {
      title: t('moyu.wellness_stretch_title'),
      body: t('moyu.wellness_stretch_body', { mins: breakMinutes }),
    };
  }
  return {
    title: t('moyu.wellness_hydrate_title'),
    body: t('moyu.wellness_hydrate_body', { mins: breakMinutes }),
  };
}

export async function initMoyuController(host: MoyuHost): Promise<MoyuController> {
  const tooltipEl = document.getElementById('moyu-prop-tooltip') as HTMLDivElement | null;

  // Wellness & Off-Work overlay elements
  const wellnessBubbleEl = document.getElementById('moyu-wellness-bubble') as HTMLDivElement | null;
  const wellnessTitleEl = document.getElementById('moyu-wellness-title') as HTMLSpanElement | null;
  const wellnessBodyEl = document.getElementById('moyu-wellness-body') as HTMLParagraphElement | null;
  const btnWellnessStartEl = document.getElementById('btn-moyu-wellness-start') as HTMLButtonElement | null;
  const btnWellnessSnoozeEl = document.getElementById('btn-moyu-wellness-snooze') as HTMLButtonElement | null;
  const btnWellnessDismissEl = document.getElementById('btn-moyu-wellness-dismiss') as HTMLButtonElement | null;

  const breakPillEl = document.getElementById('moyu-break-pill') as HTMLDivElement | null;
  const breakTextEl = document.getElementById('moyu-break-text') as HTMLSpanElement | null;
  const btnBreakEndEl = document.getElementById('btn-moyu-break-end') as HTMLButtonElement | null;

  const offworkBannerEl = document.getElementById('moyu-offwork-banner') as HTMLDivElement | null;
  const offworkTextEl = document.getElementById('moyu-offwork-text') as HTMLSpanElement | null;
  const btnOffworkReceiptEl = document.getElementById('btn-moyu-offwork-receipt') as HTMLButtonElement | null;
  const btnOffworkCloseEl = document.getElementById('btn-moyu-offwork-close') as HTMLButtonElement | null;
  const santaHatBubbleEl = document.getElementById('santa-hat-bubble') as HTMLDivElement | null;

  // Receipt modal elements
  const modalEl = document.getElementById('moyu-report-modal') as HTMLDivElement | null;
  const cardEl = document.getElementById('moyu-receipt-card') as HTMLDivElement | null;
  const reportTitleEl = document.getElementById('moyu-report-title') as HTMLHeadingElement | null;
  const reportHeroLabelEl = document.getElementById('moyu-report-hero-label') as HTMLSpanElement | null;
  const reportTargetLabelEl = document.getElementById('moyu-report-target-label') as HTMLSpanElement | null;
  const btnCloseTopEl = document.getElementById('btn-moyu-report-close') as HTMLButtonElement | null;
  const btnDismissEl = document.getElementById('btn-moyu-report-dismiss') as HTMLButtonElement | null;
  const btnExportEl = document.getElementById('btn-moyu-report-export') as HTMLButtonElement | null;
  const dateSelectEl = document.getElementById('moyu-report-date-select') as HTMLSelectElement | null;
  const rangeEl = document.getElementById('moyu-report-range') as HTMLSpanElement | null;
  const codeEl = document.getElementById('moyu-report-code') as HTMLSpanElement | null;
  const earnedEl = document.getElementById('moyu-report-earned') as HTMLSpanElement | null;
  const barWorkEl = document.getElementById('moyu-report-bar-work') as HTMLSpanElement | null;
  const barFishEl = document.getElementById('moyu-report-bar-fish') as HTMLSpanElement | null;
  const anchorTextEl = document.getElementById('moyu-report-anchor-text') as HTMLSpanElement | null;
  const workEl = document.getElementById('moyu-report-work') as HTMLSpanElement | null;
  const fishEl = document.getElementById('moyu-report-fish') as HTMLSpanElement | null;
  const dailyEl = document.getElementById('moyu-report-daily') as HTMLSpanElement | null;
  const ratioEl = document.getElementById('moyu-report-ratio') as HTMLSpanElement | null;
  const daysRowEl = document.getElementById('moyu-report-days-row') as HTMLDivElement | null;
  const daysEl = document.getElementById('moyu-report-days') as HTMLSpanElement | null;
  const bestRowEl = document.getElementById('moyu-report-best-row') as HTMLDivElement | null;
  const bestEl = document.getElementById('moyu-report-best') as HTMLSpanElement | null;
  const unloggedRowEl = document.getElementById('moyu-report-unlogged-row') as HTMLDivElement | null;
  const unloggedEl = document.getElementById('moyu-report-unlogged') as HTMLSpanElement | null;
  const keysRowEl = document.getElementById('moyu-report-keys-row') as HTMLDivElement | null;
  const keysEl = document.getElementById('moyu-report-keys') as HTMLSpanElement | null;
  const chartEl = document.getElementById('moyu-report-chart') as HTMLDivElement | null;
  const badgeEl = document.getElementById('moyu-report-badge') as HTMLImageElement | null;
  const rankEl = document.getElementById('moyu-report-rank') as HTMLSpanElement | null;
  const quoteEl = document.getElementById('moyu-report-quote') as HTMLParagraphElement | null;
  const statusEl = document.getElementById('moyu-report-status') as HTMLDivElement | null;
  const periodTabBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-reportperiod]'),
  );
  const anchorMiniBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-receiptanchor]'),
  );

  // Today Todo popover elements
  const todoPopoverEl = document.getElementById('moyu-todo-popover') as HTMLDivElement | null;
  const todoDateEl = document.getElementById('moyu-todo-date') as HTMLSpanElement | null;
  const todoCountEl = document.getElementById('moyu-todo-count') as HTMLSpanElement | null;
  const todoProgressFillEl = document.getElementById(
    'moyu-todo-progress-fill',
  ) as HTMLDivElement | null;
  const btnTodoCloseEl = document.getElementById('btn-moyu-todo-close') as HTMLButtonElement | null;
  const todoFormEl = document.getElementById('moyu-todo-form') as HTMLFormElement | null;
  const todoInputEl = document.getElementById('moyu-todo-input') as HTMLInputElement | null;
  const todoEmptyEl = document.getElementById('moyu-todo-empty') as HTMLDivElement | null;
  const todoListEl = document.getElementById('moyu-todo-list') as HTMLUListElement | null;
  const todoFootEl = document.getElementById('moyu-todo-foot') as HTMLDivElement | null;
  const btnTodoClearEl = document.getElementById('btn-moyu-todo-clear') as HTMLButtonElement | null;

  let currentSnap: MoyuSnapshot | null = null;
  let currentPeriod: MoyuReportPeriod = 'day';
  let currentAnchorDate = formatLocalDateISO();
  let reportRenderEpoch = 0;

  interface ActivityDaySnapshot {
    date: string;
    totalKeys: number;
    totalClicks: number;
    peakHour: number;
    clockOutAt: string | null;
  }
  let cachedHistoryReports: MoyuDailyReport[] = [];
  let currentSummary: MoyuPeriodReport | null = null;
  let prevFishing: boolean | null = null;
  let prevBossConcealed = false;
  let milestoneFlashText: string | null = null;
  let milestoneFlashTimer: number | null = null;
  let hoveredProp: MoyuDeskPropId | null = null;
  let lastSentBoundsKey = '';

  // Wellness & Off-Work runtime state
  let wellnessState: WellnessState = createInitialWellnessState(formatLocalDateISO());
  let offWorkRitualState: OffWorkRitualState = createInitialOffWorkRitualState(readCelebratedDate());
  let offWorkBannerOpen = false;
  let pendingDayCompleteReport: MoyuDailyReport | null = null;

  // Today Todo state
  let todoStore: MoyuTodoStore = loadTodoStoreFromStorage(
    typeof window !== 'undefined' ? window.localStorage : null,
    formatLocalDateISO(),
  );
  let todoPopoverOpen = false;
  let todoAnimToken = 0;
  let todoCloseTimer: number | null = null;
  let editingTodoId: string | null = null;

  const petStageEl = document.getElementById('pet-stage');
  const isPreviewEmbed = (): boolean =>
    document.documentElement.classList.contains('pet-preview-embed');

  const isReportOpen = (): boolean => Boolean(modalEl && !modalEl.classList.contains('hidden'));
  const isTodoOpen = (): boolean =>
    Boolean(
      todoPopoverOpen &&
        todoPopoverEl &&
        !todoPopoverEl.classList.contains('hidden') &&
        !todoPopoverEl.classList.contains('is-closing'),
    );
  const isWellnessPromptVisible = (): boolean =>
    Boolean(wellnessBubbleEl && !wellnessBubbleEl.classList.contains('hidden'));
  const isBreakPillVisible = (): boolean =>
    Boolean(breakPillEl && !breakPillEl.classList.contains('hidden'));
  const isOffWorkBannerVisible = (): boolean =>
    Boolean(offworkBannerEl && !offworkBannerEl.classList.contains('hidden'));

  const hasInteractiveOverlay = (): boolean =>
    isReportOpen() ||
    isTodoOpen() ||
    isWellnessPromptVisible() ||
    isBreakPillVisible() ||
    isOffWorkBannerVisible();

  const currentWellnessConfig = () =>
    normalizeWellnessConfig({
      enabled: currentSnap?.settings.wellnessEnabled ?? true,
      intervalMinutes: currentSnap?.settings.wellnessIntervalMinutes ?? 45,
      breakMinutes: currentSnap?.settings.wellnessBreakMinutes ?? 5,
    });

  const renderWellnessOverlays = (): void => {
    const concealed = Boolean(currentSnap?.bossConcealed) || host.isSuppressed();
    const cfg = currentWellnessConfig();
    const prevVisibleKey = `${isWellnessPromptVisible() ? 1 : 0}${isBreakPillVisible() ? 1 : 0}${isOffWorkBannerVisible() ? 1 : 0}`;

    if (wellnessBubbleEl) {
      const showPrompt = !concealed && !isReportOpen() && wellnessState.phase === 'prompting';
      wellnessBubbleEl.classList.toggle('hidden', !showPrompt);
      if (showPrompt) {
        const copy = getWellnessCopy(wellnessState.currentKind, cfg.breakMinutes);
        if (wellnessTitleEl) wellnessTitleEl.textContent = copy.title;
        if (wellnessBodyEl) wellnessBodyEl.textContent = copy.body;
        if (btnWellnessStartEl) {
          btnWellnessStartEl.textContent = t('moyu.wellness_start_btn', { mins: cfg.breakMinutes });
        }
        if (btnWellnessSnoozeEl) {
          btnWellnessSnoozeEl.textContent = t('moyu.wellness_snooze_btn');
        }
      }
    }

    if (breakPillEl) {
      const showBreak = !concealed && wellnessState.phase === 'on_break';
      breakPillEl.classList.toggle('hidden', !showBreak);
      if (showBreak && breakTextEl) {
        breakTextEl.textContent = t('moyu.wellness_breaking_pill', {
          time: formatMmSs(wellnessState.breakRemainingSeconds),
        });
      }
    }

    if (offworkBannerEl) {
      const showOffwork = !concealed && !isReportOpen() && offWorkBannerOpen;
      offworkBannerEl.classList.toggle('hidden', !showOffwork);
      if (showOffwork && offworkTextEl) {
        offworkTextEl.textContent = t('moyu.offwork_celebrate_text');
      }
    }

    const nextVisibleKey = `${isWellnessPromptVisible() ? 1 : 0}${isBreakPillVisible() ? 1 : 0}${isOffWorkBannerVisible() ? 1 : 0}`;
    if (nextVisibleKey !== prevVisibleKey) {
      host.onOverlayLayoutChange?.();
    }
  };

  const buildPiggyDisplayState = (
    snap: MoyuSnapshot | null,
    visible: boolean,
  ): MoyuPiggyDisplayState => {
    const now = new Date();
    const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const settings = snap?.settings;
    const offwork = settings
      ? computeOffWorkCountdown({
          secOfDay,
          workStartMinute: settings.workStartMinute,
          workEndMinute: settings.workEndMinute,
          lunchEnabled: settings.lunchEnabled,
          lunchStartMinute: settings.lunchStartMinute,
          lunchEndMinute: settings.lunchEndMinute,
        })
      : null;
    const payday = settings ? computePaydayCountdown(now, settings.paydayDay) : null;

    return {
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
      screenMode: settings?.piggyScreenMode ?? 'earnings',
      offWorkRemainingSec: offwork?.remainingSeconds ?? null,
      offWorkPhase: offwork?.phase ?? 'working',
      paydayDaysLeft: payday?.daysLeft ?? 0,
      paydayDay: payday?.paydayDay ?? 15,
      paydayIsToday: payday?.isPaydayToday ?? false,
      breakRemainingSec:
        wellnessState.phase === 'on_break' ? wellnessState.breakRemainingSeconds : null,
      isEnglish: !getActiveLocale().toLowerCase().startsWith('zh'),
    };
  };

  const buildTodoDisplayState = (visible: boolean): MoyuTodoDisplayState => {
    const summary = computeTodoSummary(todoStore, 3);
    return {
      visible,
      totalCount: summary.totalCount,
      doneCount: summary.doneCount,
      pendingCount: summary.pendingCount,
      allDone: summary.allDone,
      topLines: summary.topLines,
      hiddenPendingCount: summary.hiddenPendingCount,
      isEnglish: !getActiveLocale().toLowerCase().startsWith('zh'),
    };
  };

  const formatTodoDateBadge = (iso: string): string => {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[1]}.${parts[2]}`;
  };

  const applyTodoStandOriginVars = (): void => {
    if (!todoPopoverEl) return;
    const popRect = todoPopoverEl.getBoundingClientRect();
    const standRect = host.getActiveEngine()?.getMoyuPropClientRects?.()?.todo ?? null;
    if (popRect.width < 12 || popRect.height < 12) {
      todoPopoverEl.style.setProperty('--todo-origin-dx', '28px');
      todoPopoverEl.style.setProperty('--todo-origin-dy', '36px');
      todoPopoverEl.style.setProperty('--todo-origin-scale', '0.24');
      return;
    }
    const popCx = popRect.left + popRect.width * 0.5;
    const popCy = popRect.top + popRect.height * 0.5;
    if (standRect && standRect.width >= 6 && standRect.height >= 6) {
      const standCx = standRect.left + standRect.width * 0.5;
      const standCy = standRect.top + standRect.height * 0.5;
      const dx = Math.round(standCx - popCx);
      const dy = Math.round(standCy - popCy);
      const scale = Math.max(
        0.16,
        Math.min(0.4, standRect.width / Math.max(1, popRect.width)),
      );
      todoPopoverEl.style.setProperty('--todo-origin-dx', `${dx}px`);
      todoPopoverEl.style.setProperty('--todo-origin-dy', `${dy}px`);
      todoPopoverEl.style.setProperty('--todo-origin-scale', scale.toFixed(3));
    } else {
      todoPopoverEl.style.setProperty('--todo-origin-dx', '34px');
      todoPopoverEl.style.setProperty('--todo-origin-dy', '42px');
      todoPopoverEl.style.setProperty('--todo-origin-scale', '0.24');
    }
  };

  const renderTodoPopover = (): void => {
    if (!todoPopoverEl) return;
    const concealed = Boolean(currentSnap?.bossConcealed) || host.isSuppressed();
    const standStyle = currentSnap?.settings.todoStandStyle ?? 'classic';
    todoPopoverEl.dataset.todostyle = standStyle;
    todoPopoverEl.classList.toggle('theme-cyber', standStyle === 'cyber');
    if (!todoPopoverOpen || concealed || isReportOpen()) {
      if (!todoPopoverEl.classList.contains('is-closing')) {
        todoPopoverEl.classList.add('hidden');
      }
      return;
    }

    todoPopoverEl.classList.remove('hidden');
    const summary = computeTodoSummary(todoStore, 3);
    if (todoDateEl) {
      todoDateEl.textContent = formatTodoDateBadge(todoStore.date || formatLocalDateISO());
    }
    if (todoCountEl) {
      todoCountEl.textContent = `${summary.doneCount}/${summary.totalCount}`;
    }
    if (todoProgressFillEl) {
      const pct =
        summary.totalCount > 0 ? Math.round((summary.doneCount / summary.totalCount) * 100) : 0;
      todoProgressFillEl.style.width = `${pct}%`;
    }
    if (todoEmptyEl) {
      todoEmptyEl.classList.toggle('hidden', summary.totalCount > 0);
    }
    if (todoFootEl) {
      todoFootEl.classList.toggle('hidden', summary.doneCount === 0);
    }
    if (todoListEl) {
      todoListEl.classList.toggle('hidden', summary.totalCount === 0);
      todoListEl.innerHTML = '';
      for (const item of todoStore.items) {
        const li = document.createElement('li');
        li.className = 'moyu-todo-item';
        if (item.pinned && !item.done) li.classList.add('is-pinned');
        if (item.done) li.classList.add('is-done');
        li.dataset.todoId = item.id;

        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = 'moyu-todo-check';
        checkBtn.setAttribute('aria-pressed', item.done ? 'true' : 'false');
        checkBtn.setAttribute(
          'aria-label',
          item.done ? `Reopen "${item.text}"` : `Complete "${item.text}"`,
        );
        checkBtn.textContent = item.done ? '✓' : '';
        checkBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          editingTodoId = null;
          const res = toggleTodoItem(todoStore, item.id, Date.now(), formatLocalDateISO());
          persistTodoStore(res.store);
          if (res.justCompleted) {
            if (currentSnap?.settings.sfxEnabled ?? true) {
              catAudio.playTodoCheck(res.allDoneNow);
            }
            host.getActiveEngine()?.triggerMoyuTodoCheckFx?.(res.allDoneNow);
            if (res.allDoneNow) {
              host.onShowToast?.(t('moyu.todo_all_done_toast'));
            }
          }
        });
        li.appendChild(checkBtn);

        if (editingTodoId === item.id) {
          const editInput = document.createElement('input');
          editInput.type = 'text';
          editInput.className = 'moyu-todo-edit-input';
          editInput.maxLength = 60;
          editInput.value = item.text;
          editInput.setAttribute('aria-label', `Edit "${item.text}"`);
          let finished = false;
          const commitEdit = () => {
            if (finished) return;
            finished = true;
            editingTodoId = null;
            const res = updateTodoItemText(todoStore, item.id, editInput.value, formatLocalDateISO());
            if (res.updated) {
              persistTodoStore(res.store);
            } else {
              renderTodoPopover();
            }
          };
          const cancelEdit = () => {
            if (finished) return;
            finished = true;
            editingTodoId = null;
            renderTodoPopover();
          };
          editInput.addEventListener('keydown', (ev) => {
            ev.stopPropagation();
            if (ev.key === 'Enter') {
              ev.preventDefault();
              commitEdit();
            } else if (ev.key === 'Escape') {
              ev.preventDefault();
              cancelEdit();
            }
          });
          editInput.addEventListener('blur', commitEdit);
          li.appendChild(editInput);
          requestAnimationFrame(() => {
            editInput.focus();
            editInput.select();
          });
        } else {
          const textBtn = document.createElement('button');
          textBtn.type = 'button';
          textBtn.className = 'moyu-todo-text-btn';
          textBtn.textContent = item.text;
          textBtn.title = `${item.text} (${t('moyu.todo_edit_title')})`;
          textBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            editingTodoId = item.id;
            renderTodoPopover();
          });
          li.appendChild(textBtn);
        }

        const actions = document.createElement('div');
        actions.className = 'moyu-todo-item-actions';

        if (!item.done) {
          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'moyu-todo-pin-btn';
          if (item.pinned) pinBtn.classList.add('active');
          pinBtn.title = item.pinned ? t('moyu.todo_unpin_title') : t('moyu.todo_pin_title');
          pinBtn.setAttribute(
            'aria-label',
            `${item.pinned ? 'Unpin' : 'Pin'} "${item.text}"`,
          );
          pinBtn.setAttribute('aria-pressed', item.pinned ? 'true' : 'false');
          pinBtn.textContent = item.pinned ? '★' : '☆';
          pinBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            editingTodoId = null;
            const res = togglePinTodoItem(todoStore, item.id, formatLocalDateISO());
            persistTodoStore(res.store);
          });
          actions.appendChild(pinBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'moyu-todo-del-btn';
        delBtn.title = t('moyu.todo_delete_title');
        delBtn.setAttribute('aria-label', `Delete "${item.text}"`);
        delBtn.textContent = '×';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (editingTodoId === item.id) editingTodoId = null;
          const res = deleteTodoItem(todoStore, item.id, formatLocalDateISO());
          persistTodoStore(res.store);
        });
        actions.appendChild(delBtn);

        li.appendChild(actions);
        todoListEl.appendChild(li);
      }
    }
  };

  const persistTodoStore = (next: MoyuTodoStore): void => {
    todoStore = next;
    saveTodoStoreToStorage(todoStore, typeof window !== 'undefined' ? window.localStorage : null);
    renderTodoPopover();
    syncEngineProps();
  };

  const finalizeTodoHidden = (token: number): void => {
    if (token !== todoAnimToken || todoPopoverOpen || !todoPopoverEl) return;
    if (todoCloseTimer !== null) {
      window.clearTimeout(todoCloseTimer);
      todoCloseTimer = null;
    }
    todoPopoverEl.classList.remove('is-closing', 'is-opening');
    todoPopoverEl.classList.add('hidden');
    syncHudBounds();
    host.onWin7OverlayChange?.();
  };

  const closeTodoPopover = (instant = false): void => {
    if (
      !todoPopoverOpen &&
      (!todoPopoverEl ||
        todoPopoverEl.classList.contains('hidden') ||
        todoPopoverEl.classList.contains('is-closing'))
    ) {
      return;
    }
    todoPopoverOpen = false;
    editingTodoId = null;
    todoAnimToken += 1;
    const token = todoAnimToken;
    if (todoCloseTimer !== null) {
      window.clearTimeout(todoCloseTimer);
      todoCloseTimer = null;
    }
    void invoke('set_moyu_todo_open', { open: false }).catch(() => {});

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (instant || reducedMotion || !todoPopoverEl || todoPopoverEl.classList.contains('hidden')) {
      todoPopoverEl?.classList.remove('is-opening', 'is-closing');
      todoPopoverEl?.classList.add('hidden');
      syncHudBounds();
      host.onWin7OverlayChange?.();
      return;
    }

    todoPopoverEl.classList.remove('is-opening');
    applyTodoStandOriginVars();
    void todoPopoverEl.offsetWidth;
    todoPopoverEl.classList.add('is-closing');
    host.getActiveEngine()?.triggerMoyuPropTap?.('todo');

    const onEnd = (ev: AnimationEvent) => {
      if (ev.target !== todoPopoverEl) return;
      todoPopoverEl.removeEventListener('animationend', onEnd);
      finalizeTodoHidden(token);
    };
    todoPopoverEl.addEventListener('animationend', onEnd);
    todoCloseTimer = window.setTimeout(() => {
      todoPopoverEl.removeEventListener('animationend', onEnd);
      finalizeTodoHidden(token);
    }, 310);
  };

  const openTodoPopover = (): void => {
    if (!todoPopoverEl) return;
    const todayIso = formatLocalDateISO();
    const rolled = rolloverTodoStore(todoStore, todayIso);
    if (rolled.changed) {
      todoStore = rolled.store;
      saveTodoStoreToStorage(todoStore, typeof window !== 'undefined' ? window.localStorage : null);
    }
    todoAnimToken += 1;
    const token = todoAnimToken;
    if (todoCloseTimer !== null) {
      window.clearTimeout(todoCloseTimer);
      todoCloseTimer = null;
    }
    todoPopoverOpen = true;
    editingTodoId = null;
    hoveredProp = null;
    tooltipEl?.classList.add('hidden');

    todoPopoverEl.classList.remove('is-closing', 'is-opening', 'hidden');
    renderTodoPopover();
    applyTodoStandOriginVars();
    void todoPopoverEl.offsetWidth;
    todoPopoverEl.classList.add('is-opening');

    const finishOpen = () => {
      if (token !== todoAnimToken || !todoPopoverOpen) return;
      todoPopoverEl.classList.remove('is-opening');
      syncHudBounds();
    };
    const onOpenEnd = (ev: AnimationEvent) => {
      if (ev.target !== todoPopoverEl) return;
      todoPopoverEl.removeEventListener('animationend', onOpenEnd);
      finishOpen();
    };
    todoPopoverEl.addEventListener('animationend', onOpenEnd);
    window.setTimeout(() => {
      todoPopoverEl.removeEventListener('animationend', onOpenEnd);
      finishOpen();
    }, 410);

    void invoke('set_moyu_todo_open', { open: true }).catch(() => {});
    syncHudBounds();
    host.onWin7OverlayChange?.();
    requestAnimationFrame(() => {
      todoInputEl?.focus();
    });
  };

  const renderTooltip = (): void => {
    if (!tooltipEl) return;
    const snap = currentSnap;
    if (
      hoveredProp === null ||
      host.isSuppressed() ||
      isReportOpen() ||
      isTodoOpen() ||
      !snap ||
      snap.bossConcealed
    ) {
      tooltipEl.classList.add('hidden');
      return;
    }

    const rects = host.getActiveEngine()?.getMoyuPropClientRects?.();
    const propRect =
      hoveredProp === 'piggy'
        ? rects?.piggy
        : hoveredProp === 'todo'
          ? rects?.todo
          : rects?.coffee;
    if (!propRect || propRect.width < 4 || propRect.height < 4) {
      tooltipEl.classList.add('hidden');
      return;
    }

    let tipText = '';
    if (hoveredProp === 'coffee') {
      tipText = snap.isFishing ? t('moyu.prop_coffee_stop_tip') : t('moyu.prop_coffee_start_tip');
    } else if (hoveredProp === 'todo') {
      const summary = computeTodoSummary(todoStore, 3);
      if (summary.totalCount === 0) {
        tipText = t('moyu.todo_prop_tip_empty');
      } else if (summary.allDone) {
        tipText = t('moyu.todo_prop_tip_done', { total: summary.totalCount });
      } else {
        tipText = t('moyu.todo_prop_tip_count', {
          done: summary.doneCount,
          total: summary.totalCount,
          pending: summary.pendingCount,
        });
      }
    } else if (snap.settings.annualSalaryCents <= 0 && snap.settings.piggyScreenMode === 'earnings') {
      tipText = t('moyu.prop_piggy_setup_tip');
    } else {
      const now = new Date();
      const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      const offwork = computeOffWorkCountdown({
        secOfDay,
        workStartMinute: snap.settings.workStartMinute,
        workEndMinute: snap.settings.workEndMinute,
        lunchEnabled: snap.settings.lunchEnabled,
        lunchStartMinute: snap.settings.lunchStartMinute,
        lunchEndMinute: snap.settings.lunchEndMinute,
      });
      const payday = computePaydayCountdown(now, snap.settings.paydayDay);
      const isZhLocale = getActiveLocale().toLowerCase().startsWith('zh');
      const offLabel = offwork.isOffWork
        ? t('moyu.countdown_offwork_done')
        : offwork.phase === 'before_work'
          ? isZhLocale
            ? `距上班 ${offwork.formattedCompact}`
            : `Shift in ${offwork.formattedCompact}`
          : t('moyu.countdown_offwork_short', { time: offwork.formattedCompact });
      const paydayLabel = payday.isPaydayToday
        ? t('moyu.countdown_payday_today')
        : t('moyu.countdown_payday_short', { days: payday.daysLeft });

      if (snap.settings.piggyScreenMode === 'offwork') {
        tipText = `${offLabel} · ${paydayLabel} · ${t('moyu.piggy_shift_cycle_hint')}`;
      } else if (snap.settings.piggyScreenMode === 'payday') {
        tipText = `${paydayLabel} · ${offLabel} · ${t('moyu.piggy_shift_cycle_hint')}`;
      } else if (snap.isFishing) {
        tipText = `${t('moyu.prop_piggy_tip_fishing', {
          fish: formatYuanFromCents(snap.fishEarnedCents),
          total: formatYuanFromCents(snap.earnedTotalCents),
        })} · ${offLabel}`;
      } else if (snap.fishSeconds > 0) {
        tipText = `${t('moyu.prop_piggy_tip_with_fish', {
          total: formatYuanFromCents(snap.earnedTotalCents),
          fish: formatYuanFromCents(snap.fishEarnedCents),
        })} · ${offLabel}`;
      } else {
        tipText = `${t('moyu.prop_piggy_tip', {
          total: formatYuanFromCents(snap.earnedTotalCents),
        })} · ${offLabel}`;
      }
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
    if (isPreviewEmbed() || isReportOpen()) {
      if (lastSentBoundsKey !== '') {
        lastSentBoundsKey = '';
        void invoke('set_moyu_hud_bounds', { rects: [] }).catch(() => {});
      }
      renderTooltip();
      return;
    }

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const windowRect = {
      left: 0,
      top: 0,
      right: vw,
      bottom: vh,
      width: vw,
      height: vh,
    };

    const moyuInteractive = Boolean(currentSnap && !currentSnap.bossConcealed && !host.isSuppressed());
    const rects = moyuInteractive ? host.getActiveEngine()?.getMoyuPropClientRects?.() : null;
    const normalized = rects ? normalizePropRectsForStage(rects, windowRect, 4) : [];

    // Include interactive pet-window bubbles/banners in full-window normalized coords so clicks
    // NEVER pass through transparent window regions (including the upward bubble headroom apron).
    const overlayEls: Array<HTMLElement | null> = moyuInteractive
      ? [santaHatBubbleEl, wellnessBubbleEl, breakPillEl, offworkBannerEl, todoPopoverEl]
      : [santaHatBubbleEl];
    for (const el of overlayEls) {
      if (!el || el.classList.contains('hidden') || el.classList.contains('is-closing')) continue;
      const norm = normalizeOverlayRectForWindow(el.getBoundingClientRect(), vw, vh, 8);
      if (norm) {
        normalized.push(norm);
      }
    }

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
      if (todoPopoverOpen || (todoPopoverEl && !todoPopoverEl.classList.contains('hidden'))) {
        closeTodoPopover(true);
      }
      renderWellnessOverlays();
      eng.setMoyuVisualState({
        active: false,
        forcedIdle: false,
        sleepMask: false,
        coffeeCup: false,
        coffeeSteaming: false,
        piggyBank: buildPiggyDisplayState(null, false),
        todoDisplay: buildTodoDisplayState(false),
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
    const showTodo = !suppressed && snap.settings.propTodoStand !== false;
    if (
      !showTodo &&
      (todoPopoverOpen || (todoPopoverEl && !todoPopoverEl.classList.contains('hidden')))
    ) {
      closeTodoPopover(true);
    } else if (todoPopoverOpen) {
      renderTodoPopover();
    }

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
      todoStandStyle: snap.settings.todoStandStyle,
      todoDisplay: buildTodoDisplayState(showTodo),
      collarTagOverride: fishing && snap.settings.propCollarTagSync,
      collarText: t('moyu.collar_tag_text'),
    });

    renderWellnessOverlays();
    requestAnimationFrame(() => {
      syncHudBounds();
      host.onWin7OverlayChange?.();
    });
  };

  const renderAnchorSection = (summary: MoyuPeriodReport): void => {
    const activeAnchor: MoyuPriceAnchorId = normalizePriceAnchorId(
      currentSnap?.settings.priceAnchorId ?? 'americano',
    );
    const res = computePriceAnchorEquivalence({
      cents: summary.fishEarnedCents,
      anchorId: activeAnchor,
      customName: currentSnap?.settings.customAnchorName,
      customPriceYuan: currentSnap?.settings.customAnchorPriceYuan,
      locale: getActiveLocale(),
    });
    if (anchorTextEl) {
      anchorTextEl.textContent = res.summaryText;
    }
    for (const btn of anchorMiniBtns) {
      const id = btn.dataset.receiptanchor;
      const active = id === activeAnchor;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  };

  const renderSummaryCard = (summary: MoyuPeriodReport): void => {
    currentSummary = summary;
    const isMultiDay = summary.period !== 'day';

    for (const btn of periodTabBtns) {
      const active = btn.dataset.reportperiod === summary.period;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    if (reportTitleEl) {
      reportTitleEl.textContent = t(
        summary.period === 'week'
          ? 'moyu.report_title_week'
          : summary.period === 'month'
            ? 'moyu.report_title_month'
            : 'moyu.report_title',
      );
    }
    if (reportHeroLabelEl) {
      reportHeroLabelEl.textContent = t(
        summary.period === 'week'
          ? 'moyu.report_earned_week'
          : summary.period === 'month'
            ? 'moyu.report_earned_month'
            : 'moyu.report_earned_total',
      );
    }
    if (reportTargetLabelEl) {
      reportTargetLabelEl.textContent = t(
        isMultiDay ? 'moyu.report_period_target' : 'moyu.report_daily_salary',
      );
    }

    if (codeEl) codeEl.textContent = summary.code;
    if (rangeEl) {
      rangeEl.textContent = summary.rangeLabel;
      rangeEl.classList.toggle('hidden', !isMultiDay);
    }
    if (dateSelectEl) {
      dateSelectEl.classList.toggle('hidden', isMultiDay);
    }

    if (earnedEl) earnedEl.textContent = `¥${formatYuanFromCents(summary.earnedTotalCents)}`;

    const stdSecs = Math.max(1, summary.standardTotalSeconds);
    const workPct = Math.min(100, (summary.workSeconds / stdSecs) * 100);
    const fishPct = Math.min(100 - workPct, (summary.fishSeconds / stdSecs) * 100);
    if (barWorkEl) barWorkEl.style.width = `${workPct.toFixed(1)}%`;
    if (barFishEl) barFishEl.style.width = `${fishPct.toFixed(1)}%`;

    renderAnchorSection(summary);

    if (workEl) {
      workEl.textContent = `¥${formatYuanFromCents(summary.workEarnedCents)} (${formatDurationHm(summary.workSeconds)})`;
    }
    if (fishEl) {
      fishEl.textContent = `¥${formatYuanFromCents(summary.fishEarnedCents)} (${formatDurationHm(summary.fishSeconds)})`;
    }
    if (dailyEl) {
      dailyEl.textContent = `¥${formatYuanFromCents(summary.targetTotalCents)}`;
    }
    if (ratioEl) {
      ratioEl.textContent = `${summary.fishRatioPct.toFixed(1)}%`;
    }

    if (daysRowEl && daysEl) {
      daysRowEl.classList.toggle('hidden', !isMultiDay);
      if (isMultiDay) {
        daysEl.textContent = t('moyu.report_active_streak_val', {
          days: summary.activeDays,
          streak: summary.streakDays,
        });
      }
    }

    if (bestRowEl && bestEl) {
      const showBest = isMultiDay && Boolean(summary.bestFishDay);
      bestRowEl.classList.toggle('hidden', !showBest);
      if (showBest && summary.bestFishDay) {
        bestEl.textContent = `${summary.bestFishDay.date.slice(5)} · ¥${formatYuanFromCents(summary.bestFishDay.fishEarnedCents)}`;
      }
    }

    if (unloggedRowEl && unloggedEl) {
      if (!isMultiDay && summary.unloggedSeconds > 60) {
        unloggedRowEl.classList.remove('hidden');
        unloggedEl.textContent = formatDurationHm(summary.unloggedSeconds);
      } else {
        unloggedRowEl.classList.add('hidden');
      }
    }

    // Activity telemetry row (keystroke count + peak hour) — day period only.
    reportRenderEpoch += 1;
    const renderEpoch = reportRenderEpoch;
    if (keysRowEl && keysEl) {
      keysRowEl.classList.add('hidden');
      if (!isMultiDay) {
        void invoke<ActivityDaySnapshot | null>('activity_get_day', {
          date: currentAnchorDate || null,
        })
          .then((snap) => {
            if (renderEpoch !== reportRenderEpoch || !keysRowEl || !keysEl) return;
            const total = snap?.totalKeys ?? 0;
            const punched = snap?.clockOutAt ?? null;
            if (total <= 0 && !punched) return;
            if (total <= 0 && punched) {
              const isZhLocale = getActiveLocale().toLowerCase().startsWith('zh');
              keysEl.textContent = isZhLocale ? `打卡 ${punched}` : `Clocked out ${punched}`;
            } else {
              const keysText = total.toLocaleString(getActiveLocale() || undefined);
              const hour = String(snap?.peakHour ?? 0);
              keysEl.textContent = punched
                ? t('moyu.report_keys_value_punched', { keys: keysText, hour, time: punched })
                : t('moyu.report_keys_value', { keys: keysText, hour });
            }
            keysRowEl.classList.remove('hidden');
          })
          .catch(() => {});
      }
    }

    // Mini period daily stacked bar chart
    if (chartEl) {
      const pts = summary.dailyPoints.slice(-7);
      const showChart = isMultiDay && pts.length > 0;
      chartEl.classList.toggle('hidden', !showChart);
      chartEl.innerHTML = '';
      if (showChart) {
        const maxCents = Math.max(1, ...pts.map((p) => p.earnedTotalCents));
        for (const pt of pts) {
          const col = document.createElement('div');
          col.className = 'moyu-chart-col';
          col.title = `${pt.date} · ${t('moyu.report_fish_part')} ¥${formatYuanFromCents(pt.fishEarnedCents)}`;

          const track = document.createElement('div');
          track.className = 'moyu-chart-bar-track';

          const totalPct = Math.max(8, Math.round((pt.earnedTotalCents / maxCents) * 100));
          const fishShare = pt.earnedTotalCents > 0 ? pt.fishEarnedCents / pt.earnedTotalCents : 0;
          const fishPctH = Math.round(totalPct * fishShare);
          const workPctH = Math.max(0, totalPct - fishPctH);

          const workSeg = document.createElement('span');
          workSeg.className = 'moyu-chart-seg-work';
          workSeg.style.height = `${workPctH}%`;

          const fishSeg = document.createElement('span');
          fishSeg.className = 'moyu-chart-seg-fish';
          fishSeg.style.height = `${fishPctH}%`;

          track.append(workSeg, fishSeg);

          const lbl = document.createElement('span');
          lbl.className = 'moyu-chart-label';
          lbl.textContent = pt.shortLabel;

          col.append(track, lbl);
          chartEl.appendChild(col);
        }
      }
    }

    if (badgeEl) {
      badgeEl.src = rankBadgeUrl(summary.rankId);
      badgeEl.alt = t(rankLabelKey(summary.rankId));
    }
    if (rankEl) {
      rankEl.textContent = t(rankLabelKey(summary.rankId));
    }
    if (quoteEl) {
      quoteEl.textContent = t(rankQuoteKey(summary.rankId));
    }
  };

  const fetchAllHistoryReports = async (dates: string[]): Promise<MoyuDailyReport[]> => {
    try {
      const bulk = await invoke<MoyuDailyReport[]>('get_moyu_history_reports', { dates });
      if (Array.isArray(bulk) && bulk.length > 0) {
        return bulk;
      }
    } catch {
      // Fallback to individual daily calls if older backend
    }
    const out: MoyuDailyReport[] = [];
    for (const d of dates.slice(0, 35)) {
      try {
        const rep = await invoke<MoyuDailyReport>('get_moyu_daily_report', { date: d });
        if (rep) out.push(rep);
      } catch {
        // ignore single date failure
      }
    }
    return out;
  };

  const refreshPeriodView = async (period: MoyuReportPeriod, anchorDate: string): Promise<void> => {
    currentPeriod = period;
    currentAnchorDate = anchorDate;
    if (period === 'day') {
      const cached = cachedHistoryReports.find((r) => r.date === anchorDate);
      if (cached) {
        renderSummaryCard(aggregateMoyuPeriodReport([cached], 'day', anchorDate));
        return;
      }
      try {
        const rep = await invoke<MoyuDailyReport>('get_moyu_daily_report', { date: anchorDate });
        cachedHistoryReports = [
          ...cachedHistoryReports.filter((r) => r.date !== rep.date),
          rep,
        ];
        renderSummaryCard(aggregateMoyuPeriodReport([rep], 'day', anchorDate));
      } catch {
        // ignore
      }
      return;
    }

    const summary = aggregateMoyuPeriodReport(cachedHistoryReports, period, anchorDate);
    renderSummaryCard(summary);
  };

  const closeReportModal = (): void => {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    statusEl?.classList.add('hidden');
    void invoke('set_moyu_report_open', { open: false }).catch(() => {});
    renderWellnessOverlays();
    syncHudBounds();
    host.onWin7OverlayChange?.();
  };

  const openReportModal = async (
    presetReport?: MoyuDailyReport,
    initialPeriod: MoyuReportPeriod = 'day',
  ): Promise<void> => {
    if (!modalEl) return;
    if (currentSnap?.bossConcealed) {
      try {
        currentSnap = await invoke<MoyuSnapshot>('set_moyu_boss_concealed', { concealed: false });
        prevBossConcealed = false;
      } catch {
        // Ignore if invoke fails outside Tauri
      }
    }

    // Dismiss any pending off-work banner once the user opens a receipt so closing
    // the receipt modal never re-pops a stale "open today's receipt" banner.
    offWorkBannerOpen = false;

    try {
      const dates = await invoke<string[]>('list_moyu_history_dates');
      const fallbackDate = presetReport?.date ?? currentSnap?.date ?? formatLocalDateISO();
      const dateSet = new Set<string>(
        Array.isArray(dates) ? dates.filter((d) => typeof d === 'string' && d.trim().length > 0) : [],
      );
      if (fallbackDate) dateSet.add(fallbackDate);
      if (presetReport?.date) dateSet.add(presetReport.date);
      const list = Array.from(dateSet).sort((a, b) => b.localeCompare(a));

      if (dateSelectEl) {
        dateSelectEl.innerHTML = '';
        for (const d of list) {
          if (!d) continue;
          const opt = document.createElement('option');
          opt.value = d;
          opt.textContent = d;
          dateSelectEl.appendChild(opt);
        }
        dateSelectEl.value = presetReport?.date || list[0] || fallbackDate;
      }

      cachedHistoryReports = await fetchAllHistoryReports(list);
      if (presetReport) {
        cachedHistoryReports = [
          ...cachedHistoryReports.filter((r) => r.date !== presetReport.date),
          presetReport,
        ];
      }
      const anchor = presetReport?.date || dateSelectEl?.value || fallbackDate;
      await refreshPeriodView(initialPeriod, anchor);
    } catch {
      if (presetReport) {
        renderSummaryCard(aggregateMoyuPeriodReport([presetReport], 'day', presetReport.date));
      } else {
        return;
      }
    }

    modalEl.classList.remove('boss-concealed', 'hidden');
    statusEl?.classList.add('hidden');
    closeTodoPopover(true);
    hoveredProp = null;
    renderTooltip();
    renderWellnessOverlays();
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
    offWorkBannerOpen = false;
    pendingDayCompleteReport = null;
    tooltipEl?.classList.add('hidden');
    if (modalEl) modalEl.classList.add('boss-concealed', 'hidden');
    closeTodoPopover(true);
    statusEl?.classList.add('hidden');
    renderWellnessOverlays();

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
      todoDisplay: buildTodoDisplayState(false),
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
    if (isReportOpen() && currentSummary) {
      renderAnchorSection(currentSummary);
    }
  };

  const setHoveredProp = (prop: MoyuDeskPropId | null): void => {
    if (hoveredProp === prop) return;
    hoveredProp = prop;
    renderTooltip();
    host.onWin7OverlayChange?.();
  };

  const cyclePiggyScreenMode = (): void => {
    if (!currentSnap) return;
    const nextMode = nextPiggyScreenMode(currentSnap.settings.piggyScreenMode);
    const nextSettings: MoyuSettings = {
      ...currentSnap.settings,
      piggyScreenMode: nextMode,
    };
    void invoke<MoyuSnapshot>('update_moyu_settings', {
      patch: nextSettings,
      applyToday: false,
    })
      .then((snap) => {
        applySnapshot(snap);
        const modeName =
          nextMode === 'offwork'
            ? t('moyu.piggy_mode_offwork')
            : nextMode === 'payday'
              ? t('moyu.piggy_mode_payday')
              : t('moyu.piggy_mode_earnings');
        host.onShowToast?.(t('moyu.piggy_screen_switched', { mode: modeName }));
      })
      .catch(() => {});
  };

  const handlePropClick = (prop: MoyuDeskPropId, opts?: { shiftKey?: boolean }): void => {
    host.getActiveEngine()?.triggerMoyuPropTap?.(prop);
    if (prop === 'todo') {
      if (isTodoOpen()) {
        closeTodoPopover();
      } else {
        openTodoPopover();
      }
      return;
    }
    closeTodoPopover();
    if (prop === 'coffee') {
      void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'desk_coffee' })
        .then((snap) => applySnapshot(snap))
        .catch(() => {});
      return;
    }
    if (opts?.shiftKey) {
      cyclePiggyScreenMode();
      return;
    }
    if (
      !currentSnap ||
      (currentSnap.settings.annualSalaryCents <= 0 && currentSnap.settings.piggyScreenMode === 'earnings')
    ) {
      host.openSalarySettings?.();
    } else {
      void openReportModal();
    }
  };

  const beginWellnessBreakNow = (): void => {
    const cfg = currentWellnessConfig();
    const alreadyFishing = Boolean(currentSnap?.isFishing);
    wellnessState = startWellnessBreak(wellnessState, cfg, alreadyFishing);
    if (!alreadyFishing) {
      void invoke<MoyuSnapshot>('set_moyu_mode', { fishing: true, source: 'wellness_break' })
        .then((snap) => applySnapshot(snap))
        .catch(() => {
          void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'wellness_break' })
            .then((snap) => applySnapshot(snap))
            .catch(() => {});
        });
    }
    host.getActiveEngine()?.triggerMoyuFishFx();
    renderWellnessOverlays();
    syncEngineProps();
  };

  const finishWellnessBreak = (shouldRestoreWorking: boolean, completedEarly = false): void => {
    if (shouldRestoreWorking && currentSnap?.isFishing) {
      void invoke<MoyuSnapshot>('set_moyu_mode', { fishing: false, source: 'wellness_break_end' })
        .then((snap) => applySnapshot(snap))
        .catch(() => {
          void invoke<MoyuSnapshot>('toggle_moyu_mode', { source: 'wellness_break_end' })
            .then((snap) => applySnapshot(snap))
            .catch(() => {});
        });
    }
    if (!completedEarly) {
      if (currentSnap?.settings.sfxEnabled ?? true) {
        catAudio.playMoyuExit();
      }
      host.onShowToast?.(t('moyu.wellness_break_done_toast'));
    }
    renderWellnessOverlays();
    syncEngineProps();
  };

  // Block pet drag/tap events underneath overlays
  for (const el of [cardEl, todoPopoverEl, wellnessBubbleEl, breakPillEl, offworkBannerEl]) {
    if (!el) continue;
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  btnTodoCloseEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeTodoPopover();
  });

  todoFormEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!todoInputEl) return;
    const res = addTodoItem(todoStore, todoInputEl.value, Date.now(), formatLocalDateISO());
    if (!res.added) return;
    todoInputEl.value = '';
    persistTodoStore(res.store);
    if (currentSnap?.settings.sfxEnabled ?? true) {
      catAudio.playTodoAdd();
    }
    todoInputEl.focus();
  });

  btnTodoClearEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    editingTodoId = null;
    const res = clearCompletedTodoItems(todoStore, formatLocalDateISO());
    if (res.removedCount > 0) {
      persistTodoStore(res.store);
    }
  });

  btnWellnessStartEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    beginWellnessBreakNow();
  });

  btnWellnessSnoozeEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    wellnessState = snoozeWellnessPrompt(wellnessState, 10);
    renderWellnessOverlays();
    syncHudBounds();
    host.onShowToast?.(t('moyu.wellness_snoozed_toast'));
  });

  btnWellnessDismissEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    wellnessState = dismissWellnessPrompt(wellnessState);
    renderWellnessOverlays();
    syncHudBounds();
  });

  btnBreakEndEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const res = endWellnessBreakEarly(wellnessState);
    wellnessState = res.next;
    finishWellnessBreak(res.shouldRestoreWorking, true);
  });

  btnOffworkReceiptEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    offWorkBannerOpen = false;
    renderWellnessOverlays();
    // Punch out first so the receipt modal immediately reflects today's recorded clock-out time.
    void (async () => {
      try {
        await invoke('activity_clock_out');
      } catch {
        // Ignore if activity tracking backend is unavailable
      }
      await openReportModal(undefined, 'day');
    })();
  });

  btnOffworkCloseEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    offWorkBannerOpen = false;
    renderWellnessOverlays();
    syncHudBounds();
  });

  btnCloseTopEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeReportModal();
  });

  btnDismissEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeReportModal();
  });

  modalEl?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  modalEl?.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    if (e.target === modalEl) {
      closeReportModal();
    }
  });

  for (const btn of periodTabBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const raw = btn.dataset.reportperiod;
      if (raw !== 'day' && raw !== 'week' && raw !== 'month') return;
      if (raw === currentPeriod) return;
      void refreshPeriodView(raw, currentAnchorDate);
      if (currentSnap?.settings.sfxEnabled ?? true) {
        catAudio.playMoyuStamp();
      }
    });
  }

  for (const btn of anchorMiniBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = normalizePriceAnchorId(btn.dataset.receiptanchor);
      if (!currentSnap) return;
      const nextSettings: MoyuSettings = {
        ...currentSnap.settings,
        priceAnchorId: id,
      };
      currentSnap = { ...currentSnap, settings: nextSettings };
      if (currentSummary) renderAnchorSection(currentSummary);
      void invoke<MoyuSnapshot>('update_moyu_settings', {
        patch: nextSettings,
        applyToday: false,
      })
        .then((snap) => applySnapshot(snap))
        .catch(() => {});
    });
  }

  dateSelectEl?.addEventListener('change', () => {
    const selected = dateSelectEl.value;
    if (!selected) return;
    void refreshPeriodView('day', selected).then(() => {
      if (currentSnap?.settings.sfxEnabled ?? true) {
        catAudio.playMoyuStamp();
      }
    });
  });

  btnExportEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const summary = currentSummary;
    if (!summary || !btnExportEl) return;
    btnExportEl.disabled = true;
    const filenameDate =
      summary.period === 'week'
        ? `week-${summary.startDate}`
        : summary.period === 'month'
          ? `month-${summary.rangeLabel}`
          : summary.anchorDate;
    void renderMoyuReceiptPngDataUrl(summary, {
      anchorId: currentSnap?.settings.priceAnchorId ?? 'americano',
      customAnchorName: currentSnap?.settings.customAnchorName,
      customAnchorPriceYuan: currentSnap?.settings.customAnchorPriceYuan,
    })
      .then((pngBase64) =>
        invoke<string>('save_moyu_report_png', {
          date: filenameDate,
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
    if (e.key === 'Escape') {
      if (isReportOpen()) {
        e.preventDefault();
        e.stopPropagation();
        closeReportModal();
      } else if (isTodoOpen()) {
        e.preventDefault();
        e.stopPropagation();
        closeTodoPopover();
      }
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key !== MOYU_TODO_STORAGE_KEY) return;
    todoStore = loadTodoStoreFromStorage(window.localStorage, formatLocalDateISO());
    editingTodoId = null;
    if (todoPopoverOpen) renderTodoPopover();
    syncEngineProps();
  });

  // 1-second local ticker for countdown piggy display, off-work ritual, and wellness reminder timer
  window.setInterval(() => {
    const now = new Date();
    const todayIso = formatLocalDateISO(now);

    if (todoStore.date !== todayIso) {
      const rolled = rolloverTodoStore(todoStore, todayIso);
      if (rolled.changed) {
        todoStore = rolled.store;
        saveTodoStoreToStorage(todoStore, window.localStorage);
        editingTodoId = null;
        if (todoPopoverOpen) renderTodoPopover();
        syncEngineProps();
      }
    }

    const snap = currentSnap;
    if (!snap || snap.bossConcealed || isPreviewEmbed()) return;

    const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const s = snap.settings;

    // 1. Off-work countdown & "准点撤退" ritual (#3)
    const offwork = computeOffWorkCountdown({
      secOfDay,
      workStartMinute: s.workStartMinute,
      workEndMinute: s.workEndMinute,
      lunchEnabled: s.lunchEnabled,
      lunchStartMinute: s.lunchStartMinute,
      lunchEndMinute: s.lunchEndMinute,
    });

    const triggerDayCompleteCheckout = (report: MoyuDailyReport, dateIso: string): void => {
      pendingDayCompleteReport = null;
      offWorkBannerOpen = false;
      offWorkRitualState = markOffWorkCelebrated(offWorkRitualState, dateIso);
      writeCelebratedDate(dateIso);
      if (currentSnap?.settings.offWorkCelebrationEnabled !== false) {
        host.getActiveEngine()?.triggerMoyuCelebrateFx();
      }
      void openReportModal(report, 'day');
    };

    if (pendingDayCompleteReport && !host.isSuppressed()) {
      triggerDayCompleteCheckout(pendingDayCompleteReport, todayIso);
    }

    const prevCelebratedDate = offWorkRitualState.celebratedDate;
    const ritualRes = stepOffWorkRitualState(offWorkRitualState, {
      todayIso,
      workEndMinute: s.workEndMinute,
      offwork,
      enabled: Boolean(s.offWorkCelebrationEnabled),
      suppressed: host.isSuppressed(),
    });
    offWorkRitualState = ritualRes.next;

    if (ritualRes.shouldPersistCelebratedDate) {
      writeCelebratedDate(todayIso);
    } else if (prevCelebratedDate === todayIso && offWorkRitualState.celebratedDate === '') {
      // User moved workEndMinute into the future; clear persisted celebration so the new time triggers.
      writeCelebratedDate('');
    }

    if (ritualRes.showPreOffWorkToast) {
      host.onShowToast?.(t('moyu.offwork_pre_toast'));
    }

    if (ritualRes.triggerOffWorkCelebrate && !isReportOpen()) {
      offWorkBannerOpen = true;
      host.getActiveEngine()?.triggerMoyuCelebrateFx();
      if (s.sfxEnabled) {
        catAudio.playMoyuMilestone();
      }
      renderWellnessOverlays();
      syncHudBounds();
    }

    // 2. Wellness reminder & break countdown tick (#4)
    const wellnessRes = tickWellnessState(wellnessState, currentWellnessConfig(), {
      dtSeconds: 1,
      todayIso,
      isWorkingNow: !snap.isFishing && snap.inPaidWindow && !offwork.isOffWork,
      suppressed: host.isSuppressed() || isReportOpen(),
    });
    wellnessState = wellnessRes.next;

    if (wellnessRes.event.type === 'prompt_due') {
      if (s.sfxEnabled) {
        catAudio.playMoyuStamp();
      }
      renderWellnessOverlays();
      syncHudBounds();
    } else if (wellnessRes.event.type === 'break_finished') {
      finishWellnessBreak(wellnessRes.event.shouldRestoreWorking, false);
    } else if (wellnessState.phase === 'on_break') {
      renderWellnessOverlays();
    }

    // 3. Keep piggy OLED countdown live when displaying offwork / payday / active break
    if (
      s.piggyScreenMode !== 'earnings' ||
      wellnessState.phase === 'on_break'
    ) {
      syncEngineProps();
    }
  }, 1000);

  onLocaleLoaded(() => {
    syncEngineProps();
    renderWellnessOverlays();
    if (todoPopoverOpen) renderTodoPopover();
    if (currentSummary) {
      renderSummaryCard(currentSummary);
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
    const report = ev.payload;
    if (!report || currentSnap?.bossConcealed) return;
    if (
      currentSnap &&
      currentSnap.settings.annualSalaryCents <= 0 &&
      report.dailySalaryCents <= 0
    ) {
      return;
    }
    if (host.isSuppressed()) {
      pendingDayCompleteReport = report;
      return;
    }
    const todayIso = report.date || formatLocalDateISO();
    pendingDayCompleteReport = null;
    offWorkBannerOpen = false;
    offWorkRitualState = markOffWorkCelebrated(offWorkRitualState, todayIso);
    writeCelebratedDate(todayIso);
    if (currentSnap?.settings.offWorkCelebrationEnabled !== false) {
      host.getActiveEngine()?.triggerMoyuCelebrateFx();
    }
    void openReportModal(report, 'day');
  });

  await listen<{ period?: MoyuReportPeriod } | undefined>('kuro-moyu-open-report', (ev) => {
    const raw = ev.payload?.period;
    const period: MoyuReportPeriod =
      raw === 'week' || raw === 'month' || raw === 'day' ? raw : 'day';
    void openReportModal(undefined, period);
  });

  await listen<{ action?: string } | undefined>('kuro-moyu-wellness-action', (ev) => {
    const action = ev.payload?.action;
    if (action === 'prompt') {
      wellnessState = triggerWellnessPromptNow(wellnessState);
      if (currentSnap?.settings.sfxEnabled ?? true) {
        catAudio.playMoyuStamp();
      }
      renderWellnessOverlays();
      syncHudBounds();
    } else if (action === 'start_break') {
      beginWellnessBreakNow();
    } else if (action === 'offwork_celebrate') {
      offWorkBannerOpen = true;
      host.getActiveEngine()?.triggerMoyuCelebrateFx();
      if (currentSnap?.settings.sfxEnabled ?? true) {
        catAudio.playMoyuMilestone();
      }
      renderWellnessOverlays();
      syncHudBounds();
    }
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
    isTodoOpen,
    closeTodoPopover: () => closeTodoPopover(),
    hasInteractiveOverlay,
  };
}
