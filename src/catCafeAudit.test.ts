import assert from 'node:assert/strict';
import test from 'node:test';

import { isPointInLoupeHitArea, traceRoundedRect } from './catCafe3d';
import { CatCafeAudio } from './catCafeAudio';
import { CAFE_DRINKS, CAFE_STORAGE_KEY, getCafeDrinkSpec, loadCafeState, todayCafeDateIso } from './catCafeTypes';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { loadImportedPlazaPackages, PLAZA_BUILTIN_CATS, withPlazaCats } from './plazaCats';

test('isPointInLoupeHitArea hits both circular loupe and caption pill beneath it', () => {
  const area = {
    cx: 90,
    cy: 160,
    r: 32,
    pill: { x: 42, y: 199, w: 96, h: 20 },
  };

  // Inside circle
  assert.equal(isPointInLoupeHitArea(90, 160, area), true);
  assert.equal(isPointInLoupeHitArea(120, 160, area), true);

  // Inside caption pill (previously missed when py > cy + r + 18)
  assert.equal(isPointInLoupeHitArea(90, 212, area), true);
  assert.equal(isPointInLoupeHitArea(50, 210, area), true);
  assert.equal(isPointInLoupeHitArea(136, 215, area), true);

  // Outside both circle and pill
  assert.equal(isPointInLoupeHitArea(220, 210, area), false);
  assert.equal(isPointInLoupeHitArea(90, 240, area), false);
  assert.equal(isPointInLoupeHitArea(90, 160, null), false);
});

test('traceRoundedRect draws a closed rounded path without ctx.roundRect', () => {
  const ops: string[] = [];
  const fakeCtx = {
    moveTo: (x: number, y: number) => ops.push(`M ${x} ${y}`),
    lineTo: (x: number, y: number) => ops.push(`L ${x} ${y}`),
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) =>
      ops.push(`Q ${cpx} ${cpy} ${x} ${y}`),
    closePath: () => ops.push('Z'),
  };

  // Oversized radius should clamp to half height (10)
  traceRoundedRect(fakeCtx, 10, 20, 100, 20, 50);
  assert.equal(ops[0], 'M 20 20');
  assert.equal(ops[ops.length - 1], 'Z');
  assert.equal(ops.filter((op) => op.startsWith('Q ')).length, 4);
});

test('CatCafeAudio restarts ambient white noise cleanly after stopAll()', () => {
  let ctxCreateCount = 0;
  let stopCount = 0;
  let closeCount = 0;

  class FakeAudioContext {
    public state: AudioContextState = 'running';
    public currentTime = 0;
    public sampleRate = 44100;
    public destination = {};
    constructor() {
      ctxCreateCount += 1;
    }
    public createGain() {
      return {
        gain: { value: 0, setTargetAtTime: () => {} },
        connect: () => {},
        disconnect: () => {},
      };
    }
    public createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 0 },
        connect: () => {},
        start: () => {},
        stop: () => {
          stopCount += 1;
        },
      };
    }
    public createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 0 },
        Q: { value: 0 },
        connect: () => {},
      };
    }
    public createBuffer(_ch: number, len: number) {
      const data = new Float32Array(len);
      return { getChannelData: () => data };
    }
    public createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect: () => {},
        start: () => {},
        stop: () => {
          stopCount += 1;
        },
      };
    }
    public resume() {
      return Promise.resolve();
    }
    public close() {
      closeCount += 1;
      return Promise.resolve();
    }
  }

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { AudioContext: FakeAudioContext };
  try {
    const audio = new CatCafeAudio();
    audio.setAmbientMode('purr');
    assert.equal(ctxCreateCount, 1);

    audio.stopAll();
    assert.equal(closeCount, 1);
    assert.ok(stopCount >= 3);

    // Re-entering café with the same persisted ambient mode MUST rebuild ambient audio
    audio.setAmbientMode('purr');
    assert.equal(ctxCreateCount, 2);

    audio.stopAll();
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('withPlazaCats appends 9 unique Plaza preset cats without duplicating base IDs', () => {
  const merged = withPlazaCats([...DEFAULT_BUILTIN_CATS]);
  const ids = merged.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('midnight-witch-kuro'));
  assert.ok(ids.includes('cyber-gamer-kuro'));
  assert.equal(PLAZA_BUILTIN_CATS.length, 9);
  assert.equal(
    PLAZA_BUILTIN_CATS.find((c) => c.id === 'cyber-gamer-kuro')?.accessories?.headset,
    true,
  );
  assert.ok(merged.length >= DEFAULT_BUILTIN_CATS.length + 9);

  // Calling again on already-merged list stays idempotent
  const mergedAgain = withPlazaCats(merged);
  assert.equal(mergedAgain.length, merged.length);
});

test('CAFE_DRINKS exposes 5 latte-art drinks with Chinese labels and safe lookup fallback', () => {
  const latteDrinks = CAFE_DRINKS.filter((d) => Boolean(d.latteArt));
  assert.equal(latteDrinks.length, 5);
  for (const d of latteDrinks) {
    assert.ok(d.latteArtZh && d.latteArtZh.length > 0);
  }
  assert.equal(getCafeDrinkSpec('nonexistent' as never).id, CAFE_DRINKS[0].id);
});

test('loadCafeState sanitizes corrupted drinkCounts, todayLog, and traySlots from localStorage', () => {
  const store = new Map<string, string>();
  const today = todayCafeDateIso();
  store.set(
    CAFE_STORAGE_KEY,
    JSON.stringify({
      todayDate: today,
      todayCups: -5,
      totalCups: 7.9,
      typingBoostKeys: 'bad',
      selectedDrinkId: 'not_a_drink',
      ambientMode: 'thunderstorm',
      drinkCounts: {
        paw_latte: 3.7,
        kuro_matcha: 0,
        caramel_macchiato: -2,
        bogus_drink: 99,
        broken_nan: 'abc',
      },
      todayLog: [
        { drinkId: 'paw_latte', time: '14:20' },
        { drinkId: 'bogus_drink', time: '14:25' },
        null,
        { drinkId: 'kuro_matcha', time: 12345 },
      ],
      traySlots: ['paw_latte', 'invalid', null, 'kuro_matcha'],
    }),
  );

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };
  try {
    const state = loadCafeState();
    assert.equal(state.todayCups, 0);
    assert.equal(state.totalCups, 7);
    assert.equal(state.typingBoostKeys, 0);
    assert.equal(state.selectedDrinkId, 'auto');
    assert.equal(state.ambientMode, 'off');
    assert.deepEqual(state.drinkCounts, { paw_latte: 3 });
    assert.deepEqual(state.todayLog, [
      { drinkId: 'paw_latte', time: '14:20' },
      { drinkId: 'kuro_matcha', time: '' },
    ]);
    assert.deepEqual(state.traySlots, ['paw_latte', null, null]);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('loadImportedPlazaPackages filters out malformed localStorage entries', () => {
  const store = new Map<string, string>();
  store.set(
    'moyubox_plaza_imported_v1',
    JSON.stringify([
      null,
      'bad',
      { id: '', skin: { id: 'x', furColor: '#000' } },
      { id: 'no-skin' },
      { id: 'missing-fur', skin: { id: 'missing-fur' } },
      { id: 'valid-cat', skin: { id: 'valid-cat', name: 'Valid', furColor: '#ffffff' } },
    ]),
  );

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };
  try {
    const list = loadImportedPlazaPackages();
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'valid-cat');
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
