# Blade Voyage

A 2D pirate action-platformer built for Reddit using [Devvit Web](https://developers.reddit.com/) and [Phaser 4](https://phaser.io/).

## Features

- **Campaign & Daily Challenge**: Play through numbered levels or compete in the Daily Challenge, which rotates across 7 maps (`d01`–`d07`) by UTC weekday.
- **Scoring, Streaks & Leaderboard**: Timed runs with retry penalties, daily clear streaks, and a Redis-backed leaderboard highlighting the current player.
- **Anonymous Player Support**: Unlogged-in Reddit visitors can play the full Daily Challenge and view the leaderboard without writing placeholder entries to Redis.
- **Responsive Desktop & Mobile Controls**: Keyboard controls with on-screen action/zoom hints, plus auto-detected virtual touch controls (`D-pad`, `Jump`, `Attack`, `Zoom In/Out`) and scalable HUD/loading layouts.
- **Built-in Level Editor**: Standalone Vite editor shell (`npm run editor`) for creating and saving map JSON files.

## Tech Stack

- [Devvit Web](https://developers.reddit.com/): Reddit developer platform & Redis persistence
- [Phaser 4](https://phaser.io/): 2D game engine
- [Vite](https://vite.dev/): Client and editor bundler
- [Hono](https://hono.dev/): Serverless backend API router
- [TypeScript](https://www.typescriptlang.org/): End-to-end type safety

## Getting Started

> Requires **Node.js >= 24.0.0**.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run locally without Reddit/Devvit:
   ```bash
   npm run local
   ```
3. Or test live on Reddit with Devvit playtest:
   ```bash
   npm run login
   npm run dev
   ```

## Commands

- `npm run dev`: Generates level manifests and starts Devvit playtest live on Reddit.
- `npm run local`: Runs the game client locally at `http://127.0.0.1:5173` without Reddit or the Devvit backend.
- `npm run editor`: Runs the standalone level editor locally at `http://127.0.0.1:5174`.
- `npm run build`: Generates level manifests and builds the client and server bundles.
- `npm run test:types`: Generates level manifests and runs `tsc --build`.
- `npm run lint`: Runs ESLint across `src/**/*.{ts,tsx}`.
- `npm run test:unit`: Generates level manifests and runs the Node unit test suite (`src/**/*.test.ts`).
- `npm run prettier`: Formats the repository with Prettier.
- `npm run login`: Logs your CLI into Reddit.
- `npm run deploy`: Runs type-check and lint, then uploads a new version with `devvit upload`.
- `npm run launch`: Deploys and publishes your app for review (`devvit publish`).

## Documentation

- [Asset Attributions & Licenses](ATTRIBUTION.md): Third-party art, fonts, sounds, generated assets, and project-authored map data.
- [Daily Challenge Scoring](docs/DAILY_CHALLENGE_SCORING.md): Score calculation, active-time and retry multipliers, and leaderboard tie-breaking.
- [Anonymous Player Behaviour](docs/ANONYMOUS_PLAYER_BEHAVIOUR.md): How unlogged-in players are handled on the server, Redis, and `DailyResultPanel`.
- [Redis Storage Schema](docs/REDIS_STORAGE_SCHEMA.md): Keys, sorted sets, and data structures used for daily results, streaks, and leaderboards.
- [Reddit Daily Game Plan](docs/REDDIT_DAILY_GAME_PLAN.md): Architecture and feature design for the Reddit Daily Challenge integration.
- [Reddit Decoupling Guide](docs/REDDIT_DECOUPLING_GUIDE.md): How local standalone mode stays decoupled from Devvit/Reddit APIs.
- [Virtual Touch Controls](docs/TOUCH_CONTROLS.md): Viewport-based visibility, touch behavior, and debug testing.
- [Enemy Detection AI System](docs/ENEMY_DETECTION.md): Specifications for enemy vision range, line-of-sight raycasting, and proximity detection.
- [Hit Spark Effects](docs/HIT_SPARKS.md): Spark counts and motion for enemy and player hits.

## Credits

Thanks to:

- The Phaser team for [providing the Devvit Vite TypeScript template](https://github.com/phaserjs/template-vite-ts).
- Pixel Frog for the [Treasure Hunters](https://pixelfrog-assets.itch.io/treasure-hunters) asset pack.
- CodeMan38 for the Press Start 2P font.
- Kenney and the contributors credited in [ATTRIBUTION.md](ATTRIBUTION.md) for sound assets.

See [ATTRIBUTION.md](ATTRIBUTION.md) for complete third-party asset and license details.
