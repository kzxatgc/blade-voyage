# Daily Challenge Scoring

This document defines the daily challenge score calculation and the intended
tie-break order for a future leaderboard.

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
- The result panel displays the rounded score, completion time, retry count,
  and time and retry factors as percentages.

For example, a 30,000 ms clear with one retry has factors of about 84% and 80%:

```text
round(100000 * 0.8409 * 0.8) = 67272
```

The 120-second time half-life and 0.8 retry factor are initial tuning values.
Revisit them after playtesting while keeping the formula and breakdown visible.
This model uses no linear time or retry deductions.

## Tie-breaking

When a leaderboard is implemented, compare results in this order:

1. Higher rounded score ranks first.
2. If scores match, lower exact `activePlayTimeMs` ranks first. Use the
   millisecond value, not the rounded time displayed in the result panel.
3. If score and time match, fewer retries ranks first.
4. If all three values match, entries share a rank. Use competition ranking,
   so the next rank skips (for example, `1, 1, 3`). Do not use username or
   submission order to split an exact tie.

This is the intended future leaderboard policy. The current completion panel
shows a personal result and does not rank players or resolve leaderboard ties.

## Design references

Halo campaign scoring combines time and other multipliers while deducting
points for deaths or checkpoint restarts
([Halopedia](https://www.halopedia.org/Campaign_scoring)). A
[Game Development Stack Exchange discussion](https://gamedev.stackexchange.com/questions/1012/designing-score-system-combos-chains-multipliers-and-bonuses)
also describes nonlinear multiplier progression and dropping a multiplier on
failure. These inform the use of compounding modifiers; the exact daily
challenge curve is tuned for this game.
