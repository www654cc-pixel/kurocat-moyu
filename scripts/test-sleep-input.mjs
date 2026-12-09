import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false },
});
after(() => vite.close());

const { KuroCatEngine3D } = await vite.ssrLoadModule('/src/catEngine3d.ts');
const noop = () => {};

function makeSleepEngine({ asleep = false, forced = false } = {}) {
  const calls = [];
  const desk = {
    pad: { enabled: true, points: [], press: () => calls.push('pad.press') },
    releaseAllKeys: () => calls.push('releaseAllKeys'),
    setContacts: (points) => calls.push(['setContacts', points.length]),
    resolveKey: () => calls.push('resolveKey'),
    setMouseNormalized: () => calls.push('setMouseNormalized'),
    pulseScrollWheel: () => calls.push('pulseScrollWheel'),
  };
  const engine = Object.assign(Object.create(KuroCatEngine3D.prototype), {
    asleep,
    moyuForcedIdle: forced,
    privacyMode: false,
    embedded: false,
    elapsed: 10,
    lastInput: 0,
    lastKey: 9,
    lastMouse: 9,
    lastMouseNX: 0.5,
    lastMouseNY: 0.5,
    pointerSamples: [{ t: 9, dist: 0.1 }],
    popups: [{ keyId: 'd', upAt: null }],
    leftMouseDown: true,
    rightMouseDown: true,
    paws: {
      L: { down: true, keyId: 'd', lastActive: 9 },
      R: { down: true, keyId: 'k', lastActive: 9 },
    },
    tailTap: { down: true, keyId: 'enter' },
    desk,
    wakeRendering: noop,
    wakeAt: -100,
    scruffDemoUntil: -100,
    yawnDoneThisIdle: false,
    dozeDoneThisIdle: false,
    sSquash: { kick: noop },
    sEars: { kick: noop },
    director: { kickPawImpact: noop },
    petting: false,
    isCross: false,
    crossSince: 0,
    crossHuffDir: 1,
    thumpPhase: 0,
    curiousUntil: -100,
    idleAct: null,
    annoy: 0,
    lastPoke: 0,
    cursorNdc: { x: 0 },
    // Class fields never initialize on an Object.create() prototype shell, so the
    // monologue director used by wake() needs an explicit stub here.
    monologueSuppressed: false,
    lastEmittedMonologueKey: '',
    monologueDirector: {
      trigger: () => null,
      getActivePayload: () => null,
      setSuppressed: noop,
      setBreed: noop,
      setLocale: noop,
      setPetName: noop,
    },
  });
  return { engine, calls };
}

test('moyu sleep releases held input and ignores keyboard, mouse and trackpad activity', () => {
  const { engine, calls } = makeSleepEngine();
  engine.setMoyuForcedIdle(true);

  assert.equal(engine.asleep, true);
  assert.equal(engine.paws.L.down, false);
  assert.equal(engine.paws.R.down, false);
  assert.equal(engine.paws.L.keyId, null);
  assert.equal(engine.tailTap.down, false);
  assert.equal(engine.leftMouseDown, false);
  assert.equal(engine.rightMouseDown, false);
  assert.equal(engine.lastKey, -100);
  assert.equal(engine.lastMouse, -100);
  assert.deepEqual(engine.pointerSamples, []);
  assert.equal(engine.popups[0].upAt, 10);
  assert.deepEqual(calls, ['releaseAllKeys', ['setContacts', 0]]);

  calls.length = 0;
  engine.onKeyDown(0x44);
  engine.onGlobalMouseMove(0.8, 0.7);
  engine.onMouseDown('left');
  engine.onMouseWheel(1);
  engine.onTrackpad([{ id: 1, x: 0.5, y: 0.5 }]);

  assert.deepEqual(calls, []);
  assert.equal(engine.asleep, true);
  assert.equal(engine.getSleepStatus().asleep, true);
});

test('the first input wakes an ordinary nap without also moving the desk mouse', () => {
  const { engine, calls } = makeSleepEngine({ asleep: true });
  engine.onGlobalMouseMove(0.8, 0.7);

  assert.equal(engine.asleep, false);
  assert.deepEqual(calls, []);
  assert.equal(engine.ignoreDeskInputWhileSleeping('gentle'), false);
});
