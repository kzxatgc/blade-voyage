type ScreenPoint = {
  x: number;
  y: number;
};

type Viewport = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type OffscreenEnemyIndicatorPlacement = ScreenPoint & {
  rotation: number;
  scale: number;
};

const EDGE_INSET = 32;
const TOP_INSET = 72;
const MIN_SCALE = 0.9;
const MAX_SCALE = 1.8;
const SCALE_DISTANCE = 1200;
const MIN_MARKER_SPACING = 24;

type ViewportEdge = 'left' | 'right' | 'top' | 'bottom';

export function getOffscreenEnemyIndicatorPlacement(
  target: ScreenPoint,
  viewport: Viewport,
  worldDistance: number
): OffscreenEnemyIndicatorPlacement | undefined {
  const rightEdge = viewport.x + viewport.width;
  const bottomEdge = viewport.y + viewport.height;
  if (
    target.x >= viewport.x &&
    target.x <= rightEdge &&
    target.y >= viewport.y &&
    target.y <= bottomEdge
  ) {
    return undefined;
  }

  const centerX = viewport.x + viewport.width / 2;
  const centerY = viewport.y + viewport.height / 2;
  const deltaX = target.x - centerX;
  const deltaY = target.y - centerY;
  const left = viewport.x + EDGE_INSET;
  const right = rightEdge - EDGE_INSET;
  const top = viewport.y + TOP_INSET;
  const bottom = bottomEdge - EDGE_INSET;
  const horizontalIntersection =
    deltaX > 0
      ? (right - centerX) / deltaX
      : deltaX < 0
        ? (left - centerX) / deltaX
        : Number.POSITIVE_INFINITY;
  const verticalIntersection =
    deltaY > 0
      ? (bottom - centerY) / deltaY
      : deltaY < 0
        ? (top - centerY) / deltaY
        : Number.POSITIVE_INFINITY;
  const intersection = Math.min(
    horizontalIntersection,
    verticalIntersection
  );
  const distanceProgress = Math.min(
    Math.max(worldDistance, 0) / SCALE_DISTANCE,
    1
  );

  return {
    x: centerX + deltaX * intersection,
    y: centerY + deltaY * intersection,
    // The supplied sprite points left when its rotation is zero.
    rotation: Math.atan2(deltaY, deltaX) + Math.PI,
    scale: MAX_SCALE - distanceProgress * (MAX_SCALE - MIN_SCALE),
  };
}

export function spreadOffscreenEnemyIndicatorPlacements(
  placements: readonly OffscreenEnemyIndicatorPlacement[],
  viewport: Viewport
): OffscreenEnemyIndicatorPlacement[] {
  const result = placements.map((placement) => ({ ...placement }));
  const groups = new Map<ViewportEdge, number[]>();
  const left = viewport.x + EDGE_INSET;
  const right = viewport.x + viewport.width - EDGE_INSET;
  const top = viewport.y + TOP_INSET;
  const bottom = viewport.y + viewport.height - EDGE_INSET;

  for (let index = 0; index < result.length; index += 1) {
    const placement = result[index];
    if (!placement) {
      continue;
    }

    const edgeDistances: [ViewportEdge, number][] = [
      ['left', Math.abs(placement.x - left)],
      ['right', Math.abs(placement.x - right)],
      ['top', Math.abs(placement.y - top)],
      ['bottom', Math.abs(placement.y - bottom)],
    ];
    let nearestEdge = edgeDistances[0];
    for (const edgeDistance of edgeDistances.slice(1)) {
      if (nearestEdge && edgeDistance[1] < nearestEdge[1]) {
        nearestEdge = edgeDistance;
      }
    }
    const edge = nearestEdge?.[0];
    if (!edge) {
      continue;
    }

    const group = groups.get(edge) ?? [];
    group.push(index);
    groups.set(edge, group);
  }

  for (const [edge, indexes] of groups) {
    if (indexes.length < 2) {
      continue;
    }

    const verticalEdge = edge === 'left' || edge === 'right';
    const min = verticalEdge ? top : left;
    const max = verticalEdge ? bottom : right;
    const gap = Math.min(
      MIN_MARKER_SPACING,
      (max - min) / (indexes.length - 1)
    );
    indexes.sort((a, b) => {
      const first = result[a];
      const second = result[b];
      if (!first || !second) {
        return 0;
      }
      return verticalEdge ? first.y - second.y : first.x - second.x;
    });

    let previousCoordinate = min - gap;
    for (const index of indexes) {
      const placement = result[index];
      if (!placement) {
        continue;
      }
      const coordinate = verticalEdge ? placement.y : placement.x;
      const nextCoordinate = Math.max(coordinate, previousCoordinate + gap);
      if (verticalEdge) {
        placement.y = nextCoordinate;
      } else {
        placement.x = nextCoordinate;
      }
      previousCoordinate = nextCoordinate;
    }

    const overflow = previousCoordinate - max;
    if (overflow > 0) {
      for (const index of indexes) {
        const placement = result[index];
        if (!placement) {
          continue;
        }
        if (verticalEdge) {
          placement.y -= overflow;
        } else {
          placement.x -= overflow;
        }
      }
    }
  }

  return result;
}
