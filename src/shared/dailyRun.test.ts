/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DailyChallengeRunMetrics } from './types.js';

const dailyRunUrl = new URL('./dailyRun.ts', import.meta.url).href;

void describe('Daily challenge run metrics', () => {
  void it('accumulates active play time and preserves it when recording retries', async () => {
    const { addDailyChallengePlayTime, incrementDailyChallengeRetries } =
      await import(dailyRunUrl);
    const initial: DailyChallengeRunMetrics = {
      activePlayTimeMs: 1250,
      retries: 1,
    };
    const afterPlay = addDailyChallengePlayTime(initial, 500);
    const afterRetry = incrementDailyChallengeRetries(afterPlay);

    assert.deepEqual(afterPlay, {
      activePlayTimeMs: 1750,
      retries: 1,
    });
    assert.deepEqual(afterRetry, {
      activePlayTimeMs: 1750,
      retries: 2,
    });
    assert.deepEqual(initial, {
      activePlayTimeMs: 1250,
      retries: 1,
    });
  });

  void it('rejects invalid restart data and negative time deltas', async () => {
    const {
      addDailyChallengePlayTime,
      isDailyChallengeRunMetrics,
    } = await import(dailyRunUrl);

    assert.equal(
      isDailyChallengeRunMetrics({ activePlayTimeMs: 250, retries: 2 }),
      true
    );
    assert.equal(
      isDailyChallengeRunMetrics({ activePlayTimeMs: -1, retries: 2 }),
      false
    );
    assert.equal(
      isDailyChallengeRunMetrics({ activePlayTimeMs: 250, retries: 1.5 }),
      false
    );
    assert.throws(
      () =>
        addDailyChallengePlayTime(
          { activePlayTimeMs: 0, retries: 0 },
          -1
        ),
      /must be non-negative/
    );
  });

  void it('applies exponential time decay and a compounding retry factor', async () => {
    const { calculateDailyChallengeScore } = await import(dailyRunUrl);

    assert.deepEqual(
      calculateDailyChallengeScore({
        activePlayTimeMs: 0,
        retries: 0,
      }),
      {
        timeMultiplier: 1,
        retryMultiplier: 1,
        total: 100_000,
      }
    );

    const score = calculateDailyChallengeScore({
      activePlayTimeMs: 30_000,
      retries: 1,
    });
    assert.deepEqual(
      score,
      {
        timeMultiplier: Math.pow(0.5, 0.25),
        retryMultiplier: 0.8,
        total: 67_272,
      }
    );

    assert.equal(
      calculateDailyChallengeScore({
        activePlayTimeMs: 120_000,
        retries: 2,
      }).total,
      32_000
    );
  });

  void it('formats active play time as minutes and seconds', async () => {
    const { formatDailyChallengeTime } = await import(dailyRunUrl);

    assert.equal(formatDailyChallengeTime(0), '00M 00S');
    assert.equal(formatDailyChallengeTime(65_900), '01M 05S');
    assert.equal(formatDailyChallengeTime(3_600_000), '60M 00S');
  });
});
