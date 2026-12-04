/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatDisplayZoom,
  getDisplayZoomValue,
  getTouchControlButtonSize,
  getTouchZoomHintPlacement,
  getZoomHintVisibility,
  TOUCH_CONTROL_BUTTON_GAP,
  TOUCH_CONTROL_BUTTON_MARGIN,
  TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS,
  TOUCH_CONTROL_BUTTON_MIN_SIZE_CSS,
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

void describe('Responsive touch control button sizing', () => {
  void it('clamps to the 64 CSS px minimum on phone viewports', () => {
    const size = getTouchControlButtonSize(1280, 680, 375);
    assert.equal(size, (TOUCH_CONTROL_BUTTON_MIN_SIZE_CSS * 1280) / 375);
  });

  void it('scales up to 128 CSS px on tablet and large viewports', () => {
    const tabletSize = getTouchControlButtonSize(1280, 680, 1024);
    assert.equal(tabletSize, (TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS * 1280) / 1024);

    const desktopSize = getTouchControlButtonSize(1280, 680, 1280);
    assert.equal(desktopSize, TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS);
  });

  void it('scales proportionally between 64 and 128 CSS px on mid-sized viewports', () => {
    const size = getTouchControlButtonSize(1280, 680, 768);
    const cssSize = (size * 768) / 1280;
    assert.ok(cssSize > TOUCH_CONTROL_BUTTON_MIN_SIZE_CSS);
    assert.ok(cssSize < TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS);
  });

  void it('shrinks buttons on very narrow viewports so clusters and zoom hint never overlap', () => {
    const sceneWidth = 1280;
    const size = getTouchControlButtonSize(sceneWidth, 680, 240);
    const leftClusterRight =
      TOUCH_CONTROL_BUTTON_MARGIN + size * 2 + TOUCH_CONTROL_BUTTON_GAP;
    const rightClusterLeft = sceneWidth - leftClusterRight;
    assert.ok(rightClusterLeft - leftClusterRight >= 180);
  });

  void it('shrinks buttons on short viewports so two button rows fit vertically', () => {
    const sceneHeight = 360;
    const size = getTouchControlButtonSize(1280, sceneHeight, 960);
    const twoRowsHeight =
      TOUCH_CONTROL_BUTTON_MARGIN + size * 2 + TOUCH_CONTROL_BUTTON_GAP;
    assert.ok(twoRowsHeight < sceneHeight);
  });
});

void describe('Display zoom mapping', () => {
  void it('maps internal zoom levels 0.5, 1.0, 2.0, 3.0 to 0.25, 0.5, 1.0, 2.0', () => {
    assert.equal(getDisplayZoomValue(0.5), 0.25);
    assert.equal(getDisplayZoomValue(1.0), 0.5);
    assert.equal(getDisplayZoomValue(2.0), 1.0);
    assert.equal(getDisplayZoomValue(3.0), 2.0);
  });

  void it('shows two decimals only between 0.5 and 0.25, and one decimal at 0.5 and above', () => {
    assert.deepEqual(formatDisplayZoom(0.5), { whole: '0', fraction: '25' });
    assert.deepEqual(formatDisplayZoom(0.8), { whole: '0', fraction: '40' });
    assert.deepEqual(formatDisplayZoom(1.0), { whole: '0', fraction: '5' });
    assert.deepEqual(formatDisplayZoom(1.5), { whole: '0', fraction: '8' });
    assert.deepEqual(formatDisplayZoom(2.0), { whole: '1', fraction: '0' });
    assert.deepEqual(formatDisplayZoom(3.0), { whole: '2', fraction: '0' });
  });
});
