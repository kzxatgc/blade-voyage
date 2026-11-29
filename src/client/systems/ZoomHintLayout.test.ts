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

  void it('places mobile hints at the bottom in one row when space allows', () => {
    const sceneWidth = 1280;
    const sceneHeight = 680;
    const buttonSize = 100;
    const groupWidths = [140, 150];
    const hintHeight = 40;
    const horizontalGap = 12;
    const verticalGap = 6;
    const bottomMargin = 18;
    const placement = getTouchZoomHintPlacement(
      sceneWidth,
      sceneHeight,
      buttonSize,
      groupWidths,
      hintHeight,
      horizontalGap,
      verticalGap,
      bottomMargin
    );
    const hintBottom = sceneHeight / 2 + placement.y + hintHeight * placement.scale;

    assert.equal(placement.stacked, false);
    assert.equal(placement.scale, 1);
    assert.equal(hintBottom, sceneHeight - bottomMargin);
  });

  void it('stacks mobile hints into two rows on narrow screens so they stay larger without overlapping touch buttons', () => {
    const sceneWidth = 1280;
    const sceneHeight = 680;
    const buttonSize = 218;
    const groupWidths = [260, 280];
    const hintHeight = 90;
    const horizontalGap = 30;
    const verticalGap = 15;
    const bottomMargin = 18;
    const placement = getTouchZoomHintPlacement(
      sceneWidth,
      sceneHeight,
      buttonSize,
      groupWidths,
      hintHeight,
      horizontalGap,
      verticalGap,
      bottomMargin
    );
    const leftButtonsRight =
      TOUCH_CONTROL_BUTTON_MARGIN +
      buttonSize * 2 +
      TOUCH_CONTROL_BUTTON_GAP;
    const rightButtonsLeft = sceneWidth - leftButtonsRight;
    const widestRow = Math.max(...groupWidths) * placement.scale;
    const hintLeft = sceneWidth / 2 - widestRow / 2;
    const hintRight = sceneWidth / 2 + widestRow / 2;

    assert.equal(placement.stacked, true);
    assert.equal(placement.scale, 1);
    assert.ok(hintLeft >= leftButtonsRight + TOUCH_CONTROL_BUTTON_GAP);
    assert.ok(hintRight <= rightButtonsLeft - TOUCH_CONTROL_BUTTON_GAP);
  });
});
