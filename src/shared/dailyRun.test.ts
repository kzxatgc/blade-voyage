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
});
