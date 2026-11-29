import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getActionPromptScale,
  getActionPromptScreenPlacement,
  getActionPromptUnitScale,
} from './ActionPromptLayout.ts';

void describe('ActionPromptHUD scaling', () => {
  void it('uses the same CSS scaling for the first prompt layout', () => {
    assert.equal(
      getActionPromptUnitScale(1280, 680, 1280, 680),
      1
    );
  });

  void it('keeps prompt size stable in narrow Fit-scaled viewports', () => {
    assert.equal(
      getActionPromptUnitScale(1280, 680, 640, 340),
      2
    );
  });

  void it('measures CSS scale independently from camera zoom', () => {
    assert.equal(getActionPromptUnitScale(1280, 680, 640, 340), 2);
    assert.equal(getActionPromptUnitScale(1280, 680, 1280, 680), 1);
  });

  void it('falls back safely for invalid measurements', () => {
    assert.equal(getActionPromptUnitScale(0, 680, 1280, 680), 1);
    assert.equal(getActionPromptUnitScale(1280, 680, 0, 680), 1);
  });

  void it('scales hints smaller in mobile viewports while keeping desktop scale at 1', () => {
    assert.equal(getActionPromptScale(1280, 680, 1280, 680), 1);
    const mobileScale = getActionPromptScale(1280, 680, 375, 667);
    const mobileUnitScale = getActionPromptUnitScale(1280, 680, 375, 667);
    assert.ok(mobileScale < mobileUnitScale);
    assert.equal(mobileScale, mobileUnitScale * 0.75);
  });

  void it('moves the left-side hint to top-center when touch buttons overlap it', () => {
    const placement = getActionPromptScreenPlacement(
      1280,
      680,
      375,
      2.56,
      240,
      140,
      12,
      true
    );
    assert.equal(placement.x, -120);
    assert.ok(placement.top < 0);
  });

  void it('keeps the left-side hint on the left when touch controls are off or do not overlap', () => {
    const desktopPlacement = getActionPromptScreenPlacement(
      1280,
      680,
      1280,
      1,
      240,
      140,
      14,
      false
    );
    assert.equal(desktopPlacement.x, -640 + 14);
    assert.equal(desktopPlacement.top, -70);

    const tallTouchPlacement = getActionPromptScreenPlacement(
      1280,
      1200,
      1000,
      1.28,
      240,
      100,
      14,
      true
    );
    assert.equal(tallTouchPlacement.x, -640 + 14 * 1.28);
    assert.equal(tallTouchPlacement.top, -50);
  });
});
