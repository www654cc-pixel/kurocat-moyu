import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOYU_TODO_MAX_ITEMS,
  MOYU_TODO_MAX_TEXT_LEN,
  addTodoItem,
  clearCompletedTodoItems,
  computeTodoSummary,
  createEmptyTodoStore,
  deleteTodoItem,
  loadTodoStoreFromStorage,
  normalizeTodoText,
  rolloverTodoStore,
  sanitizeTodoStore,
  saveTodoStoreToStorage,
  togglePinTodoItem,
  toggleTodoItem,
  updateTodoItemText,
} from './moyuTodo';

test('normalizeTodoText trims whitespace, collapses control chars, and caps length', () => {
  assert.equal(normalizeTodoText('   '), '');
  assert.equal(normalizeTodoText('\n\t  写周报\t\n发群里  '), '写周报 发群里');
  const over = '一'.repeat(MOYU_TODO_MAX_TEXT_LEN + 12);
  assert.equal(Array.from(normalizeTodoText(over)).length, MOYU_TODO_MAX_TEXT_LEN);
});

test('add, pin, sort, toggle completion, edit, delete, and clear completed work deterministically', () => {
  const today = '2026-12-08';
  let store = createEmptyTodoStore(today);

  const blank = addTodoItem(store, '   ', 1000, today);
  assert.equal(blank.added, null);

  const r1 = addTodoItem(store, '写周报', 1000, today);
  assert.ok(r1.added);
  store = r1.store;

  const r2 = addTodoItem(store, '回老板消息', 2000, today);
  assert.ok(r2.added);
  store = r2.store;

  const r3 = addTodoItem(store, '修线上样式', 3000, today);
  assert.ok(r3.added);
  store = r3.store;

  // Pin item 2 so it rises above item 1
  const pinnedRes = togglePinTodoItem(store, r2.added.id, today);
  assert.equal(pinnedRes.pinned, true);
  store = pinnedRes.store;
  assert.deepEqual(
    store.items.map((i) => i.text),
    ['回老板消息', '写周报', '修线上样式'],
  );

  // Edit item 1
  const editRes = updateTodoItemText(store, r1.added.id, '  写产品周报  ', today);
  assert.equal(editRes.updated, true);
  store = editRes.store;
  assert.equal(store.items[1].text, '写产品周报');

  // Empty edit rejected without clearing existing text
  const badEdit = updateTodoItemText(store, r1.added.id, '   ', today);
  assert.equal(badEdit.updated, false);
  assert.equal(badEdit.store.items[1].text, '写产品周报');

  // Complete item 2 -> moves to done section below undone items
  const t1 = toggleTodoItem(store, r2.added.id, 4000, today);
  assert.equal(t1.justCompleted, true);
  assert.equal(t1.allDoneNow, false);
  store = t1.store;
  assert.deepEqual(
    store.items.map((i) => `${i.done ? 'x' : 'o'}:${i.text}`),
    ['o:写产品周报', 'o:修线上样式', 'x:回老板消息'],
  );

  // Summary counts & top lines reflect live state
  const summary1 = computeTodoSummary(store, 1);
  assert.equal(summary1.totalCount, 3);
  assert.equal(summary1.doneCount, 1);
  assert.equal(summary1.pendingCount, 2);
  assert.equal(summary1.allDone, false);
  assert.deepEqual(summary1.topLines, [{ text: '写产品周报', pinned: false }]);
  assert.equal(summary1.hiddenPendingCount, 1);

  // Complete remaining tasks -> triggers allDoneNow on final item
  store = toggleTodoItem(store, r1.added.id, 5000, today).store;
  const t3 = toggleTodoItem(store, r3.added.id, 6000, today);
  assert.equal(t3.justCompleted, true);
  assert.equal(t3.allDoneNow, true);
  store = t3.store;

  const summaryAllDone = computeTodoSummary(store, 3);
  assert.equal(summaryAllDone.allDone, true);
  assert.equal(summaryAllDone.doneCount, 3);
  assert.equal(summaryAllDone.pendingCount, 0);

  // Uncheck item 3 -> justCompleted false, moves back to undone
  const unchecked = toggleTodoItem(store, r3.added.id, 7000, today);
  assert.equal(unchecked.justCompleted, false);
  assert.equal(unchecked.allDoneNow, false);
  store = unchecked.store;

  // Clear completed removes the 2 done tasks and preserves the 1 pending task
  const cleared = clearCompletedTodoItems(store, today);
  assert.equal(cleared.removedCount, 2);
  store = cleared.store;
  assert.deepEqual(
    store.items.map((i) => i.text),
    ['修线上样式'],
  );

  // Delete remaining task
  const deleted = deleteTodoItem(store, r3.added.id, today);
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.store.items.length, 0);
});

test('rolloverTodoStore prunes yesterday completed items and carries over unfinished tasks', () => {
  let store = createEmptyTodoStore('2026-12-08');
  const a = addTodoItem(store, '昨天完成的任务', 1000, '2026-12-08');
  store = a.store;
  const b = addTodoItem(store, '没做完继续今天', 2000, '2026-12-08');
  store = b.store;
  store = togglePinTodoItem(store, b.added!.id, '2026-12-08').store;
  store = toggleTodoItem(store, a.added!.id, 3000, '2026-12-08').store;

  // Same-day rollover is a no-op
  const sameDay = rolloverTodoStore(store, '2026-12-08');
  assert.equal(sameDay.changed, false);
  assert.equal(sameDay.store.items.length, 2);

  // Next-day rollover clears completed task and keeps pinned unfinished task
  const nextDay = rolloverTodoStore(store, '2026-12-09');
  assert.equal(nextDay.changed, true);
  assert.equal(nextDay.store.date, '2026-12-09');
  assert.equal(nextDay.store.items.length, 1);
  assert.equal(nextDay.store.items[0].text, '没做完继续今天');
  assert.equal(nextDay.store.items[0].pinned, true);
  assert.equal(nextDay.store.items[0].done, false);
});

test('storage helpers and sanitizer survive malformed payloads and respect item cap', () => {
  const memory = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memory.set(k, v);
    },
  };

  let store = createEmptyTodoStore('2026-12-08');
  for (let i = 0; i < MOYU_TODO_MAX_ITEMS + 5; i += 1) {
    store = addTodoItem(store, `任务 ${i + 1}`, 1000 + i, '2026-12-08').store;
  }
  assert.equal(store.items.length, MOYU_TODO_MAX_ITEMS);

  saveTodoStoreToStorage(store, mockStorage);
  const loaded = loadTodoStoreFromStorage(mockStorage, '2026-12-08');
  assert.equal(loaded.items.length, MOYU_TODO_MAX_ITEMS);

  const badSanitized = sanitizeTodoStore(
    {
      date: '2026-12-07',
      items: [null, { id: 'ok', text: '有效', done: false }, { id: 'bad', text: '   ' }],
    },
    '2026-12-08',
  );
  assert.equal(badSanitized.date, '2026-12-08');
  assert.equal(badSanitized.items.length, 1);
  assert.equal(badSanitized.items[0].text, '有效');
});
