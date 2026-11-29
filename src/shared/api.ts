export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

export type DailyPlayerResult = {
  challengeDate: string;
  score: number;
  activePlayTimeMs: number;
  retries: number;
  timeMultiplier: number;
  retryMultiplier: number;
  submittedAt: number;
};

export type DailyPlayerStats = {
  streak: number;
  lastClearedDate?: string;
  bestScore?: number;
  totalClears: number;
};

export type DailyStatusResponse = {
  type: 'daily-status';
  postId: string;
  username: string;
  challengeDate: string;
  todayResult: DailyPlayerResult | null;
  stats: DailyPlayerStats;
  isAnonymous?: boolean;
};

export type DailySubmitRequest = {
  activePlayTimeMs: number;
  retries: number;
  challengeDate?: string;
};

export type DailySubmitResponse = {
  type: 'daily-submit';
  postId: string;
  username: string;
  challengeDate: string;
  result: DailyPlayerResult;
  stats: DailyPlayerStats;
  isNewBest: boolean;
};

export type DailyLeaderboardEntry = {
  rank: number;
  name: string;
  score: number;
  streak: number;
  isCurrentPlayer?: boolean;
};

export type DailyLeaderboardResponse = {
  type: 'daily-leaderboard';
  postId: string;
  challengeDate: string;
  entries: DailyLeaderboardEntry[];
};

export type DailyErrorResponse = {
  status: 'error';
  message: string;
};

export type DailyNotLoggedInResponse = {
  status: 'not-logged-in';
  message: string;
};
