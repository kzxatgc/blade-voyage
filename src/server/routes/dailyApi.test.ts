/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RedisLike, RedditLike } from './dailyApi.ts';
import type {
  DailyErrorResponse,
  DailyLeaderboardResponse,
  DailyStatusResponse,
  DailySubmitResponse,
} from '../../shared/api.js';

const dailyApiUrl = new URL('./dailyApi.ts', import.meta.url).href;

function createMockRedis(): RedisLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: string) => {
      store.set(key, value);
    },
    zAdd: async (key, ...members) => {
      const entries = store.has(key)
        ? JSON.parse(store.get(key) ?? '[]') as {
            member: string;
            score: number;
          }[]
        : [];
      const sortedSet = new Map(
        entries.map(({ member, score }) => [member, score])
      );
      let added = 0;
      for (const { member, score } of members) {
        if (!sortedSet.has(member)) {
          added += 1;
        }
        sortedSet.set(member, score);
      }
      store.set(
        key,
        JSON.stringify(
          [...sortedSet].map(([member, score]) => ({ member, score }))
        )
      );
      return added;
    },
    zRange: async (key, start, stop, options) => {
      const entries = store.has(key)
        ? JSON.parse(store.get(key) ?? '[]') as {
            member: string;
            score: number;
          }[]
        : [];
      const sortedEntries = entries.sort(
        (left, right) =>
          left.score - right.score || left.member.localeCompare(right.member)
      );
      if (options.reverse) {
        sortedEntries.reverse();
      }
      return sortedEntries.slice(Number(start), Number(stop) + 1);
    },
  };
}

void describe('Daily Challenge Server API', () => {
  void it('returns 400 from GET /status when postId is missing', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'test_user',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({}),
    });

    const response = await api.request('/status');
    assert.equal(response.status, 400);
    const body = (await response.json()) as DailyErrorResponse;
    assert.equal(body.status, 'error');
    assert.match(body.message, /postId is required/);
  });

  void it('returns empty daily status for a new player', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'captain_jack',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28, 10, 0, 0)),
    });

    const response = await api.request('/status');
    assert.equal(response.status, 200);
    const body = (await response.json()) as DailyStatusResponse;
    assert.equal(body.type, 'daily-status');
    assert.equal(body.postId, 'post_123');
    assert.equal(body.username, 'captain_jack');
    assert.equal(body.challengeDate, '2026-11-28');
    assert.equal(body.todayResult, null);
    assert.equal(body.stats.streak, 0);
    assert.equal(body.stats.totalClears, 0);
  });

  void it('ranks the daily leaderboard by score, then streak', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const leaderboardKey = 'daily_leaderboard_v2:post_123:2026-11-28';
    const streakFactor = 90_000_000_000;
    await mockRedis.zAdd(
      leaderboardKey,
      {
        member: 'lower_streak',
        score: 90000 * streakFactor + 2,
      },
      {
        member: 'higher_streak',
        score: 90000 * streakFactor + 8,
      },
      {
        member: 'higher_score',
        score: 95000 * streakFactor + 1,
      },
      {
        member: 'max_value',
        score: 100000 * streakFactor + streakFactor - 1,
      },
      {
        member: 'fifth',
        score: 85000 * streakFactor + 4,
      },
      {
        member: 'outside_top_five',
        score: 80000 * streakFactor + 20,
      }
    );

    const api = createDailyApi({
      redis: mockRedis,
      reddit: { getCurrentUsername: async () => 'captain_jack' },
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28)),
    });

    const response = await api.request('/leaderboard');
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.entries, [
      {
        rank: 1,
        name: 'max_value',
        score: 100000,
        streak: streakFactor - 1,
      },
      { rank: 2, name: 'higher_score', score: 95000, streak: 1 },
      { rank: 3, name: 'higher_streak', score: 90000, streak: 8 },
      { rank: 4, name: 'lower_streak', score: 90000, streak: 2 },
      { rank: 5, name: 'fifth', score: 85000, streak: 4 },
    ]);
  });

  void it('rejects malformed or invalid submission metrics', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'sailor_bob',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
    });

    const notJson = await api.request('/submit', {
      method: 'POST',
      body: 'invalid-json',
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(notJson.status, 400);

    const negativeTime = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: -50, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(negativeTime.status, 400);

    const nonIntegerRetries = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 1000, retries: 1.5 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(nonIntegerRetries.status, 400);
  });

  void it('rejects mismatched challengeDate in submission', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'sailor_bob',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28)),
    });

    const response = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({
        activePlayTimeMs: 30000,
        retries: 0,
        challengeDate: '2026-11-20', // mismatched!
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(response.status, 400);
    const body = (await response.json()) as DailyErrorResponse;
    assert.match(body.message, /Mismatched challenge date/);
  });

  void it('records first clear, calculates score, and starts streak at 1', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'sailor_bob',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28, 12, 0, 0)),
    });

    const response = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({
        activePlayTimeMs: 30000,
        retries: 1,
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as DailySubmitResponse;

    assert.equal(body.type, 'daily-submit');
    assert.equal(body.isNewBest, true);
    assert.equal(body.challengeDate, '2026-11-28');
    assert.equal(body.result.score, 67272);
    assert.equal(body.stats.streak, 1);
    assert.equal(body.stats.lastClearedDate, '2026-11-28');
    assert.equal(body.stats.bestScore, 67272);
    assert.equal(body.stats.totalClears, 1);

    // Verify persisted in Redis under isolated keys
    const storedResult = mockRedis.store.get(
      'daily:post_123:sailor_bob:2026-11-28'
    );
    assert.ok(storedResult);
    assert.equal(JSON.parse(storedResult).score, 67272);

    const leaderboardResponse = await api.request('/leaderboard');
    const leaderboard = (await leaderboardResponse.json()) as
      DailyLeaderboardResponse;
    assert.deepEqual(leaderboard.entries, [
      { rank: 1, name: 'sailor_bob', score: 67272, streak: 1 },
    ]);

  });

  void it('updates result on improved same-day run without altering streak', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'sailor_bob',
    };

    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28)),
    });

    // First attempt: 1 retry -> 67272
    await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 30000, retries: 1 }),
      headers: { 'Content-Type': 'application/json' },
    });

    // Second attempt: 0 retries -> 84090 (better!)
    const betterRes = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 30000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(betterRes.status, 200);
    const betterBody = (await betterRes.json()) as DailySubmitResponse;
    assert.equal(betterBody.isNewBest, true);
    assert.equal(betterBody.result.score, 84090);
    assert.equal(betterBody.stats.streak, 1); // streak unchanged on same day

    // Third attempt: 2 retries -> 53817 (worse)
    const worseRes = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 30000, retries: 2 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(worseRes.status, 200);
    const worseBody = (await worseRes.json()) as DailySubmitResponse;
    assert.equal(worseBody.isNewBest, false);
    assert.equal(worseBody.result.score, 84090); // keeps better score
    assert.equal(worseBody.stats.streak, 1);

    const leaderboardResponse = await api.request('/leaderboard');
    const leaderboard = (await leaderboardResponse.json()) as
      DailyLeaderboardResponse;
    assert.deepEqual(leaderboard.entries, [
      { rank: 1, name: 'sailor_bob', score: 84090, streak: 1 },
    ]);
  });

  void it('increments streak on consecutive day clears and resets after a gap', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    const mockReddit: RedditLike = {
      getCurrentUsername: async () => 'sailor_bob',
    };

    let simulatedDate = new Date(Date.UTC(2026, 10, 28));
    const api = createDailyApi({
      redis: mockRedis,
      reddit: mockReddit,
      getContext: () => ({ postId: 'post_123' }),
      getCurrentDate: () => simulatedDate,
    });

    // Day 1
    const day1 = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 20000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(((await day1.json()) as DailySubmitResponse).stats.streak, 1);

    // Day 2 (consecutive)
    simulatedDate = new Date(Date.UTC(2026, 10, 29));
    const day2 = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 25000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    const day2Body = (await day2.json()) as DailySubmitResponse;
    assert.equal(day2Body.stats.streak, 2);
    assert.equal(day2Body.stats.totalClears, 2);

    // Day 4 (gap of 1 day: skipped Nov 30, now Dec 1)
    simulatedDate = new Date(Date.UTC(2026, 11, 1));
    const day4 = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 20000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    const day4Body = (await day4.json()) as DailySubmitResponse;
    assert.equal(day4Body.stats.streak, 1); // Streak reset to 1
    assert.equal(day4Body.stats.totalClears, 3);
  });

  void it('isolates daily results across different players and posts', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const mockRedis = createMockRedis();
    let currentPost = 'post_AAA';
    let currentUser = 'player_one';

    const api = createDailyApi({
      redis: mockRedis,
      reddit: { getCurrentUsername: async () => currentUser },
      getContext: () => ({ postId: currentPost }),
      getCurrentDate: () => new Date(Date.UTC(2026, 10, 28)),
    });

    await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 15000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });

    // Check player_two on same post
    currentUser = 'player_two';
    const playerTwoStatus = await api.request('/status');
    const playerTwoBody = (await playerTwoStatus.json()) as DailyStatusResponse;
    assert.equal(playerTwoBody.todayResult, null);
    assert.equal(playerTwoBody.stats.streak, 0);

    // Check player_one on post_BBB
    currentUser = 'player_one';
    currentPost = 'post_BBB';
    const postBbbStatus = await api.request('/status');
    const postBbbBody = (await postBbbStatus.json()) as DailyStatusResponse;
    assert.equal(postBbbBody.todayResult, null);
    assert.equal(postBbbBody.stats.streak, 0);
  });

  void it('returns 500 when Redis fails without crashing the server', async () => {
    const { createDailyApi } = await import(dailyApiUrl);
    const brokenRedis: RedisLike = {
      get: async () => {
        throw new Error('Redis connection timed out');
      },
      set: async () => {
        throw new Error('Redis connection timed out');
      },
      zAdd: async () => {
        throw new Error('Redis connection timed out');
      },
      zRange: async () => {
        throw new Error('Redis connection timed out');
      },
    };

    const api = createDailyApi({
      redis: brokenRedis,
      reddit: { getCurrentUsername: async () => 'user' },
      getContext: () => ({ postId: 'post_123' }),
    });

    const statusRes = await api.request('/status');
    assert.equal(statusRes.status, 500);

    const leaderboardRes = await api.request('/leaderboard');
    assert.equal(leaderboardRes.status, 500);

    const submitRes = await api.request('/submit', {
      method: 'POST',
      body: JSON.stringify({ activePlayTimeMs: 10000, retries: 0 }),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(submitRes.status, 500);
  });
});
