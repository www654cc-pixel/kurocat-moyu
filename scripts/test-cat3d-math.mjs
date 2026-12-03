import assert from 'node:assert/strict';
import test from 'node:test';
import { compute3DCameraDistance, computeNativeWindowScale } from '../src/cat3dMath.ts';

test('desktop native-window scaling does not zoom the 3D camera a second time', () => {
  for (const scale of [0.2, 0.4, 0.5, 0.56, 1.0, 1.5]) {
    const distance = compute3DCameraDistance({
      baseDistance: 8.1,
      aspectFitDistance: 4.2,
      renderScale: scale,
      nativeWindowScaleHandled: true,
      nativeWindowScale: scale,
    });
    assert.equal(distance, 8.1);
  }
});

test('temporary report expansion keeps the miniature 3D cat miniature', () => {
  const distance = compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 4.2,
    renderScale: 0.2,
    nativeWindowScaleHandled: true,
    nativeWindowScale: 0.95,
  });
  assert.ok(Math.abs(distance - 8.1 / (0.2 / 0.95)) < 1e-12);
});

test('fixed-viewport OBS rendering keeps its independent camera zoom and clamps', () => {
  const at = (renderScale) => compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 4.2,
    renderScale,
    nativeWindowScaleHandled: false,
  });
  assert.equal(at(0.5), 16.2);
  assert.equal(at(1), 8.1);
  assert.ok(Math.abs(at(1.5) - 8.1 / 1.5) < 1e-12);
  assert.equal(at(0.2), 32.4);
  assert.equal(at(2.5), 4.05);
});

test('aspect-fit and layout-aware native scale are preserved', () => {
  assert.equal(compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 12.4,
    renderScale: 0.5,
    nativeWindowScaleHandled: true,
    nativeWindowScale: 0.5,
  }), 12.4);
  assert.equal(compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 12.4,
    renderScale: 0.5,
    nativeWindowScaleHandled: false,
  }), 24.8);
  assert.equal(computeNativeWindowScale('65', 210, 220), 0.5);
  assert.equal(computeNativeWindowScale('98', 240, 225), 0.5);
  assert.equal(computeNativeWindowScale('108', 270, 228), 0.5);
  assert.equal(computeNativeWindowScale('macbook', 100, 100), 100 / 440);
});

test('desktop camera never zooms past native window bounds when renderScale > nativeWindowScale', () => {
  for (const [renderScale, nativeWindowScale] of [
    [1.5, 0.56],
    [1.0, 0.5],
    [0.56, 246 / 440],
  ]) {
    assert.equal(
      compute3DCameraDistance({
        baseDistance: 8.1,
        aspectFitDistance: 4.2,
        renderScale,
        nativeWindowScaleHandled: true,
        nativeWindowScale,
      }),
      8.1,
    );
    assert.equal(
      compute3DCameraDistance({
        baseDistance: 8.1,
        aspectFitDistance: 12.4,
        renderScale,
        nativeWindowScaleHandled: true,
        nativeWindowScale,
      }),
      12.4,
    );
  }
});

test('desktop downward slider preview and minimum-clamped 20% window scale proportionally', () => {
  const previewOut = compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 4.2,
    renderScale: 0.5,
    nativeWindowScaleHandled: true,
    nativeWindowScale: 1.0,
  });
  assert.equal(previewOut, 16.2);

  const minWindowScale = computeNativeWindowScale('65', 100, 100);
  const minDistance = compute3DCameraDistance({
    baseDistance: 8.1,
    aspectFitDistance: 4.2,
    renderScale: 0.2,
    nativeWindowScaleHandled: true,
    nativeWindowScale: minWindowScale,
  });
  assert.ok(Math.abs(minDistance - 8.1 / (0.2 / (100 / 440))) < 1e-12);
});
