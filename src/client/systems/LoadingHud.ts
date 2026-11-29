import { getActionPromptUnitScale } from './ActionPromptLayout.ts';
import { getResponsiveSettingsScale } from './SettingsUI.ts';

const LOADING_BAR_BORDER_WIDTH_CSS = 468;
const LOADING_BAR_BORDER_HEIGHT_CSS = 32;
const LOADING_BAR_PADDING_CSS = 2;
const LOADING_BAR_MIN_FILL_CSS = 4;
const LOADING_BAR_BORDER_STROKE_CSS = 1;
const LOADING_BAR_SAFE_MARGIN_CSS = 24;
const LOADING_RUNNER_HEIGHT_CSS = 64;

export type LoadingLayout = {
  unitScale: number;
  responsiveScale: number;
  barBorderWidth: number;
  barBorderHeight: number;
  barBorderStroke: number;
  barLeftX: number;
  barMinFillWidth: number;
  barMaxFillWidth: number;
  barFillHeight: number;
  runnerHeight: number;
};

export type CoverSize = {
  width: number;
  height: number;
};

export function getLoadingLayout(
  sceneWidth: number,
  sceneHeight: number,
  canvasWidth: number,
  canvasHeight: number
): LoadingLayout {
  const unitScale = getActionPromptUnitScale(
    sceneWidth,
    sceneHeight,
    canvasWidth,
    canvasHeight
  );
  const safeCanvasWidth =
    Number.isFinite(canvasWidth) && canvasWidth > 0 ? canvasWidth : sceneWidth;
  const availableWidthCss = Math.max(
    1,
    safeCanvasWidth - LOADING_BAR_SAFE_MARGIN_CSS * 2
  );
  const responsiveScale = Math.min(
    getResponsiveSettingsScale(safeCanvasWidth),
    availableWidthCss / LOADING_BAR_BORDER_WIDTH_CSS
  );
  const scale = unitScale * responsiveScale;
  const barBorderWidth = LOADING_BAR_BORDER_WIDTH_CSS * scale;
  const barBorderHeight = LOADING_BAR_BORDER_HEIGHT_CSS * scale;
  const barPadding = LOADING_BAR_PADDING_CSS * scale;
  const barMaxFillWidth = Math.max(1, barBorderWidth - barPadding * 2);
  const barMinFillWidth = Math.min(
    barMaxFillWidth,
    LOADING_BAR_MIN_FILL_CSS * scale
  );
  const barFillHeight = Math.max(1, barBorderHeight - barPadding * 2);

  return {
    unitScale,
    responsiveScale,
    barBorderWidth,
    barBorderHeight,
    barBorderStroke: Math.max(1, LOADING_BAR_BORDER_STROKE_CSS * scale),
    barLeftX: sceneWidth / 2 - barMaxFillWidth / 2,
    barMinFillWidth,
    barMaxFillWidth,
    barFillHeight,
    runnerHeight: LOADING_RUNNER_HEIGHT_CSS * scale,
  };
}

export function getCoverBackgroundSize(
  sceneWidth: number,
  sceneHeight: number,
  textureWidth: number,
  textureHeight: number
): CoverSize {
  if (
    !Number.isFinite(sceneWidth) ||
    sceneWidth <= 0 ||
    !Number.isFinite(sceneHeight) ||
    sceneHeight <= 0 ||
    !Number.isFinite(textureWidth) ||
    textureWidth <= 0 ||
    !Number.isFinite(textureHeight) ||
    textureHeight <= 0
  ) {
    return {
      width: Math.max(1, sceneWidth),
      height: Math.max(1, sceneHeight),
    };
  }

  const coverScale = Math.max(
    sceneWidth / textureWidth,
    sceneHeight / textureHeight
  );
  return {
    width: textureWidth * coverScale,
    height: textureHeight * coverScale,
  };
}

export function getLoadingRunnerCenterX(
  barLeftX: number,
  progress: number,
  runnerWidth: number,
  barWidth: number,
  endCapRatio: number
): number {
  if (
    !Number.isFinite(barLeftX) ||
    !Number.isFinite(progress) ||
    progress < 0 ||
    progress > 1 ||
    !Number.isFinite(runnerWidth) ||
    runnerWidth <= 0 ||
    !Number.isFinite(barWidth) ||
    barWidth <= 0 ||
    !Number.isFinite(endCapRatio) ||
    endCapRatio <= 0 ||
    endCapRatio > 1
  ) {
    throw new RangeError('Loading runner layout values are invalid.');
  }

  const minimumCenterX = barLeftX + runnerWidth / 2;
  const maximumCenterX = barLeftX + barWidth * endCapRatio;
  return minimumCenterX + (maximumCenterX - minimumCenterX) * progress;
}
