/**
 * Master configuration for Reddit and Redis backend integration.
 *
 * Set `ENABLE_REDIS_PERSISTENCE` to `false` to completely disable
 * all Redis database calls and run the game in standalone/offline mode.
 */
export const BACKEND_CONFIG = {
  /**
   * Master switch for Reddit Redis persistence.
   * - `true`: Submits daily scores and tracks streaks via Devvit Redis (/api/daily/*).
   * - `false`: Completely bypasses Redis calls. The completion screen cleanly
   *           displays Score, Time, and Retries with zero network requests.
   */
  ENABLE_REDIS_PERSISTENCE: true,
} as const;
