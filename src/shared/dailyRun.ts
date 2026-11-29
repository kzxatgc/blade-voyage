import type {
  DailyChallengeRunMetrics,
  DailyChallengeScoreBreakdown,
} from './types';

const DAILY_MAX_SCORE = 100_000;
const DAILY_TIME_HALF_LIFE_SECONDS = 120;
const DAILY_RETRY_MULTIPLIER = 0.8;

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
    throw new RangeError(
      'Daily challenge play time delta must be non-negative.'
    );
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

export function calculateDailyChallengeScore(
  metrics: DailyChallengeRunMetrics
): DailyChallengeScoreBreakdown {
  const timeMultiplier = Math.pow(
    0.5,
    metrics.activePlayTimeMs / (DAILY_TIME_HALF_LIFE_SECONDS * 1000)
  );
  const retryMultiplier = Math.pow(DAILY_RETRY_MULTIPLIER, metrics.retries);

  return {
    timeMultiplier,
    retryMultiplier,
    total: Math.round(DAILY_MAX_SCORE * timeMultiplier * retryMultiplier),
  };
}

export function formatDailyChallengeTime(activePlayTimeMs: number): string {
  const totalSeconds = Math.floor(activePlayTimeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}M ${String(seconds).padStart(2, '0')}S`;
}

export function getUtcDateString(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPreviousUtcDateString(dateString: string): string {
  const parts = dateString.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) {
    throw new Error(`Invalid date string: ${dateString}`);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return getUtcDateString(date);
}

export type DailyResultComparison = {
  score: number;
  activePlayTimeMs: number;
  retries: number;
};

export type DailyChallengeDefinition = {
  mapFile: string;
  cacheKey: string;
};

export const DAILY_MAP_POOL: readonly DailyChallengeDefinition[] = [
  { mapFile: 'maps/d01.json', cacheKey: 'daily-challenge-map-01' },
  { mapFile: 'maps/d02.json', cacheKey: 'daily-challenge-map-02' },
  { mapFile: 'maps/d03.json', cacheKey: 'daily-challenge-map-03' },
  { mapFile: 'maps/d04.json', cacheKey: 'daily-challenge-map-04' },
  { mapFile: 'maps/d05.json', cacheKey: 'daily-challenge-map-05' },
  { mapFile: 'maps/d06.json', cacheKey: 'daily-challenge-map-06' },
  { mapFile: 'maps/d07.json', cacheKey: 'daily-challenge-map-07' },
];

export function getDailyChallengeDefinition(
  dateString: string,
  pool: readonly DailyChallengeDefinition[] = DAILY_MAP_POOL
): DailyChallengeDefinition {
  if (pool.length === 0) {
    throw new RangeError('Daily challenge map pool cannot be empty.');
  }

  const date = new Date(`${dateString}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || getUtcDateString(date) !== dateString) {
    throw new RangeError(
      'Daily challenge date must be a valid UTC date in YYYY-MM-DD format.'
    );
  }

  const weekdayIndex = (date.getUTCDay() + 6) % 7;
  const index = weekdayIndex % pool.length;
  const definition = pool[index];
  if (!definition) {
    throw new Error('Failed to resolve daily challenge definition.');
  }
  return definition;
}

export function isBetterDailyResult(
  candidate: DailyResultComparison,
  existing: DailyResultComparison
): boolean {
  if (candidate.score > existing.score) {
    return true;
  }
  if (candidate.score < existing.score) {
    return false;
  }
  if (candidate.activePlayTimeMs < existing.activePlayTimeMs) {
    return true;
  }
  if (candidate.activePlayTimeMs > existing.activePlayTimeMs) {
    return false;
  }
  return candidate.retries < existing.retries;
}
