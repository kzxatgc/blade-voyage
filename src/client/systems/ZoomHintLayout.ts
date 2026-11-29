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
};

export function getTouchZoomHintPlacement(
  sceneHeight: number,
  buttonSize: number,
  hintHeight: number
): TouchZoomHintPlacement {
  const buttonRowTop =
    sceneHeight -
    TOUCH_CONTROL_BUTTON_MARGIN -
    buttonSize * 2 -
    TOUCH_CONTROL_BUTTON_GAP;
  const availableHeight = Math.max(
    0,
    buttonRowTop - TOUCH_CONTROL_BUTTON_GAP
  );
  const scale =
    hintHeight > 0 ? Math.min(1, availableHeight / hintHeight) : 1;
  const scaledHintHeight = hintHeight * scale;

  return {
    scale,
    y:
      buttonRowTop -
      TOUCH_CONTROL_BUTTON_GAP -
      scaledHintHeight -
      sceneHeight / 2,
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
