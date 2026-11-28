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
- The completion panel shows the five highest-ranked daily results, with each
  player's rank, name, score, and current streak.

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

## Design references

Halo campaign scoring combines time and other multipliers while deducting
points for deaths or checkpoint restarts
([Halopedia](https://www.halopedia.org/Campaign_scoring)). A
[Game Development Stack Exchange discussion](https://gamedev.stackexchange.com/questions/1012/designing-score-system-combos-chains-multipliers-and-bonuses)
also describes nonlinear multiplier progression and dropping a multiplier on
failure. These inform the use of compounding modifiers; the exact daily
challenge curve is tuned for this game.
