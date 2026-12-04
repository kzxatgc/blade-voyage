import { ZOOM_LEVELS } from '../../shared/constants.ts';

export type ZoomHintVisibility = {
  zoomIn: boolean;
  zoomOut: boolean;
};

export const MOBILE_ZOOM_HINT_KEYCAP_FRAMES: Readonly<
  Record<'zoomIn' | 'zoomOut', number>
> = {
  zoomIn: 42,
  zoomOut: 43,
};

export const TOUCH_CONTROL_BUTTON_MIN_SIZE_CSS = 64;
export const TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS = 128;
export const TOUCH_CONTROL_BUTTON_SIZE_CSS = TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS;
export const TOUCH_CONTROL_BUTTON_SCALE_BREAKPOINT_CSS = 960;
export const TOUCH_CONTROL_BUTTON_MARGIN = 24;
export const TOUCH_CONTROL_BUTTON_GAP = 12;

const DEFAULT_TOUCH_SCENE_WIDTH = 1280;
const DEFAULT_TOUCH_SCENE_HEIGHT = 680;
const TOUCH_CONTROL_MIN_HINT_GAP_WIDTH = 180;
const TOUCH_CONTROL_TOP_CLEARANCE = 140;

export function getTouchControlButtonSize(
  sceneWidth: number,
  sceneHeight: number,
  canvasWidth: number
): number {
  const safeSceneWidth =
    Number.isFinite(sceneWidth) && sceneWidth > 0
      ? sceneWidth
      : DEFAULT_TOUCH_SCENE_WIDTH;
  const safeSceneHeight =
    Number.isFinite(sceneHeight) && sceneHeight > 0
      ? sceneHeight
      : DEFAULT_TOUCH_SCENE_HEIGHT;
  const safeCanvasWidth =
    Number.isFinite(canvasWidth) && canvasWidth > 0
      ? canvasWidth
      : safeSceneWidth;

  const responsiveCssSize = Math.max(
    TOUCH_CONTROL_BUTTON_MIN_SIZE_CSS,
    Math.min(
      TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS,
      (safeCanvasWidth / TOUCH_CONTROL_BUTTON_SCALE_BREAKPOINT_CSS) *
        TOUCH_CONTROL_BUTTON_MAX_SIZE_CSS
    )
  );
  const targetSceneSize =
    (responsiveCssSize * safeSceneWidth) / safeCanvasWidth;

  const maxSceneSizeByWidth = Math.max(
    0,
    (safeSceneWidth -
      TOUCH_CONTROL_BUTTON_MARGIN * 2 -
      TOUCH_CONTROL_BUTTON_GAP * 4 -
      TOUCH_CONTROL_MIN_HINT_GAP_WIDTH) /
      4
  );
  const maxSceneSizeByHeight = Math.max(
    0,
    (safeSceneHeight -
      TOUCH_CONTROL_BUTTON_MARGIN -
      TOUCH_CONTROL_BUTTON_GAP -
      TOUCH_CONTROL_TOP_CLEARANCE) /
      2
  );

  return Math.min(targetSceneSize, maxSceneSizeByWidth, maxSceneSizeByHeight);
}

const MIN_ZOOM = Math.min(...ZOOM_LEVELS);
const MAX_ZOOM = Math.max(...ZOOM_LEVELS);

export type TouchZoomHintPlacement = {
  scale: number;
  y: number;
  stacked: boolean;
};

export function getTouchZoomHintPlacement(
  sceneWidth: number,
  sceneHeight: number,
  buttonSize: number,
  groupWidths: readonly number[],
  hintHeight: number,
  horizontalGap: number,
  verticalGap: number,
  bottomMargin: number
): TouchZoomHintPlacement {
  const sideClusterWidth =
    TOUCH_CONTROL_BUTTON_MARGIN +
    buttonSize * 2 +
    TOUCH_CONTROL_BUTTON_GAP * 2;
  const availableWidth = Math.max(0, sceneWidth - sideClusterWidth * 2);
  const singleRowWidth =
    groupWidths.reduce((sum, w) => sum + w, 0) +
    horizontalGap * Math.max(0, groupWidths.length - 1);
  const maxGroupWidth =
    groupWidths.length > 0 ? Math.max(...groupWidths) : 0;
  const stacked = groupWidths.length > 1 && singleRowWidth > availableWidth;
  const targetWidth = stacked ? maxGroupWidth : singleRowWidth;
  const scale =
    targetWidth > 0 ? Math.min(1, availableWidth / targetWidth) : 1;
  const totalHeight = stacked
    ? (hintHeight * groupWidths.length +
        verticalGap * Math.max(0, groupWidths.length - 1)) *
      scale
    : hintHeight * scale;

  return {
    scale,
    y: sceneHeight / 2 - bottomMargin - totalHeight,
    stacked,
  };
}

export function getDisplayZoomValue(cameraZoom: number): number {
  if (!Number.isFinite(cameraZoom)) {
    return 1;
  }
  if (cameraZoom <= 2) {
    return Math.max(0, cameraZoom * 0.5);
  }
  return cameraZoom - 1;
}

export function formatDisplayZoom(cameraZoom: number): {
  whole: string;
  fraction: string;
} {
  const displayZoom = getDisplayZoomValue(cameraZoom);
  const text =
    displayZoom < 0.495 ? displayZoom.toFixed(2) : displayZoom.toFixed(1);
  const [whole = '0', fraction = '0'] = text.split('.');
  return { whole, fraction };
}

export function getZoomHintVisibility(
  targetZoom: number,
  hintsEnabled = true
): ZoomHintVisibility {
  return {
    zoomIn: hintsEnabled && targetZoom < MAX_ZOOM,
    zoomOut: hintsEnabled && targetZoom > MIN_ZOOM,
  };
}
