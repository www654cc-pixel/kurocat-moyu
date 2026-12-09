export const MOYU_TODO_STORAGE_KEY = 'moyubox_today_todo_v1';
export const MOYU_TODO_MAX_ITEMS = 40;
export const MOYU_TODO_MAX_TEXT_LEN = 60;

export interface MoyuTodoItem {
  id: string;
  text: string;
  done: boolean;
  pinned: boolean;
  createdAt: number;
  completedAt: number | null;
}

export interface MoyuTodoStore {
  date: string;
  items: MoyuTodoItem[];
}

export interface MoyuTodoSummaryLine {
  text: string;
  pinned: boolean;
}

export interface MoyuTodoSummary {
  date: string;
  totalCount: number;
  doneCount: number;
  pendingCount: number;
  allDone: boolean;
  topLines: MoyuTodoSummaryLine[];
  hiddenPendingCount: number;
}

let idCounter = 0;

export function formatLocalDateIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeTodoText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      cleaned += ' ';
    } else {
      cleaned += raw[i];
    }
  }
  const collapsed = cleaned.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  const chars = Array.from(collapsed);
  return chars.length > MOYU_TODO_MAX_TEXT_LEN
    ? chars.slice(0, MOYU_TODO_MAX_TEXT_LEN).join('').trim()
    : collapsed;
}

export function createEmptyTodoStore(todayIso: string = formatLocalDateIso()): MoyuTodoStore {
  return {
    date: todayIso,
    items: [],
  };
}

export function sortTodoItems(items: readonly MoyuTodoItem[]): MoyuTodoItem[] {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.createdAt - b.createdAt;
    }
    const ca = a.completedAt ?? a.createdAt;
    const cb = b.completedAt ?? b.createdAt;
    if (ca !== cb) return cb - ca;
    return a.createdAt - b.createdAt;
  });
}

export function rolloverTodoStore(
  store: MoyuTodoStore,
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; changed: boolean } {
  if (store.date === todayIso) {
    return { store, changed: false };
  }
  const carried = sortTodoItems(
    store.items
      .filter((item) => !item.done)
      .map((item) => ({
        ...item,
        completedAt: null,
      })),
  );
  return {
    store: {
      date: todayIso,
      items: carried,
    },
    changed: true,
  };
}

export function sanitizeTodoStore(
  raw: unknown,
  todayIso: string = formatLocalDateIso(),
): MoyuTodoStore {
  if (!raw || typeof raw !== 'object') {
    return createEmptyTodoStore(todayIso);
  }
  const obj = raw as Record<string, unknown>;
  const rawDate =
    typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim())
      ? obj.date.trim()
      : todayIso;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const seen = new Set<string>();
  const cleanItems: MoyuTodoItem[] = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const text = normalizeTodoText(item.text);
    if (!text) continue;
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);
    const done = Boolean(item.done);
    const pinned = Boolean(item.pinned);
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? Math.max(0, Math.floor(item.createdAt))
        : 0;
    const completedAt =
      done && typeof item.completedAt === 'number' && Number.isFinite(item.completedAt)
        ? Math.max(0, Math.floor(item.completedAt))
        : done
          ? createdAt
          : null;
    cleanItems.push({
      id: rawId,
      text,
      done,
      pinned,
      createdAt,
      completedAt,
    });
    if (cleanItems.length >= MOYU_TODO_MAX_ITEMS) break;
  }

  const base: MoyuTodoStore = {
    date: rawDate,
    items: sortTodoItems(cleanItems),
  };
  return rolloverTodoStore(base, todayIso).store;
}

export function addTodoItem(
  store: MoyuTodoStore,
  rawText: string,
  now: number = Date.now(),
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; added: MoyuTodoItem | null } {
  const rolled = rolloverTodoStore(store, todayIso).store;
  const text = normalizeTodoText(rawText);
  if (!text) {
    return { store: rolled, added: null };
  }
  if (rolled.items.length >= MOYU_TODO_MAX_ITEMS) {
    return { store: rolled, added: null };
  }
  idCounter += 1;
  const createdAt = Number.isFinite(now) ? Math.floor(now) : Date.now();
  const item: MoyuTodoItem = {
    id: `todo_${createdAt}_${idCounter.toString(36)}`,
    text,
    done: false,
    pinned: false,
    createdAt,
    completedAt: null,
  };
  return {
    store: {
      date: rolled.date,
      items: sortTodoItems([...rolled.items, item]),
    },
    added: item,
  };
}

export function toggleTodoItem(
  store: MoyuTodoStore,
  id: string,
  now: number = Date.now(),
  todayIso: string = formatLocalDateIso(),
): {
  store: MoyuTodoStore;
  item: MoyuTodoItem | null;
  justCompleted: boolean;
  allDoneNow: boolean;
} {
  const rolled = rolloverTodoStore(store, todayIso).store;
  let target: MoyuTodoItem | null = null;
  let justCompleted = false;
  const ts = Number.isFinite(now) ? Math.floor(now) : Date.now();

  const nextItems = rolled.items.map((item) => {
    if (item.id !== id) return item;
    const nextDone = !item.done;
    justCompleted = nextDone && !item.done;
    target = {
      ...item,
      done: nextDone,
      completedAt: nextDone ? ts : null,
    };
    return target;
  });

  if (!target) {
    return {
      store: rolled,
      item: null,
      justCompleted: false,
      allDoneNow: false,
    };
  }

  const sorted = sortTodoItems(nextItems);
  const allDoneNow = justCompleted && sorted.length > 0 && sorted.every((i) => i.done);
  return {
    store: {
      date: rolled.date,
      items: sorted,
    },
    item: target,
    justCompleted,
    allDoneNow,
  };
}

export function updateTodoItemText(
  store: MoyuTodoStore,
  id: string,
  rawText: string,
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; updated: boolean } {
  const rolled = rolloverTodoStore(store, todayIso).store;
  const text = normalizeTodoText(rawText);
  if (!text) {
    return { store: rolled, updated: false };
  }
  let updated = false;
  const nextItems = rolled.items.map((item) => {
    if (item.id !== id) return item;
    if (item.text === text) return item;
    updated = true;
    return { ...item, text };
  });
  return {
    store: updated ? { date: rolled.date, items: nextItems } : rolled,
    updated,
  };
}

export function togglePinTodoItem(
  store: MoyuTodoStore,
  id: string,
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; pinned: boolean | null } {
  const rolled = rolloverTodoStore(store, todayIso).store;
  let pinned: boolean | null = null;
  const nextItems = rolled.items.map((item) => {
    if (item.id !== id) return item;
    pinned = !item.pinned;
    return { ...item, pinned };
  });
  if (pinned === null) {
    return { store: rolled, pinned: null };
  }
  return {
    store: {
      date: rolled.date,
      items: sortTodoItems(nextItems),
    },
    pinned,
  };
}

export function deleteTodoItem(
  store: MoyuTodoStore,
  id: string,
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; deleted: boolean } {
  const rolled = rolloverTodoStore(store, todayIso).store;
  const nextItems = rolled.items.filter((item) => item.id !== id);
  if (nextItems.length === rolled.items.length) {
    return { store: rolled, deleted: false };
  }
  return {
    store: {
      date: rolled.date,
      items: nextItems,
    },
    deleted: true,
  };
}

export function clearCompletedTodoItems(
  store: MoyuTodoStore,
  todayIso: string = formatLocalDateIso(),
): { store: MoyuTodoStore; removedCount: number } {
  const rolled = rolloverTodoStore(store, todayIso).store;
  const nextItems = rolled.items.filter((item) => !item.done);
  const removedCount = rolled.items.length - nextItems.length;
  if (removedCount === 0) {
    return { store: rolled, removedCount: 0 };
  }
  return {
    store: {
      date: rolled.date,
      items: nextItems,
    },
    removedCount,
  };
}

export function computeTodoSummary(
  store: MoyuTodoStore,
  maxLines = 3,
): MoyuTodoSummary {
  const sorted = sortTodoItems(store.items);
  const totalCount = sorted.length;
  const pendingItems = sorted.filter((i) => !i.done);
  const pendingCount = pendingItems.length;
  const doneCount = totalCount - pendingCount;
  const allDone = totalCount > 0 && pendingCount === 0;
  const limit = Math.max(0, Math.floor(maxLines));
  const topLines = pendingItems.slice(0, limit).map((i) => ({
    text: i.text,
    pinned: i.pinned,
  }));
  const hiddenPendingCount = Math.max(0, pendingCount - topLines.length);

  return {
    date: store.date,
    totalCount,
    doneCount,
    pendingCount,
    allDone,
    topLines,
    hiddenPendingCount,
  };
}

export function loadTodoStoreFromStorage(
  storage?: Pick<Storage, 'getItem'> | null,
  todayIso: string = formatLocalDateIso(),
): MoyuTodoStore {
  if (!storage) {
    return createEmptyTodoStore(todayIso);
  }
  try {
    const raw = storage.getItem(MOYU_TODO_STORAGE_KEY);
    if (!raw) return createEmptyTodoStore(todayIso);
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeTodoStore(parsed, todayIso);
  } catch {
    return createEmptyTodoStore(todayIso);
  }
}

export function saveTodoStoreToStorage(
  store: MoyuTodoStore,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  if (!storage) return;
  try {
    storage.setItem(MOYU_TODO_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}
