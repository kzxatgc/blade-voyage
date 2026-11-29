/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatLeaderboardRank } from './formatLeaderboardRank.ts';

void describe('formatLeaderboardRank', () => {
  void it('uses compact units while keeping every rank field four characters', () => {
    const cases = [
      [9_999, '9999'],
      [10_000, '10k'],
      [100_000, '100k'],
      [999_999, '999k'],
      [1_000_000, '1m'],
      [10_000_000, '10m'],
      [100_000_000, '100m'],
      [1_000_000_000, '1B'],
      [1_000_000_000_000, '1T'],
      [1_000_000_000_000_000, '1Q'],
      [Number.MAX_SAFE_INTEGER, '9Q'],
    ] as const;

    for (const [rank, expected] of cases) {
      const formatted = formatLeaderboardRank(rank);
      assert.equal(formatted.trim(), expected);
      assert.equal(formatted.length, 4);
    }
  });
});
