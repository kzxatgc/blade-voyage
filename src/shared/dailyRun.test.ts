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
    const { addDailyChallengePlayTime, isDailyChallengeRunMetrics } =
      await import(dailyRunUrl);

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
      () => addDailyChallengePlayTime({ activePlayTimeMs: 0, retries: 0 }, -1),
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
    assert.deepEqual(score, {
      timeMultiplier: Math.pow(0.5, 0.25),
      retryMultiplier: 0.8,
      total: 67_272,
    });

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

  void it('derives deterministic UTC date strings and previous dates', async () => {
    const { getUtcDateString, getPreviousUtcDateString } = await import(
      dailyRunUrl
    );

    const testDate = new Date(Date.UTC(2026, 10, 28, 12, 0, 0));
    assert.equal(getUtcDateString(testDate), '2026-11-28');

    assert.equal(getPreviousUtcDateString('2026-11-28'), '2026-11-27');
    assert.equal(getPreviousUtcDateString('2026-03-01'), '2026-02-28');
    assert.equal(getPreviousUtcDateString('2024-03-01'), '2024-02-29'); // Leap year
    assert.equal(getPreviousUtcDateString('2026-01-01'), '2025-12-31');

    assert.throws(
      () => getPreviousUtcDateString('invalid'),
      /Invalid date string/
    );
  });

  void it('compares daily results by score, time, and retries in tie-break order', async () => {
    const { isBetterDailyResult } = await import(dailyRunUrl);

    // Higher score wins
    assert.equal(
      isBetterDailyResult(
        { score: 90000, activePlayTimeMs: 40000, retries: 0 },
        { score: 85000, activePlayTimeMs: 30000, retries: 0 }
      ),
      true
    );
    assert.equal(
      isBetterDailyResult(
        { score: 80000, activePlayTimeMs: 20000, retries: 0 },
        { score: 85000, activePlayTimeMs: 30000, retries: 0 }
      ),
      false
    );

    // Tied score: lower time wins
    assert.equal(
      isBetterDailyResult(
        { score: 85000, activePlayTimeMs: 29000, retries: 1 },
        { score: 85000, activePlayTimeMs: 30000, retries: 0 }
      ),
      true
    );
    assert.equal(
      isBetterDailyResult(
        { score: 85000, activePlayTimeMs: 31000, retries: 0 },
        { score: 85000, activePlayTimeMs: 30000, retries: 1 }
      ),
      false
    );

    // Tied score and time: fewer retries wins
    assert.equal(
      isBetterDailyResult(
        { score: 85000, activePlayTimeMs: 30000, retries: 0 },
        { score: 85000, activePlayTimeMs: 30000, retries: 1 }
      ),
      true
    );
    assert.equal(
      isBetterDailyResult(
        { score: 85000, activePlayTimeMs: 30000, retries: 2 },
        { score: 85000, activePlayTimeMs: 30000, retries: 1 }
      ),
      false
    );

    // Exact match: not better
    assert.equal(
      isBetterDailyResult(
        { score: 85000, activePlayTimeMs: 30000, retries: 1 },
        { score: 85000, activePlayTimeMs: 30000, retries: 1 }
      ),
      false
    );
  });

  void it('resolves daily challenge map definitions deterministically by date', async () => {
    const { getDailyChallengeDefinition } = await import(dailyRunUrl);

    const testPool = [
      { mapFile: 'maps/daily-01.json', cacheKey: 'daily-challenge-map-01' },
      { mapFile: 'maps/daily-02.json', cacheKey: 'daily-challenge-map-02' },
      { mapFile: 'maps/daily-03.json', cacheKey: 'daily-challenge-map-03' },
    ];

    // Same date always resolves to same definition
    const defA1 = getDailyChallengeDefinition('2026-11-28', testPool);
    const defA2 = getDailyChallengeDefinition('2026-11-28', testPool);
    assert.deepEqual(defA1, defA2);

    // Resolves from default pool
    const defaultDef = getDailyChallengeDefinition('2026-11-28');
    assert.equal(defaultDef.mapFile, 'maps/daily-01.json');
    assert.equal(defaultDef.cacheKey, 'daily-challenge-map-01');

    // Throws on empty pool
    assert.throws(
      () => getDailyChallengeDefinition('2026-11-28', []),
      /cannot be empty/
    );
  });
});
