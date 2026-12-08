import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHoverFadeState, normalizeHoverFadeOpacity } from './hoverFade';

test('computeHoverFadeState fades and enables click-through only when active and unblocked', () => {
  const disabled = computeHoverFadeState({
    baseOpacity: 1,
    hoverFadeEnabled: false,
    hoverFadeOpacity: 0.22,
    isCursorOverPet: true,
    altHeld: false,
    interactiveBypass: false,
  });
  assert.equal(disabled.faded, false);
  assert.equal(disabled.clickThrough, false);
  assert.equal(disabled.effectiveOpacity, 1);

  const faded = computeHoverFadeState({
    baseOpacity: 0.9,
    hoverFadeEnabled: true,
    hoverFadeOpacity: 0.22,
    isCursorOverPet: true,
    altHeld: false,
    interactiveBypass: false,
  });
  assert.equal(faded.faded, true);
  assert.equal(faded.clickThrough, true);
  assert.equal(faded.effectiveOpacity, 0.22);

  // Alt override restores full base opacity & interaction
  const altOverride = computeHoverFadeState({
    baseOpacity: 0.85,
    hoverFadeEnabled: true,
    hoverFadeOpacity: 0.22,
    isCursorOverPet: true,
    altHeld: true,
    interactiveBypass: false,
  });
  assert.equal(altOverride.faded, false);
  assert.equal(altOverride.clickThrough, false);
  assert.equal(altOverride.effectiveOpacity, 0.85);

  // Interactive bypass (e.g., dragging or modal open) restores interaction
  const bypass = computeHoverFadeState({
    baseOpacity: 1,
    hoverFadeEnabled: true,
    hoverFadeOpacity: 0.22,
    isCursorOverPet: true,
    altHeld: false,
    interactiveBypass: true,
  });
  assert.equal(bypass.faded, false);
  assert.equal(bypass.clickThrough, false);
});

test('normalizeHoverFadeOpacity clamps values and accepts percentages', () => {
  assert.equal(normalizeHoverFadeOpacity(22), 0.22);
  assert.equal(normalizeHoverFadeOpacity(0.02), 0.1);
  assert.equal(normalizeHoverFadeOpacity(0.95), 0.65);
});
