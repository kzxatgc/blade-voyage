/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getTouchZoomHintPlacement,
  getZoomHintVisibility,
  TOUCH_CONTROL_BUTTON_GAP,
  TOUCH_CONTROL_BUTTON_MARGIN,
} from './ZoomHintLayout.ts';

void describe('Zoom hint visibility', () => {
  void it('hides zoom out at the minimum zoom', () => {
    assert.deepEqual(getZoomHintVisibility(0.5), {
      zoomIn: true,
      zoomOut: false,
    });
  });

  void it('shows both directions at an intermediate zoom', () => {
    assert.deepEqual(getZoomHintVisibility(2), {
      zoomIn: true,
      zoomOut: true,
    });
  });

  void it('hides zoom in at the maximum zoom', () => {
    assert.deepEqual(getZoomHintVisibility(3), {
      zoomIn: false,
      zoomOut: true,
    });
  });

  void it('hides both hints when hints are disabled', () => {
    assert.deepEqual(getZoomHintVisibility(2, false), {
      zoomIn: false,
      zoomOut: false,
    });
  });

  void it('places mobile hints above the touch buttons', () => {
    const sceneHeight = 680;
    const buttonSize = 210;
    const hintHeight = 118;
    const placement = getTouchZoomHintPlacement(
      sceneHeight,
      buttonSize,
      hintHeight
    );
    const buttonRowTop =
      sceneHeight -
      TOUCH_CONTROL_BUTTON_MARGIN -
      buttonSize * 2 -
      TOUCH_CONTROL_BUTTON_GAP;
    const hintBottom = sceneHeight / 2 + placement.y + hintHeight;

    assert.equal(placement.scale, 1);
    assert.ok(
      hintBottom <= buttonRowTop - TOUCH_CONTROL_BUTTON_GAP
    );
  });

  void it('shrinks mobile hints to fit above buttons on narrow screens', () => {
    const sceneHeight = 680;
    const buttonSize = 256;
    const hintHeight = 144;
    const placement = getTouchZoomHintPlacement(
      sceneHeight,
      buttonSize,
      hintHeight
    );
    const buttonRowTop =
      sceneHeight -
      TOUCH_CONTROL_BUTTON_MARGIN -
      buttonSize * 2 -
      TOUCH_CONTROL_BUTTON_GAP;
    const hintTop = sceneHeight / 2 + placement.y;
    const hintBottom = hintTop + hintHeight * placement.scale;

    assert.ok(placement.scale < 1);
    assert.ok(hintTop >= 0);
    assert.ok(
      hintBottom <= buttonRowTop - TOUCH_CONTROL_BUTTON_GAP
    );
  });
});
