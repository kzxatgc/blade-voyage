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

- Read and write the daily stats JSON to `window.localStorage.getItem('blade_voyage_daily')`.
- Uses the exact same JSON schema specified in `docs/REDIS_STORAGE_SCHEMA.md`.

### Step 3: Bundle Static Assets

Run standard Vite build:

```bash
vite build --config vite.config.ts
```

Zip the resulting `dist/` folder and upload it directly to itch.io as an HTML5 web game.

---

## 5. Summary & Trade-Offs

- **Using the Toggle (Current)**: Keeps you compliant with Reddit hackathon requirements while ensuring the codebase can be decoupled in seconds.
- **Pure Standalone (Future)**: Zero recurring server costs, zero platform lock-in, and instant loading on any HTML5 game portal.
