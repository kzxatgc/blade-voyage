import {
  getResponsiveSettingsScale,
  SETTINGS_BUTTON_MARGIN_CSS,
} from './SettingsUI.ts';
import {
  TOUCH_CONTROL_BUTTON_GAP,
  TOUCH_CONTROL_BUTTON_MARGIN,
  TOUCH_CONTROL_BUTTON_SIZE_CSS,
} from './ZoomHintLayout.ts';

export type ActionPromptScreenPlacement = {
  x: number;
  top: number;
};

export const getActionPromptUnitScale = (
  sceneWidth: number,
  sceneHeight: number,
  canvasWidth: number,
  canvasHeight: number
): number => {
  if (
    !Number.isFinite(sceneWidth) ||
    sceneWidth <= 0 ||
    !Number.isFinite(sceneHeight) ||
    sceneHeight <= 0 ||
    !Number.isFinite(canvasWidth) ||
    canvasWidth <= 0 ||
    !Number.isFinite(canvasHeight) ||
    canvasHeight <= 0
  ) {
    return 1;
  }

  return Math.min(
    sceneWidth / canvasWidth,
    sceneHeight / canvasHeight
  );
};

export const getActionPromptScale = (
  sceneWidth: number,
  sceneHeight: number,
  canvasWidth: number,
  canvasHeight: number
): number => {
  const unitScale = getActionPromptUnitScale(
    sceneWidth,
    sceneHeight,
    canvasWidth,
    canvasHeight
  );
  if (!Number.isFinite(canvasWidth) || canvasWidth <= 0) {
    return unitScale;
  }

  return unitScale * getResponsiveSettingsScale(canvasWidth);
};

export const getActionPromptScreenPlacement = (
  sceneWidth: number,
  sceneHeight: number,
  canvasWidth: number,
  unitScale: number,
  maxRowWidth: number,
  totalHeight: number,
  edgePadding: number,
  touchControlsEnabled: boolean
): ActionPromptScreenPlacement => {
  const defaultX = -sceneWidth / 2 + edgePadding * unitScale;
  const defaultTop = -totalHeight / 2;

  if (!touchControlsEnabled || sceneHeight <= 0) {
    return { x: defaultX, top: defaultTop };
  }

  const buttonSize =
    canvasWidth > 0
      ? (TOUCH_CONTROL_BUTTON_SIZE_CSS * sceneWidth) / canvasWidth
      : TOUCH_CONTROL_BUTTON_SIZE_CSS;
  const buttonRowTop =
    sceneHeight -
    TOUCH_CONTROL_BUTTON_MARGIN -
    buttonSize * 2 -
    TOUCH_CONTROL_BUTTON_GAP;
  const defaultHintBottom = sceneHeight / 2 + totalHeight / 2;

  if (defaultHintBottom + TOUCH_CONTROL_BUTTON_GAP >= buttonRowTop) {
    return {
      x: -maxRowWidth / 2,
      top: -sceneHeight / 2 + SETTINGS_BUTTON_MARGIN_CSS * unitScale,
    };
  }

  return { x: defaultX, top: defaultTop };
};
