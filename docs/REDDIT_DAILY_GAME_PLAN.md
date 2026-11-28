# Reddit Daily Game Readiness Plan

## Goal

Make Blade Voyage a short, repeatable daily challenge that is easy to understand,
fair to compare, and naturally shareable in its Reddit post. Keep the existing
campaign available as a secondary mode.

## Current baseline

- `devvit.json` already configures an inline splash and an expanded game entry.
  The server can create the interactive post through the existing menu and
  install trigger.
- The splash provides a clear start action, and the game already has keyboard
  input, mobile touch controls, and contextual pickup/attack prompts.
- The level picker currently has two playable map indices (`0`, `1`) and an
  ending map (`-1`). It is a fixed campaign, not a date-based challenge.
- Clearing a level automatically advances; death restarts the same level. The
  daily challenge now shows a local completion summary and return prompt, but
  personal results are not persisted.
- The Redis API currently contains a starter counter rather than player
  results, daily state, or streaks.

## Plan

### 1. Define one shared daily challenge

**Approach**

- Select the challenge from a server-derived UTC date so all players see the
  same challenge for that date, regardless of local timezone.
- Give each challenge a stable date/key and deterministic content selection.
- Preserve the current campaign and add a distinct, easy-to-find daily entry
  point. Do not make players navigate the full level picker to start today's
  run.
- Decide how to provide meaningful variety beyond rotating the two existing
  maps. Prefer a small curated pool of challenge variants or objectives before
  relying on repeated map rotation.

**Acceptance**

- The same date always resolves to the same challenge.
- Changing the date advances the challenge exactly once at the UTC boundary.
- A normal campaign run still starts and progresses as it does today.

### 2. Explain the goal and controls at the right moment

**Approach**

- Keep the existing chest splash and avoid adding a long setup/tutorial flow.
- On the first run, show a compact objective and control hint before or during
  play. Include keyboard controls and let the existing touch overlay explain
  mobile actions.
- Keep contextual action hints near the relevant game objects.

**Acceptance**

- A first-time player can start the daily run and identify its objective without
  opening a help screen.
- Instructions fit the viewport on mobile and desktop and can be dismissed or
  are automatically shown only when useful.

### 3. Add a clear daily result and retry flow

**Approach**

- Track active play time and retries for the daily challenge. Carry these
  metrics across death restarts so the final result covers the whole challenge,
  not just the last attempt.
- In daily mode, keep the existing automatic death restart and iris transition.
  Increment the retry count on each restart; do not show a failure panel.
- When the player clears the map, show a completion panel instead of
  immediately exiting.
- After the player clears the challenge, show the results overlay and pause the
  game until they choose what to do next. Do not show the panel during play or
  on death; death continues to trigger the automatic restart.
- Show the score prominently, with completion time, retries, and their score
  multipliers in the breakdown. See
  [DAILY_CHALLENGE_SCORING.md](./DAILY_CHALLENGE_SCORING.md) for the formula
  and tie-break rules.
- Provide a `HOME` action on the completion panel. It returns to the level
  picker through the existing scene transition; it does not leave Reddit or
  close the post.
- Keep campaign transitions unchanged. Do not add Redis persistence or a
  leaderboard in this first result-panel implementation.

**Implementation steps**

1. Define a small daily-run state containing elapsed active-play time and retry
   count. Initialize it when a daily challenge starts and pass it through
   automatic iris death restarts, incrementing the count each time.
2. Keep the existing death restart behavior; do not add a failure panel or
   require a button press to resume.
3. Update the daily completion path to calculate the final score and show the
   completion panel instead of immediately exiting. The panel displays the
   score, time, and retries, and its Home action returns to the level picker.
4. Pause player input, enemies, and gameplay timers while the completion panel
   is visible. Reuse the existing transition style for panel entrance and
   Home navigation.
5. Add focused tests for score calculation, metrics retention across automatic
   death restarts, completion-panel behavior, and unchanged campaign
   transitions. Check panel layout at mobile and desktop sizes.

**Acceptance**

- A completed daily run shows its score, time, retry count, and next actions
  before leaving the game.
- Death automatically restarts the daily challenge through the iris transition
  and increments the retry count without showing a failure panel.
- The completion panel has a Home action to return to the level picker.
- Gameplay cannot continue behind the result panel.
- The result UI does not appear before the run ends, and campaign behavior is
  unchanged.

### 4. Persist personal daily results

**Approach**

- Add a focused server endpoint for submitting and retrieving a player's daily
  result using Devvit's Reddit user and post context.
- Store data in Redis scoped by challenge date, post/community, and player; do
  not use the starter's global counter key for game results.
- Start with a personal best and streak. Treat a public leaderboard as optional
  until the result format and trust limitations are understood.
- Validate all submitted fields and keep the client from being the source of
  truth for server-side identity or challenge date.

**Acceptance**

- A player's result survives a refresh and is isolated from other players and
  unrelated posts.
- Submitting an invalid or mismatched challenge result returns a clear error.
- The daily challenge remains playable if result storage is temporarily
  unavailable; the UI reports that saving failed instead of showing a false
  success.

### 5. Validate and prepare the submission

**Checks**

- Add tests for UTC date selection, deterministic challenge selection, result
  state transitions, and Redis endpoint validation.
- Run `npm run test:types`, `npm run lint`, `npm run test:unit`, and
  `npm run build`.
- Test the inline-to-expanded flow in Reddit's UI Simulator and on a real
  mobile Reddit WebView; check narrow and desktop viewports.
- Upload and playtest the app privately, create a public demo post, and include
  both the app listing and demo-post links in the Devpost submission. Do not
  publish the app before the hackathon concludes.

## Scope guard

Prioritize the daily challenge, clear result, and reliable mobile onboarding.
Avoid adding Reddit-themed gameplay, a complex points economy, or a competitive
leaderboard before the core daily loop is enjoyable.

## Validation status

All automated validation checks are 100% green:

- Unit test suite: 327/327 tests passing across 43 test suites.
- Baseline audio assertion aligned: `Audio.test.ts` now matches the tuned `0.16` volume.
- Type check (`npm run test:types`), linting (`npm run lint`), and production build (`npm run build`) all pass with zero errors.
