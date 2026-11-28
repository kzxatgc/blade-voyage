import type { DailyChallengeRunMetrics } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isDailyChallengeRunMetrics(
  value: unknown
): value is DailyChallengeRunMetrics {
  return (
    isRecord(value) &&
    typeof value.activePlayTimeMs === 'number' &&
    Number.isFinite(value.activePlayTimeMs) &&
    value.activePlayTimeMs >= 0 &&
    typeof value.retries === 'number' &&
    Number.isSafeInteger(value.retries) &&
    value.retries >= 0
  );
}

export function addDailyChallengePlayTime(
  metrics: DailyChallengeRunMetrics,
  deltaMs: number
): DailyChallengeRunMetrics {
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    throw new RangeError('Daily challenge play time delta must be non-negative.');
  }

  return {
    ...metrics,
    activePlayTimeMs: metrics.activePlayTimeMs + deltaMs,
  };
}

export function incrementDailyChallengeRetries(
  metrics: DailyChallengeRunMetrics
): DailyChallengeRunMetrics {
  return {
    ...metrics,
    retries: metrics.retries + 1,
  };
}
