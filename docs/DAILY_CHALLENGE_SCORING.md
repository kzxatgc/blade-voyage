# Daily Challenge Scoring

This document defines daily challenge scoring and the live leaderboard ranking
policy.

## Score calculation

A completed clear makes the player eligible for a score; it does not add a
separate completion bonus. The score starts at 100,000 and is multiplied by
time and retry factors:

```text
timeMultiplier = 0.5^(activePlayTimeMs / 120000)
retryMultiplier = 0.8^retries
score = round(100000 * timeMultiplier * retryMultiplier)
```

- `activePlayTimeMs` counts alive gameplay time only. Paused time, transition
  time, and time after completion do not count.
- Milliseconds are used directly in the formula. Only the final score is
  rounded to a whole point.
- Time and retry metrics carry across automatic death restarts.
- The time factor halves every 120 active seconds. The retry factor is 0.8 per
  retry, so retries compound: one retry gives 80%; two give 64%.
- The completion panel shows each displayed player's rank, name, score, and
  current streak. Its player-relative display window is defined below.

For example, a 30,000 ms clear with one retry has factors of about 84% and 80%:

```text
round(100000 * 0.8409 * 0.8) = 67272
```

The 120-second time half-life and 0.8 retry factor are initial tuning values.
Revisit them after playtesting while keeping the formula documented.
This model uses no linear time or retry deductions.

## Leaderboard ranking

Rank entries in this order:

1. Higher rounded score ranks first.
2. If scores match, the player with the longer current streak ranks first.
3. If both score and streak match, Redis orders usernames in reverse
   lexicographical order. Ranks are sequential.

## Displayed ranks

The panel shows at most seven rows, including a gap marker when one is needed.
It preserves each entry's actual rank rather than renumbering the visible rows.
Let `r` be the current player's rank and `N` the number of leaderboard entries:

| Player rank | Rows displayed |
| --- | --- |
| No current-player rank, or ranks 1–6 | Ranks 1 through `min(7, N)` |
| 7 or higher | Ranks 1–3, a gap marker, then ranks `r - 1`, `r`, and `r + 1` when they exist |

For example, a player at rank 3 sees ranks `1` through `7`; a player at rank 7
sees `1, 2, 3, …, 6, 7, 8`. The gap marker occupies a row. Missing entries at
the end of the leaderboard are omitted, so the panel can show fewer than seven
rows.

Ranks are formatted to fit the four-character rank column. Ranks below 10,000
are shown in full; ranks of 10,000 or more are shortened by flooring to the
largest matching unit and adding a suffix (`k`, `m`, `B`, `T`, or `Q`). For
example, 10,000 displays as `10k` and 1,000,000 as `1m`. This is display
formatting only; ranks are not capped at 9,999.

The current player's text is dark brown (`#3b2618`); other leaderboard text is
black. Gap and name-truncation markers use three 8-by-8 square dots. Gap
markers are always black; a name-truncation marker is brown on the current
player's row.

## Design references

Halo campaign scoring combines time and other multipliers while deducting
points for deaths or checkpoint restarts
([Halopedia](https://www.halopedia.org/Campaign_scoring)). A
[Game Development Stack Exchange discussion](https://gamedev.stackexchange.com/questions/1012/designing-score-system-combos-chains-multipliers-and-bonuses)
also describes nonlinear multiplier progression and dropping a multiplier on
failure. These inform the use of compounding modifiers; the exact daily
challenge curve is tuned for this game.
