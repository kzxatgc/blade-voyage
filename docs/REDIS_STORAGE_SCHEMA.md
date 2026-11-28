# Daily Challenge Redis Storage Schema

This document specifies the data model, key naming conventions, and lifecycle rules for persisting daily challenge results and player streaks in Devvit's Redis store.

---

## 1. Overview & Isolation Strategy

All daily challenge data is stored in Devvit's server-side Redis instance (`@devvit/web/server`).

To ensure total isolation across Reddit posts, subreddits, and players:

- Keys are prefixed and scoped by **`postId`** (from Devvit context) and **`username`** (from Reddit user context).
- Challenge dates use standard **UTC ISO format** (`YYYY-MM-DD`). Local device timezones never affect keys or dates.
- The legacy template key `count` is completely separate and not used for game results.

---

## 2. Stored Records

### Record 1: Daily Challenge Run Result

Stores a player's best run for a specific calendar day.

- **Key Format**: `daily:${postId}:${username}:${challengeDate}`
- **Example**: `daily:t3_1h8xyz:sailor_bob:2026-11-28`
- **TTL / Expiration**: Persistent (or optional 30-day retention if storage limits require pruning).

#### JSON Schema:

```json
{
  "challengeDate": "2026-11-28",
  "score": 84090,
  "activePlayTimeMs": 30000,
  "retries": 0,
  "timeMultiplier": 0.8409,
  "retryMultiplier": 1.0,
  "submittedAt": 1732800000000
}
```

#### Field Definitions:

| Field              | Type     | Description                                                                   |
| :----------------- | :------- | :---------------------------------------------------------------------------- |
| `challengeDate`    | `string` | The UTC date of the challenge (`YYYY-MM-DD`).                                 |
| `score`            | `number` | The rounded score (0 – 100,000) computed by the server.                       |
| `activePlayTimeMs` | `number` | Active gameplay time in milliseconds (excluding pauses and iris transitions). |
| `retries`          | `number` | Count of deaths/restarts accumulated during this daily challenge.             |
| `timeMultiplier`   | `number` | Time factor multiplier: $0.5^{(\text{activePlayTimeMs} / 120000)}$.           |
| `retryMultiplier`  | `number` | Retry factor multiplier: $0.8^{\text{retries}}$.                              |
| `submittedAt`      | `number` | Unix epoch millisecond timestamp when the record was saved.                   |

#### Same-Day Overwrite Policy:

If a player replays the daily challenge on the same UTC date:

1. The server compares the new run against the stored run using the competition tie-break rules:
   - Higher score ranks first.
   - If scores are tied, lower `activePlayTimeMs` ranks first.
   - If score and time are tied, fewer `retries` ranks first.
2. **If the new run is better**: The record is updated and `isNewBest: true` is returned to the client.
3. **If the new run is worse or tied**: The existing record is kept intact and `isNewBest: false` is returned.

---

### Record 2: Player Daily Profile & Streak

Stores cumulative cross-day progress, consecutive day streaks, and all-time records for a player on this post.

- **Key Format**: `daily_stats:${postId}:${username}`
- **Example**: `daily_stats:t3_1h8xyz:sailor_bob`
- **TTL / Expiration**: Permanent.

#### JSON Schema:

```json
{
  "streak": 3,
  "lastClearedDate": "2026-11-28",
  "bestScore": 92500,
  "totalClears": 5
}
```

#### Field Definitions:

| Field             | Type     | Description                                                                          |
| :---------------- | :------- | :----------------------------------------------------------------------------------- |
| `streak`          | `number` | Number of consecutive UTC calendar days the player has cleared.                      |
| `lastClearedDate` | `string` | The most recent UTC date on which a clear was recorded (`YYYY-MM-DD`).               |
| `bestScore`       | `number` | The highest score the player has ever attained on any daily challenge for this post. |
| `totalClears`     | `number` | Lifetime count of daily challenge completions by this player on this post.           |

#### Streak State Machine:

When a valid completion is submitted on server date `todayUtc`:

- **First clear ever**:
  - `streak = 1`
  - `totalClears = 1`
  - `lastClearedDate = todayUtc`
- **Consecutive day clear** (`lastClearedDate === yesterdayUtc`):
  - `streak = streak + 1`
  - `totalClears = totalClears + 1`
  - `lastClearedDate = todayUtc`
- **Same-day replay** (`lastClearedDate === todayUtc`):
  - `streak` remains unchanged (already counted for today).
  - `totalClears` remains unchanged.
  - `bestScore` updates if the new score exceeds previous `bestScore`.
- **Missed day(s)** (`lastClearedDate < yesterdayUtc`):
  - Streak is broken: `streak = 1`
  - `totalClears = totalClears + 1`
  - `lastClearedDate = todayUtc`

---

### Record 3: Daily Leaderboard

Stores one entry per player for the current challenge date, scoped to a Reddit
post.

- **Key Format**: `daily_leaderboard_v2:${postId}:${challengeDate}`
- **Example**: `daily_leaderboard_v2:t3_1h8xyz:2026-11-28`
- **Redis Type**: Sorted set.
- **Member**: Reddit username.
- **Score**: Packed daily score and streak:

```text
packedScore = dailyScore * 90,000,000,000 + streak
```

Daily scores are at most 100,000, and the factor leaves room for streaks up to
89,999,999,999 while keeping the packed value below JavaScript's maximum safe
integer. The server reads only the five highest sorted-set entries, then
decodes the score and streak using division and remainder. `ZADD` replaces the
existing member when a player improves their result.

The `v2` key avoids a Redis type conflict with the earlier hash-based
leaderboard key.

---

## 3. Server Endpoints Contract

### `GET /api/daily/status`

Retrieves the player's status for today and their cumulative profile.

- **Response (200 OK)**:

```json
{
  "type": "daily-status",
  "postId": "t3_1h8xyz",
  "username": "sailor_bob",
  "challengeDate": "2026-11-28",
  "todayResult": { ... } | null,
  "stats": {
    "streak": 3,
    "lastClearedDate": "2026-11-28",
    "bestScore": 92500,
    "totalClears": 5
  }
}
```

### `POST /api/daily/submit`

Submits raw metrics from a completed daily run.

- **Request Body**:

```json
{
  "activePlayTimeMs": 30000,
  "retries": 1,
  "challengeDate": "2026-11-28" // optional, validated against server UTC date
}
```

- **Response (200 OK)**:

```json
{
  "type": "daily-submit",
  "postId": "t3_1h8xyz",
  "username": "sailor_bob",
  "challengeDate": "2026-11-28",
  "result": { ... },
  "stats": { ... },
  "isNewBest": true
}
```

- **Error Responses (400 Bad Request)**:
  - Missing `postId` in Devvit context.
  - Non-finite or negative `activePlayTimeMs`.
  - Non-integer or negative `retries`.
  - Mismatched `challengeDate` (e.g. client submitted with yesterday's or tomorrow's date).

### `GET /api/daily/leaderboard`

Returns today's post-scoped leaderboard, sorted by score and then streak.

- **Response (200 OK)**:

```json
{
  "type": "daily-leaderboard",
  "postId": "t3_1h8xyz",
  "challengeDate": "2026-11-28",
  "entries": [
    { "rank": 1, "name": "sailor_bob", "score": 84090, "streak": 3 }
  ]
}
```

---

## 4. Security & Trust Model

1. **Client is Not Source of Truth for Scores**:
   - The client only transmits raw elapsed play time (`activePlayTimeMs`) and death counter (`retries`).
   - The server calculates multipliers and final score server-side using the canonical formula.
2. **Server-Enforced Identity**:
   - Username and Post ID are retrieved exclusively from Devvit server context (`reddit.getCurrentUsername()` and `context.postId`), preventing identity spoofing.
3. **Graceful Degrade**:
   - If Redis is temporarily unreachable (e.g. 500 error), the client UI
     indicates that the leaderboard failed to load. The player can still
     navigate back to the menu.
