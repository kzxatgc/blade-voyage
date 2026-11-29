/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getCoverBackgroundSize,
  getLoadingLayout,
  getLoadingRunnerCenterX,
} from './LoadingHud.ts';

void describe('Loading HUD', () => {
  void it('moves the runner as soon as loading progress advances', () => {
    const startX = getLoadingRunnerCenterX(100, 0, 20, 200, 0.95);
    const nextX = getLoadingRunnerCenterX(100, 0.01, 20, 200, 0.95);

    assert.ok(nextX > startX);
    assert.equal(startX, 110);
  });

  void it('keeps the runner within the bar start and end cap', () => {
    assert.equal(getLoadingRunnerCenterX(100, 0, 20, 200, 0.95), 110);
    assert.equal(getLoadingRunnerCenterX(100, 1, 20, 200, 0.95), 290);
  });

  void it('rejects invalid layout values', () => {
    assert.throws(
      () => getLoadingRunnerCenterX(0, -0.1, 20, 200, 0.95),
      RangeError
    );
    assert.throws(
      () => getLoadingRunnerCenterX(0, 10, 20, 200, 1.1),
      RangeError
    );
  });

  void it('scales the loading bar and runner smoothly for smaller viewports without overflowing', () => {
    const desktop = getLoadingLayout(1280, 680, 1280, 680);
    assert.equal(desktop.responsiveScale, 1);
    assert.equal(desktop.barBorderWidth, 468);
    assert.equal(desktop.runnerHeight, 64);

    const mobile = getLoadingLayout(1280, 680, 375, 667);
    assert.ok(mobile.responsiveScale < 0.75);
    assert.ok(mobile.barBorderWidth < 1280);
    assert.ok(mobile.runnerHeight < 64 * mobile.unitScale);
    assert.ok(mobile.barMaxFillWidth < mobile.barBorderWidth);
  });

  void it('sizes the loading background with cover aspect-ratio scaling', () => {
    const cover = getCoverBackgroundSize(1280, 680, 640, 480);
    assert.equal(cover.width, 1280);
    assert.equal(cover.height, 960);

    const tallCover = getCoverBackgroundSize(400, 800, 640, 480);
    assert.ok(tallCover.width >= 400);
    assert.equal(tallCover.height, 800);
  });
});
