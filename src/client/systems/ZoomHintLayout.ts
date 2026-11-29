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

export const TOUCH_CONTROL_BUTTON_SIZE_CSS = 64;
export const TOUCH_CONTROL_BUTTON_MARGIN = 24;
export const TOUCH_CONTROL_BUTTON_GAP = 12;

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

export function getZoomHintVisibility(
  targetZoom: number,
  hintsEnabled = true
): ZoomHintVisibility {
  return {
    zoomIn: hintsEnabled && targetZoom < MAX_ZOOM,
    zoomOut: hintsEnabled && targetZoom > MIN_ZOOM,
  };
}
