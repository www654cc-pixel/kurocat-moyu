import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeEyeGaze } from './eyeGaze';

test('bottom-right cat looks LEFT toward a cursor at screen center-right (to the cat’s left)', () => {
  // 1920x1080 screen, 380x340 pet parked at bottom-right (x=1520, y=720) -> eyes around (1706, 853)
  // Cursor at (1190, 600): screen nx=0.62 (right of screen center!), yet 516px LEFT of the cat!
  const relX = (1190 - 1520) / 380;
  const relY = (600 - 720) / 340;
  const { gx, gy } = computeEyeGaze({
    mode: 'window',
    cursorRelX: relX,
    cursorRelY: relY,
    eyeRefX: 0.49,
    eyeRefY: 0.39,
    canvasW: 380,
    canvasH: 340,
    yUp: true,
    screenNX: 1190 / 1920,
    screenNY: 600 / 1080,
    hasGlobalScreenCursor: true,
  });
  assert.ok(gx < -0.75, `expected strong left gaze (< -0.75), got gx=${gx.toFixed(3)}`);
  assert.ok(gy > 0.25 && gy < 0.65, `expected gentle upward gaze, got gy=${gy.toFixed(3)}`);
});

test('bottom-left cat looks RIGHT toward a cursor at screen center-left (to the cat’s right)', () => {
  // Pet at bottom-left (x=20, y=720), cursor at (672, 600) -> screen nx=0.35 (left of screen center!),
  // yet 466px RIGHT of the cat!
  const relX = (672 - 20) / 380;
  const relY = (600 - 720) / 340;
  const { gx, gy } = computeEyeGaze({
    mode: 'window',
    cursorRelX: relX,
    cursorRelY: relY,
    eyeRefX: 0.49,
    eyeRefY: 0.39,
    canvasW: 380,
    canvasH: 340,
    yUp: true,
    screenNX: 672 / 1920,
    screenNY: 600 / 1080,
    hasGlobalScreenCursor: true,
  });
  assert.ok(gx > 0.75, `expected strong right gaze (> 0.75), got gx=${gx.toFixed(3)}`);
  assert.ok(gy > 0.25 && gy < 0.65, `expected gentle upward gaze, got gy=${gy.toFixed(3)}`);
});

test('rectangular wide window preserves exact physical ray direction without aspect distortion', () => {
  // 500x300 wide window (e.g. 108-key layout); cursor is +400px right and +400px down (exact 45 deg down-right)
  const relX = 0.5 + 400 / 500;
  const relY = 0.4 + 400 / 300;
  const { gx, gy } = computeEyeGaze({
    mode: 'window',
    cursorRelX: relX,
    cursorRelY: relY,
    eyeRefX: 0.5,
    eyeRefY: 0.4,
    canvasW: 500,
    canvasH: 300,
    yUp: true,
  });
  // Looking down-right in 3D: gx > 0, gy < 0, and |gx| === |gy| (exact 45 degrees!)
  assert.ok(gx > 0.65 && gy < -0.65);
  assert.ok(Math.abs(gx + gy) < 1e-6, `expected exact 45 deg down-right, got gx=${gx}, gy=${gy}`);
});

test('straight-up cursor looks clearly up without rolling eyes to +1.0', () => {
  const { gx, gy } = computeEyeGaze({
    mode: 'window',
    cursorRelX: 0.49,
    cursorRelY: -3.5,
    eyeRefX: 0.49,
    eyeRefY: 0.37,
    canvasW: 360,
    canvasH: 360,
    yUp: true,
  });
  assert.ok(Math.abs(gx) < 1e-6);
  assert.ok(gy > 0.72 && gy <= 0.83, `expected damped upward gaze in (0.72, 0.83], got gy=${gy}`);
});

test('2D mode uses +Y down convention and centers cleanly on the eyes', () => {
  const center = computeEyeGaze({
    mode: 'window',
    cursorRelX: 0.5,
    cursorRelY: 0.35,
    eyeRefX: 0.5,
    eyeRefY: 0.35,
    canvasW: 360,
    canvasH: 320,
    yUp: false,
  });
  assert.equal(center.gx, 0);
  assert.equal(center.gy, 0);

  const upLeft = computeEyeGaze({
    mode: 'window',
    cursorRelX: -1.5,
    cursorRelY: -1.5,
    eyeRefX: 0.5,
    eyeRefY: 0.35,
    canvasW: 360,
    canvasH: 320,
    yUp: false,
  });
  assert.ok(upLeft.gx < -0.5);
  assert.ok(upLeft.gy < -0.4 && upLeft.gy >= -0.83);
});
