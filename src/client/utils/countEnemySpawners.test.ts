/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MapData } from '../../shared/types';
import { countEnemySpawners } from './countEnemySpawners.ts';

void describe('countEnemySpawners', () => {
  void it('counts supported enemy spawners on and off the grid, but not player spawners', () => {
    const mapData: MapData = {
      tiles: {
        '0;0': { type: 'spawner', variant: 0, loc: [0, 0] },
        '1;0': { type: 'spawner', variant: 1, loc: [1, 0] },
        '2;0': { type: 'spawner', variant: 2, loc: [2, 0] },
        '3;0': { type: 'spawner', variant: 3, loc: [3, 0] },
        '4;0': { type: 'spawner', variant: 4, loc: [4, 0] },
        '5;0': { type: 'grass', variant: 1, loc: [5, 0] },
      },
      off_grid_tiles: [
        {
          type: 'spawner',
          variant: 3,
          depth: 'front',
          status: 'static',
          pos: [192, 0],
        },
        {
          type: 'spawner',
          variant: 0,
          depth: 'front',
          status: 'static',
          pos: [224, 0],
        },
        {
          type: 'spawner',
          depth: 'front',
          status: 'static',
          pos: [256, 0],
        },
        {
          type: 'grass',
          variant: 1,
          depth: 'front',
          status: 'static',
          pos: [288, 0],
        },
      ],
    };

    assert.equal(countEnemySpawners(mapData), 4);
  });
});
