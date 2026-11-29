import type { MapData } from '../../shared/types';

export function countEnemySpawners(
  mapData: Pick<MapData, 'tiles' | 'off_grid_tiles'>
): number {
  return [...Object.values(mapData.tiles), ...mapData.off_grid_tiles].filter(
    (tile) =>
      tile.type === 'spawner' &&
      tile.variant !== undefined &&
      Number.isInteger(tile.variant) &&
      tile.variant >= 1 &&
      tile.variant <= 3
  ).length;
}
