import { Hono } from 'hono';
import {
  context as devvitContext,
  redis as devvitRedis,
  reddit as devvitReddit,
} from '@devvit/web/server';
import {
  calculateDailyChallengeScore,
  getPreviousUtcDateString,
  getUtcDateString,
  isBetterDailyResult,
} from '../../shared/dailyRun.ts';
import type {
  DailyErrorResponse,
  DailyLeaderboardEntry,
  DailyLeaderboardResponse,
  DailyNotLoggedInResponse,
  DailyPlayerResult,
  DailyPlayerStats,
  DailyStatusResponse,
  DailySubmitResponse,
} from '../../shared/api.ts';

const MAX_DAILY_CHALLENGE_SCORE = 100_000;
const LEADERBOARD_STREAK_FACTOR = 90_000_000_000;
const LEADERBOARD_STREAK_LIMIT = LEADERBOARD_STREAK_FACTOR - 1;
const LEADERBOARD_KEY_PREFIX = 'daily_leaderboard_v2';
const LEADERBOARD_TOP_THREE_LIMIT = 3;
const LEADERBOARD_TOP_SEVEN_LIMIT = 7;
const LEADERBOARD_GAP_START_RANK = 7;

export type RedisLike = {
  get: (key: string) => Promise<string | null | undefined>;
  set: (key: string, value: string) => Promise<unknown>;
  zAdd: (
    key: string,
    ...members: { member: string; score: number }[]
  ) => Promise<unknown>;
  zCard: (key: string) => Promise<number>;
  zRank: (key: string, member: string) => Promise<number | undefined>;
  zRange: (
    key: string,
    start: number,
    stop: number,
    options: { by: 'rank'; reverse?: boolean }
  ) => Promise<{ member: string; score: number }[]>;
};

export type RedditLike = {
  getCurrentUsername: () => Promise<string | null | undefined>;
};

export type ContextLike = {
  postId?: string;
  subredditName?: string;
};

export type DailyApiDependencies = {
  redis: RedisLike;
  reddit: RedditLike;
  getContext: () => ContextLike;
  getCurrentDate?: () => Date;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDailyPlayerResult(
  raw: string | null | undefined
): DailyPlayerResult | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      isRecord(parsed) &&
      typeof parsed.challengeDate === 'string' &&
      typeof parsed.score === 'number' &&
      typeof parsed.activePlayTimeMs === 'number' &&
      typeof parsed.retries === 'number' &&
      typeof parsed.timeMultiplier === 'number' &&
      typeof parsed.retryMultiplier === 'number' &&
      typeof parsed.submittedAt === 'number'
    ) {
      return {
        challengeDate: parsed.challengeDate,
        score: parsed.score,
        activePlayTimeMs: parsed.activePlayTimeMs,
        retries: parsed.retries,
        timeMultiplier: parsed.timeMultiplier,
        retryMultiplier: parsed.retryMultiplier,
        submittedAt: parsed.submittedAt,
      };
    }
  } catch {
    // Ignore invalid JSON in Redis
  }
  return null;
}

function parseDailyPlayerStats(
  raw: string | null | undefined
): DailyPlayerStats {
  const defaultStats: DailyPlayerStats = {
    streak: 0,
    totalClears: 0,
  };

  if (!raw) {
    return defaultStats;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      isRecord(parsed) &&
      typeof parsed.streak === 'number' &&
      typeof parsed.totalClears === 'number'
    ) {
      const stats: DailyPlayerStats = {
        streak: parsed.streak,
        totalClears: parsed.totalClears,
      };
      if (typeof parsed.lastClearedDate === 'string') {
        stats.lastClearedDate = parsed.lastClearedDate;
      }
      if (typeof parsed.bestScore === 'number') {
        stats.bestScore = parsed.bestScore;
      }
      return stats;
    }
  } catch {
    // Ignore invalid JSON in Redis
  }

  return defaultStats;
}

function encodeLeaderboardScore(score: number, streak: number): number {
  if (
    !Number.isSafeInteger(score) ||
    score < 0 ||
    score > MAX_DAILY_CHALLENGE_SCORE ||
    !Number.isSafeInteger(streak) ||
    streak < 0 ||
    streak > LEADERBOARD_STREAK_LIMIT
  ) {
    throw new RangeError('Daily leaderboard score or streak is out of range.');
  }

  return score * LEADERBOARD_STREAK_FACTOR + streak;
}

function parseDailyLeaderboardEntry(
  name: string,
  compositeScore: number,
  rank: number,
  isCurrentPlayer = false
): DailyLeaderboardEntry | null {
  if (!Number.isSafeInteger(compositeScore) || compositeScore < 0) {
    return null;
  }

  const score = Math.floor(compositeScore / LEADERBOARD_STREAK_FACTOR);
  const streak = compositeScore % LEADERBOARD_STREAK_FACTOR;
  if (
    score > MAX_DAILY_CHALLENGE_SCORE ||
    streak > LEADERBOARD_STREAK_LIMIT
  ) {
    return null;
  }

  return {
    rank,
    name,
    score,
    streak,
    ...(isCurrentPlayer ? { isCurrentPlayer: true } : {}),
  };
}

export function createDailyApi(customDeps?: DailyApiDependencies): Hono {
  const deps: DailyApiDependencies = customDeps ?? {
    redis: devvitRedis,
    reddit: devvitReddit,
    getContext: () => devvitContext,
    getCurrentDate: () => new Date(),
  };

  const router = new Hono();

  router.get('/leaderboard', async (c) => {
    const { postId } = deps.getContext();
    if (!postId) {
      return c.json<DailyErrorResponse>(
        {
          status: 'error',
          message: 'postId is required but missing from context',
        },
        400
      );
    }

    try {
      const now = deps.getCurrentDate ? deps.getCurrentDate() : new Date();
      const challengeDate = getUtcDateString(now);
      const leaderboardKey =
        `${LEADERBOARD_KEY_PREFIX}:${postId}:${challengeDate}`;
      const username = await deps.reddit.getCurrentUsername();
      const [topSevenMembers, leaderboardSize, ascendingPlayerRank] =
        await Promise.all([
          deps.redis.zRange(
            leaderboardKey,
            0,
            LEADERBOARD_TOP_SEVEN_LIMIT - 1,
            { by: 'rank', reverse: true }
          ),
          deps.redis.zCard(leaderboardKey),
          username
            ? deps.redis.zRank(leaderboardKey, username)
            : Promise.resolve(undefined),
        ]);
      const playerRank =
        ascendingPlayerRank === undefined
          ? undefined
          : leaderboardSize - ascendingPlayerRank;
      const hasGap =
        playerRank !== undefined &&
        playerRank >= LEADERBOARD_GAP_START_RANK;
      const rankedMembers = hasGap
        ? topSevenMembers.slice(0, LEADERBOARD_TOP_THREE_LIMIT)
        : topSevenMembers;
      let contextStart: number | undefined;
      let contextStop: number | undefined;
      if (hasGap && playerRank !== undefined) {
        contextStart = playerRank - 2;
        contextStop = playerRank;
      }
      const contextualMembers =
        contextStart !== undefined && contextStop !== undefined
          ? await deps.redis.zRange(
              leaderboardKey,
              contextStart,
              contextStop,
              { by: 'rank', reverse: true }
            )
          : [];
      const entries: DailyLeaderboardEntry[] = rankedMembers.flatMap(
        ({ member, score }, index) => {
          const entry = parseDailyLeaderboardEntry(
            member,
            score,
            index + 1,
            member === username
          );
          return entry ? [entry] : [];
        }
      );
      entries.push(
        ...contextualMembers.flatMap(({ member, score }, index) => {
          const rank = (contextStart ?? 0) + index + 1;
          const entry = parseDailyLeaderboardEntry(
            member,
            score,
            rank,
            member === username
          );
          return entry ? [entry] : [];
        })
      );

      return c.json<DailyLeaderboardResponse>({
        type: 'daily-leaderboard',
        postId,
        challengeDate,
        entries,
      });
    } catch (error) {
      console.error(`Daily API Leaderboard Error for post ${postId}:`, error);
      let errorMessage = 'Failed to load daily leaderboard';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      return c.json<DailyErrorResponse>(
        { status: 'error', message: errorMessage },
        500
      );
    }
  });

  router.get('/status', async (c) => {
    const { postId } = deps.getContext();
    if (!postId) {
      return c.json<DailyErrorResponse>(
        {
          status: 'error',
          message: 'postId is required but missing from context',
        },
        400
      );
    }

    try {
      const rawUsername = await deps.reddit.getCurrentUsername();
      const isAnonymous = !rawUsername;
      const username = rawUsername ?? 'anonymous';
      const now = deps.getCurrentDate ? deps.getCurrentDate() : new Date();
      const challengeDate = getUtcDateString(now);

      const dailyResultKey = `daily:${postId}:${username}:${challengeDate}`;
      const statsKey = `daily_stats:${postId}:${username}`;

      const [rawResult, rawStats] = isAnonymous
        ? [null, null]
        : await Promise.all([
            deps.redis.get(dailyResultKey),
            deps.redis.get(statsKey),
          ]);

      const todayResult = parseDailyPlayerResult(rawResult);
      const stats = parseDailyPlayerStats(rawStats);

      return c.json<DailyStatusResponse>({
        type: 'daily-status',
        postId,
        username,
        challengeDate,
        todayResult,
        stats,
        isAnonymous,
      });
    } catch (error) {
      console.error(`Daily API Status Error for post ${postId}:`, error);
      let errorMessage = 'Failed to load daily status';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      return c.json<DailyErrorResponse>(
        { status: 'error', message: errorMessage },
        500
      );
    }
  });

  router.post('/submit', async (c) => {
    const { postId } = deps.getContext();
    if (!postId) {
      return c.json<DailyErrorResponse>(
        {
          status: 'error',
          message: 'postId is required but missing from context',
        },
        400
      );
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json<DailyErrorResponse>(
        { status: 'error', message: 'Request body must be valid JSON' },
        400
      );
    }

    if (
      !isRecord(body) ||
      typeof body.activePlayTimeMs !== 'number' ||
      !Number.isFinite(body.activePlayTimeMs) ||
      body.activePlayTimeMs < 0 ||
      typeof body.retries !== 'number' ||
      !Number.isSafeInteger(body.retries) ||
      body.retries < 0
    ) {
      return c.json<DailyErrorResponse>(
        { status: 'error', message: 'Invalid run metrics provided' },
        400
      );
    }

    const now = deps.getCurrentDate ? deps.getCurrentDate() : new Date();
    const serverUtcDate = getUtcDateString(now);

    if ('challengeDate' in body && body.challengeDate !== undefined) {
      if (
        typeof body.challengeDate !== 'string' ||
        body.challengeDate !== serverUtcDate
      ) {
        return c.json<DailyErrorResponse>(
          {
            status: 'error',
            message: `Mismatched challenge date. Expected: ${serverUtcDate}, got: ${String(body.challengeDate)}`,
          },
          400
        );
      }
    }

    try {
      const username = await deps.reddit.getCurrentUsername();
      if (!username) {
        return c.json<DailyNotLoggedInResponse>(
          { status: 'not-logged-in', message: 'Log in to save your score' },
          401
        );
      }
      const scoreBreakdown = calculateDailyChallengeScore({
        activePlayTimeMs: body.activePlayTimeMs,
        retries: body.retries,
      });

      const candidateResult: DailyPlayerResult = {
        challengeDate: serverUtcDate,
        score: scoreBreakdown.total,
        activePlayTimeMs: body.activePlayTimeMs,
        retries: body.retries,
        timeMultiplier: scoreBreakdown.timeMultiplier,
        retryMultiplier: scoreBreakdown.retryMultiplier,
        submittedAt: now.getTime(),
      };

      const dailyResultKey = `daily:${postId}:${username}:${serverUtcDate}`;
      const statsKey = `daily_stats:${postId}:${username}`;
      const leaderboardKey =
        `${LEADERBOARD_KEY_PREFIX}:${postId}:${serverUtcDate}`;

      const [rawExistingResult, rawExistingStats] = await Promise.all([
        deps.redis.get(dailyResultKey),
        deps.redis.get(statsKey),
      ]);

      const existingResult = parseDailyPlayerResult(rawExistingResult);
      const existingStats = parseDailyPlayerStats(rawExistingStats);

      let effectiveResult = candidateResult;
      let isNewBest = false;

      if (!existingResult) {
        isNewBest = true;
      } else if (isBetterDailyResult(candidateResult, existingResult)) {
        isNewBest = true;
      } else {
        effectiveResult = existingResult;
      }

      const yesterdayUtcDate = getPreviousUtcDateString(serverUtcDate);
      let updatedStreak = existingStats.streak;

      if (existingStats.lastClearedDate === serverUtcDate) {
        // Already cleared today: preserve existing streak
        updatedStreak = existingStats.streak > 0 ? existingStats.streak : 1;
      } else if (existingStats.lastClearedDate === yesterdayUtcDate) {
        // Cleared yesterday: advance streak
        updatedStreak = existingStats.streak + 1;
      } else {
        // First clear or broken streak: reset to 1
        updatedStreak = 1;
      }

      const updatedStats: DailyPlayerStats = {
        streak: updatedStreak,
        lastClearedDate: serverUtcDate,
        bestScore: Math.max(
          existingStats.bestScore ?? 0,
          candidateResult.score
        ),
        totalClears:
          existingStats.lastClearedDate === serverUtcDate
            ? existingStats.totalClears
            : existingStats.totalClears + 1,
      };

      await Promise.all([
        deps.redis.set(dailyResultKey, JSON.stringify(effectiveResult)),
        deps.redis.set(statsKey, JSON.stringify(updatedStats)),
        deps.redis.zAdd(leaderboardKey, {
          member: username,
          score: encodeLeaderboardScore(
            effectiveResult.score,
            updatedStats.streak
          ),
        }),
      ]);

      return c.json<DailySubmitResponse>({
        type: 'daily-submit',
        postId,
        username,
        challengeDate: serverUtcDate,
        result: effectiveResult,
        stats: updatedStats,
        isNewBest,
      });
    } catch (error) {
      console.error(`Daily API Submit Error for post ${postId}:`, error);
      let errorMessage = 'Failed to submit daily result';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      return c.json<DailyErrorResponse>(
        { status: 'error', message: errorMessage },
        500
      );
    }
  });

  return router;
}

export const dailyApi = createDailyApi();
