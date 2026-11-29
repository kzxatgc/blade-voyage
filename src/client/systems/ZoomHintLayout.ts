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

const MIN_ZOOM = Math.min(...ZOOM_LEVELS);
const MAX_ZOOM = Math.max(...ZOOM_LEVELS);

export function getZoomHintVisibility(
  targetZoom: number,
  hintsEnabled = true
): ZoomHintVisibility {
  return {
    zoomIn: hintsEnabled && targetZoom < MAX_ZOOM,
    zoomOut: hintsEnabled && targetZoom > MIN_ZOOM,
  };
}
