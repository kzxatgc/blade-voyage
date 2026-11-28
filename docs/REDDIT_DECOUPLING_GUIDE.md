# Reddit Decoupling & Standalone Porting Guide

This guide provides an objective, unbiased roadmap for running Blade Voyage as a **standalone, Reddit-free game** (e.g. on itch.io, Poki, CrazyGames, Steam, or a personal website).

---

## 1. Architectural Reality: How Much Code Actually Depends on Reddit?

**99% of Blade Voyage is already 100% platform-independent.**

The core game engine is standard **Phaser 3/4 + TypeScript + HTML5 Canvas**.
All of the following have **zero** dependencies on Reddit or Devvit:

- All 20+ game scenes (`Game`, `TitleScene`, `LevelSelectScene`, `Preloader`, `Boot`, `EditorScene`).
- All entities (Player, Pink Star, Crabby, Fierce Tooth).
- All physics, tilemap loaders, collision math, particle systems, swords, cannons, and potions.
- All audio systems, touch controls, and action prompt HUDs.
- The fixed 60Hz physics accumulator and all level map JSON files.

---

## 2. The Exact Reddit/Devvit Touchpoints

Only **two client files** and the `src/server` directory contain Reddit-specific code:

| File / Directory                             | What it Does for Reddit                                                   | How to Make it Reddit-Free                                                                           |
| :------------------------------------------- | :------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| **`src/shared/backendConfig.ts`**            | Master toggle `ENABLE_REDIS_PERSISTENCE`                                  | Set `ENABLE_REDIS_PERSISTENCE: false` to turn off all Redis network traffic instantly.               |
| **`src/client/systems/DailyResultPanel.ts`** | Submits daily run scores to `/api/daily/submit`                           | When persistence is toggled off, it cleanly hides the save status line and makes zero network calls. |
| **`src/client/splash.ts`**                   | Calls `requestExpandedMode(event, 'game')` to expand the Reddit feed post | Replace with `window.location.href = 'game.html'` or mount `Game` directly into `index.html`.        |
| **`src/server/`**                            | Devvit serverless backend (Hono + Redis)                                  | Entirely omitted in static/standalone builds (itch.io only hosts static HTML/JS/assets).             |

---

## 2.1. NPM Scripts & Build Configs Connected to Reddit

In `package.json` and build configuration files, the following are tied to Reddit:

| Command / File       | Current Purpose (Reddit)                                             | Standalone / Itch.io Alternative                                              |
| :------------------- | :------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| **`npm run dev`**    | Runs `devvit playtest` (Reddit UI Simulator)                         | Run `npm run local` (starts local Vite server on `localhost:5173`).           |
| **`npm run deploy`** | Runs `devvit upload` to Reddit servers                               | Not needed. You zip the `dist/` directory and upload to itch.io directly.     |
| **`npm run launch`** | Runs `devvit publish` to Reddit app directory                        | Not needed for itch.io.                                                       |
| **`npm run login`**  | Logs into Reddit developer portal via Devvit CLI                     | Not needed for itch.io.                                                       |
| **`vite.config.ts`** | Uses `devvit({ client: ... })` plugin                                | For itch.io, use vanilla Vite (`defineConfig({})`) without the Devvit plugin. |
| **`devvit.json`**    | Devvit app manifest mapping Reddit inline splash & backend endpoints | Can be safely ignored or deleted in a standalone build.                       |

These scripts do not affect the game's code itself — they are only packaging and deployment tools for Reddit.

---

## 2.2. What About the `src/server/routes` Directory?

You do **not** need to delete or rewrite `src/server/routes`:

- **`menu.ts`, `triggers.ts`, `forms.ts`, `api.ts`**: Reddit-specific backend endpoints.
- **`dailyApi.ts`**: Handles Redis persistence on Reddit.
- **`editorApi.ts`**: Developer-only tool to save tilemap JSON files during level design (`npm run editor`).

**Why you don't need to delete them**:
Itch.io and static game portals only host client assets (HTML/JS/Canvas/Audio). When running a standalone build (`vite build --config vite.local.config.ts`), Vite's root is configured to `src/client`. It **completely ignores `src/server`**, so none of the server code is ever bundled into your itch.io distribution.

---

## 3. Instant Toggle: Running in Offline/Reddit-Free Mode Today

In `src/shared/backendConfig.ts`:

```typescript
export const BACKEND_CONFIG = {
  // Set to false to run completely offline with zero Reddit/Redis dependencies
  ENABLE_REDIS_PERSISTENCE: false,
} as const;
```

When set to `false`:

1. `DailyResultPanel` bypasses `fetch('/api/daily/submit')`.
2. The save status text is completely hidden.
3. The completion screen cleanly displays only **Score**, **Time**, and **Retries**.
4. The game can be played on any web server without a backend running.

---

## 4. Step-by-Step: Porting to Itch.io in the Future

When ready to export a standalone build for itch.io:

### Step 1: Create a Standalone `index.html`

Instead of having `splash.html` expand into `game.html` via Reddit's iframe API, create an `index.html` that launches the game directly:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, user-scalable=no"
    />
    <title>Blade Voyage</title>
    <link rel="stylesheet" href="game.css" />
  </head>
  <body>
    <div id="game-container"></div>
    <script type="module" src="game.ts"></script>
  </body>
</html>
```

### Step 2: (Optional) LocalStorage for Standalone Streaks

If you want itch.io players to keep their streaks and personal bests on their own devices without any server:

```typescript
// Save to browser localStorage with 0 server needed
function saveDailyLocal(
  result: DailyPlayerResult,
  stats: DailyPlayerStats
): void {
  window.localStorage.setItem(
    'blade_voyage_daily_result',
    JSON.stringify(result)
  );
  window.localStorage.setItem(
    'blade_voyage_daily_stats',
    JSON.stringify(stats)
  );
}

function loadDailyLocal(): {
  result: DailyPlayerResult | null;
  stats: DailyPlayerStats | null;
} {
  const rawResult = window.localStorage.getItem('blade_voyage_daily_result');
  const rawStats = window.localStorage.getItem('blade_voyage_daily_stats');
  return {
    result: rawResult ? JSON.parse(rawResult) : null,
    stats: rawStats ? JSON.parse(rawStats) : null,
  };
}
```

This uses the exact same data schema specified in `docs/REDIS_STORAGE_SCHEMA.md`.

### Step 3: Standalone `package.json` Scripts Block

In a future Reddit-free / itch.io project, your `package.json` scripts become standard Vite commands with all `devvit` CLI commands removed:

```json
{
  "scripts": {
    "generate:levels": "node tools/generate-level-map-manifest.mjs",
    "dev": "npm run generate:levels && vite --config vite.local.config.ts",
    "build": "npm run generate:levels && vite build --config vite.local.config.ts --outDir ../../dist/itch",
    "preview": "vite preview --config vite.local.config.ts",
    "test:types": "npm run generate:levels && tsc --build",
    "test:unit": "npm run generate:levels && node --experimental-strip-types --no-warnings=ExperimentalWarning --test \"src/**/*.test.ts\""
  }
}
```

Notice that `vite.local.config.ts` **already exists in the codebase today** and contains zero Devvit plugins. Running `npm run local` already proves the entire game runs completely standalone with pure Vite!

### Step 4: Bundle Static Assets for Itch.io

To generate the distribution zip for itch.io:

```bash
# 1. Build the standalone HTML5 distribution
npm run generate:levels && npx vite build --config vite.local.config.ts --outDir ../../dist/itch

# 2. Zip the dist/itch folder and upload directly to itch.io!
```

---

## 5. Summary & Trade-Offs

- **Using the Toggle (Current)**: Keeps you compliant with Reddit hackathon requirements while ensuring the codebase can be decoupled in seconds.
- **Pure Standalone (Future)**: Zero recurring server costs, zero platform lock-in, and instant loading on any HTML5 game portal.
