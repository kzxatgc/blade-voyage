# Anonymous (Not Logged-In) Player Behavior

This document describes what happens when a player who is **not logged in to Reddit** plays the daily challenge.

---

## Overview

Blade Voyage uses Reddit authentication. When a player is not logged in, `reddit.getCurrentUsername()` returns `null`. The app handles this case gracefully at both the server and client layers — the game is still fully playable, but score saving is blocked.

---

## What Still Works

| Feature | Anonymous player |
|---|---|
| Play the daily challenge | ✅ Full gameplay |
| View the leaderboard | ✅ Visible (not highlighted) |
| Zoom / action hints | ✅ Unaffected |
| Loading screen | ✅ Unaffected |

---

## What Is Blocked

| Feature | Anonymous player |
|---|---|
| Submit score | ❌ Blocked (server returns `401`) |
| Appear on leaderboard | ❌ Not added |
| Streak / stats tracking | ❌ Not saved |
| Highlighting own rank | ❌ No highlight |

---

## Server Behavior

### `GET /api/daily/status`

Returns a normal `200 daily-status` response, but:
- `username` is `"anonymous"` (placeholder, not stored)
- `isAnonymous: true` is set in the response body
- `todayResult` is always `null` (no Redis lookup is performed)
- `stats` is always the empty default (`streak: 0`, `totalClears: 0`)
- **No Redis keys are read or written**

```ts
// Response shape
{
  type: 'daily-status',
  postId: '...',
  username: 'anonymous',
  challengeDate: '2026-11-30',
  todayResult: null,
  stats: { streak: 0, totalClears: 0 },
  isAnonymous: true
}
```

### `POST /api/daily/submit`

Returns `401 not-logged-in` immediately — **no data is written to Redis**.

```ts
// Response shape (HTTP 401)
{
  status: 'not-logged-in',
  message: 'Log in to save your score'
}
```

---

## Client Behavior (`DailyResultPanel`)

After the game is finished and the result panel opens:

1. The panel attempts to submit the run via `POST /api/daily/submit`.
2. The server returns `401`.
3. The panel still loads and displays the leaderboard rows so the anonymous player can see other players' scores.
4. At the **bottom status slot** of the panel (below the leaderboard rows and above the Home button — unlike `LEADERBOARD FAILED`, which replaces the leaderboard in the center), the panel displays:

   > **LOG IN TO SAVE SCORE**
   >
   > *(with "LOG IN" tinted in alert-red)*

5. No player row is highlighted in the leaderboard (since there is no username to match).

---

## Data Integrity

Because the server checks for a null username **before** any Redis operations, anonymous play produces **zero side effects** on the data store:

- No `daily:<postId>:anonymous:<date>` keys are created
- No `daily_stats:<postId>:anonymous` keys are created
- No `daily_leaderboard_v2:*` entries are written

This prevents all anonymous sessions from sharing a single `"anonymous"` slot on the leaderboard (a previous bug).

---

## Shared Types

```ts
// src/shared/api.ts

export type DailyNotLoggedInResponse = {
  status: 'not-logged-in';
  message: string;
};

export type DailyStatusResponse = {
  type: 'daily-status';
  // ...
  isAnonymous?: boolean;   // true when getCurrentUsername() returned null
};
```

---

## Flow Diagram

```
Player finishes daily challenge
        │
        ▼
DailyResultPanel.submit()
        │
        ▼
POST /api/daily/submit
        │
   ┌────┴────┐
   │ logged  │  username present
   │   in?   │──────────────────► Save score → load leaderboard
   └────┬────┘
        │ username null (anonymous)
        ▼
   Return 401 not-logged-in
        │
        ▼
Show "LOG IN TO SAVE SCORE"
        │
        ▼
Still load & show leaderboard
(anonymous player not highlighted)
```
