---
name: blade-voyage-map-authoring
description: Design, edit, and validate playable Blade Voyage maps using the project's custom JSON map format and gameplay rules.
---

# Blade Voyage Map Authoring

Use this skill for map planning, map-file edits, level review, and diagnosing geometry-related gameplay issues. The repository code and assets are authoritative. Generic Phaser and Tiled examples are references only; this project uses Phaser 4 and its own sparse map format.

## 1. Clarify the level brief

Before laying out tiles, establish or infer from the request:

- Target filename and whether the map is a numbered level, daily challenge, or ending map.
- Theme, intended mood, map footprint, start and finish, route shape, landmarks, and expected session length.
- Difficulty target, jumps/gaps, safe areas, enemy types/counts, cannon placement, and whether sword/potion drops should be likely in particular areas.
- Include intentional, theme-appropriate environmental decoration in every new map; for a tropical setting, add palm trees as scenery while keeping the route and important entities readable.
- Any special wall, vertical-thickness, or rendering-layer requirement.

Ask only about choices that materially affect the design. If the user gave enough direction, proceed and state aesthetic assumptions rather than blocking on minor details.

## 2. Inspect the project's current rules

Before changing a map, inspect:

- `src/shared/types.ts`, `src/shared/mapData.ts`, `src/shared/constants.ts`, `src/shared/levels.ts`, and `src/shared/dailyRun.ts`.
- `src/client/systems/Tilemap.ts`, `Spawner.ts`, `Swords.ts`, `PotionSystem.ts`, and `CannonSystem.ts`.
- `src/client/entities/Player.ts`, `PhysicsEntity.ts`, and `Enemy.ts`.
- `src/client/scenes/EditorScene.ts`, `Game.ts`, and `src/client/systems/MapGallery.ts`.
- The target map plus representative existing maps and any relevant tests.

Recheck code when a rule may have changed; don't let this document override newer implementation.

## 3. Map files, loading, and registration

- Map data is project-specific, sparse JSON. It is not a Tiled export and contains no required rectangular `width` or `height` field:
  - `tiles` is a record keyed by `"x;y"`. Each value has `type`, integer `variant`, and `loc: [x, y]`.
  - `off_grid_tiles` is an array of objects with `type`, optional `variant`, `depth: "front" | "back"`, `status: "static" | "animated"`, and pixel `pos: [x, y]`.
- Coordinates are tile coordinates for grid tiles and pixel coordinates for off-grid tiles. The tile size is 32 pixels; negative grid coordinates are supported.
- Keep each key exactly consistent with its tile's `loc`. The runtime shape validator does not check key/`loc` agreement, allowed type/variant combinations, useful spawn positions, or playable geometry.
- Regular level files are zero-indexed: `public/assets/maps/0.json` is playable level 1 and `1.json` is playable level 2. The ending map is `-1.json`.
- Adding a numbered level requires a contiguous sequence from `0.json`; `tools/generate-level-map-manifest.mjs` rejects gaps and indices `99` or greater. Run `npm run generate:levels` after adding/removing numbered maps.
- Daily maps use names such as `d01.json`. They are not added to the numbered-level manifest; register them in `DAILY_MAP_POOL` in `src/shared/dailyRun.ts`.
- The editor gallery lists JSON files in `public/assets/maps`, including named maps. A map appearing in the gallery does not by itself make it a playable numbered level or daily challenge.
- Editor and gallery filenames accept letters, digits, `_`, and `-`, followed by `.json`. Save through the editor's map API; do not write outside the maps directory.

## 4. Tile palette and rendering

- The editor palette has grass, palm trees, spawners, and cannons:
  - Grass uses variants `0..15`. `Tilemap.autoTile()` computes variants from the four cardinal neighbors and changes grass only. Use Space in the editor after a terrain blockout, then inspect edge shapes.
  - Palm trees use `front`/`back` and `left`/`regular`/`right` types. Animated trees have four frames.
  - Spawner variants: `0` player, `1` pink star, `2` crabby, `3` fierce tooth.
  - Cannon variants: `0` faces right, `1` faces left.
- Do not assume a tile's appearance implies collision. Only types in `PHYSICAL_TILES` are solid; currently this is `grass`. Cannon and spawner tiles are map markers, not wall blocks.
- All grid tiles are rendered as front tiles at depth 4. Off-grid animated back tiles render at depth 1 and animated front tiles at depth 4.
- The runtime `Tilemap.backRender()` and `frontRender()` currently render only off-grid entries with `status: "animated"`. The editor can display static off-grid entries, but don't rely on static entries appearing in gameplay without first implementing and testing runtime rendering.
- Only `palm_tree/front/left`, `palm_tree/front/regular`, and `palm_tree/front/right` have one-way platform collision. Back trees are decoration, not platforms. The current platform collision strips are 25 pixels wide and 1 pixel high; position them deliberately and test landings.

## 5. Design for movement and collision

- Player body size is 20 by 28 pixels, with a two-jump allowance. Each jump sets vertical velocity to `-8`; gravity is `0.5` and maximum fall speed is `5`. Horizontal base movement is 2 pixels per tick, with a temporary run boost after a quick same-direction double-tap.
- Use those values as constraints, not as a replacement for playtesting. Check every intended jump, landing, drop, passage, and return route in-game. Consider the actual collision box rather than the sprite art.
- Grass collision uses full 32-by-32 tile rectangles; there are no grass slopes or partial wall shapes. Build continuous full-tile barriers for solid walls.
- Place scenery deliberately rather than leaving a map visually bare. Use animated back-layer palm variants for non-colliding tropical decoration; use front-layer palm variants only when their one-way platforms are intended gameplay surfaces. Keep foliage clear of spawn markers, hazards, and critical sightlines, and verify it renders in gameplay.
- Measure both wall axes explicitly: vertical run is rows times 32 pixels; horizontal thickness is columns times 32 pixels. A one-tile continuous wall is sufficient to stop the current 19-pixel-wide thrown sword under the current collision step. Greater thickness can serve level design, but doesn't change draw depth or prevent drops on the wall's top.
- If the design calls for a closed/bounded play area, make its collision perimeter continuous so the player, enemies, and swords cannot leave the playable space or fall through its floor. Close gaps at corners and seams; extend side barriers above reachable jump height and continue the floor beneath the whole traversable area. Decorative tiles, spawners, and one-way platforms are not substitutes for solid boundary tiles. If the level is intentionally open, define a safe recovery or out-of-bounds behavior instead of assuming the map edge blocks movement.
- Spawner tiles are consumed as spawn markers by `spawnEntities()`. A player spawner must use variant 0; variants 1-3 create enemies. The system searches downward from below the marker for grass, then adjusts up through contiguous grass to find a surface. Put a clear, safe solid floor below every spawner, within its search range, and leave room for the entity's hitbox.
- `findFloorY()` only walks upward while its row index is greater than zero. Avoid placing a spawner under a continuous solid column that extends through row 0 into negative rows unless that behavior has been changed and tested.

## 6. Enemies and hazards

- Enemy spawners use the actual enemy hitbox sizes: pink star `26x23`, crabby `32x26`, fierce tooth `24x20`. Leave room for movement and avoid placing their spawn bodies inside a wall or another entity.
- Cannons are grid-only and are 40 by 26 pixels, slightly wider than one 32-pixel tile. Variant 0 fires right and variant 1 left. Allow space around the cannon and consider its unobstructed horizontal firing lane, warning time, projectile path, and safe player response.
- Cannons and their wrecks are included as obstacles for sword spawn checks. Cannon map markers themselves are not solid terrain.
- Front palm trees can provide one-way landing platforms; back palm trees cannot. Down input can drop through supported platforms. Do not use foliage as a wall or floor unless it is one of the supported front platform types.

## 7. Random drops and the sword-layer rule

- Random dropped swords choose grass tiles with variants `0, 1, 2, 9, 10, 11, 12, 13`, then begin falling 60 pixels above the selected tile. Their default body is `20x20`; thrown swords use a `19x5` body. The current selector matches only tile type and variant: it does not independently verify that a tile is geometrically exposed.
- Sword candidates are filtered to the configured player range (default: 7.5 tiles left, 6.5 right, 2.5 up, 3.5 down). Collision checks exclude enemies, existing swords, cannons, and wrecks, but do not inherently exclude the top of a tall wall.
- A player-relative range is not a reachability check. The current sword selector does not trace a route from the player's current floor, account for intervening solid grass, or prove that the player can jump onto the candidate surface. A candidate may pass the coordinate-range filter while being separated from the player by a wall; entity-obstacle checks do not detect this terrain barrier.
- Health, frenzy, and shield potions also use exposed grass-top variants as spawn surfaces and have their own player-relative ranges. Review both sword and potion candidate surfaces around the start and elevated ledges.
- A wall's thickness is not a spawn-layer or reachability control. For a map-only fix, do not give unreachable grass tops sword-eligible variants; inspect both sides and the top of every thick wall. If every spawned sword must be reachable, ensure every eligible candidate within range has a physically traversable route from plausible player positions, including any intervening ceilings and wall sides. If the requirement must be guaranteed by the game for arbitrary maps, implement an explicit reachability filter in the spawn system and cover it with focused tests; map geometry and a proximity range alone cannot guarantee it. Don't silently alter game-wide spawn behavior just to make a map look right.
- Visual depth is separate from physical collision: front tiles are depth 4, airborne swords and entities depth 5, and landed swords depth 2. For an apparent foreground/background error, inspect depth and occlusion before adding wall rows.
- Use the debug sword/potion spawn-range visualizations where available. Inspect candidate positions, not just the visible spawn animation.

## 8. Wall measurement reference: original `0.json`

In the original `public/assets/maps/0.json`, the bounds are `x=7..32`, `y=2..18`, with 32-pixel tiles:

- Left outer mass, columns `x=7..14`: uninterrupted rows `y=2..18` (17 rows / 544 pixels tall), 8 columns / 256 pixels wide.
- Right outer mass, columns `x=26..32`: uninterrupted rows `y=2..18` (17 rows / 544 pixels tall), 7 columns / 224 pixels wide.
- Upper slab, rows `y=2..6`: 5 rows / 160 pixels vertically.
- Bottom floor, rows `y=13..18`: 6 rows / 192 pixels vertically.
- Raised inner section, columns `x=22..25` from `y=11..18`: 8 rows / 256 pixels vertically.
- The sword's eligible grass variants occur at 37 coordinates in this map: the top edge of the upper roof at `y=2` (`x=7..32`), the central floor at `y=13` (`x=15..21`), and the raised inner top at `y=11` (`x=22..25`). This is the selector's variant-based candidate pool, not proof that all 37 positions can actually spawn a sword at once.
- The editor screenshot confirms a thick enclosed shell around a small interior play area, with the raised inner mass separating the lower central floor from the upper-right space. The upper roof is solid across `x=7..32` for rows `y=2..6`; the side masses are also continuous. The screenshot is a useful shape check, not a substitute for checking collision and routes from tile coordinates.
- The player spawner is at `[18,12]` above the central floor at `y=13`. At the initial position, the roof candidates at `y=2` are about 10 tiles (320 pixels) above the spawner row, outside the sword's 2.5-tile upward range (80 pixels). Thus they are present in the global variant pool but are not initially range-eligible from the start; the solid roof also separates them from the interior. Do not describe them as actual initial spawn locations.
- The raised inner top at `y=11`, `x=22..25`, is about one tile above the spawner row and 3–6 tiles to the right of the player's approximate center, so it can fall within the initial coordinate range. Its top is only two rows above the central floor, but that alone does not prove a traversable route: verify the two-jump trajectory, hitbox clearance, and approach against the wall using the actual physics. If it is not reachable, these eligible top variants must not be used for sword spawns (or the runtime must reject unreachable candidates).

When asked whether a wall is "thick enough," clarify whether the requested dimension is vertical height, horizontal width, or depth/occlusion. Report coordinates, continuous tile count, and pixel dimensions; separately inspect sword/potion spawn eligibility.

## 9. Editor workflow

- Use the built-in editor and map gallery where possible. It previews saved JSON, supports browsing, and has New, Save, and Save As actions.
- Controls: left-click/drag places; right-click deletes; wheel cycles variants/subtypes; Shift+wheel changes palette category; middle-drag pans; Ctrl+wheel zooms; `G` toggles grid snapping; `B` switches front/back selection for off-grid items; Space auto-tiles grass.
- Cannons are grid-only. Off-grid decorations use pixel positions; tree platform collision depends on the exact front-tree type and position.
- After editing, save, reopen the saved map in the gallery, and confirm the stored data/preview matches the intended result.

## 10. Validation checklist

For every created or materially edited map:

1. Parse the JSON and run it through `isMapData()`. Also manually validate key/`loc` agreement, supported palette types and variants, and finite coordinates; the type guard alone is not a full map validator.
2. Confirm a player spawner exists, resolves to the intended floor, has safe headroom, and isn't embedded in or under an unintended continuous wall. Check that enemy spawners have viable floors and room.
3. Measure critical wall runs in both axes. Verify solid tiles are continuous at corners and there are no one-cell gaps where a barrier is intended.
4. Review reachable routes using the current jump/fall behavior. Test start-to-finish, backtracking if intended, every required jump, fall recovery, and collision from both sides of walls.
5. If the map is meant to be closed/bounded, inspect the entire solid perimeter (including floor, sides, corners, and any roof needed to prevent escape). Verify players, enemies, and sword entities cannot leave through gaps or jump over the boundary. If the map is intentionally open, confirm the fall/out-of-bounds response is safe and intentional.
6. Inspect cannon directions and firing lanes; verify player warning/reaction space and that cannons aren't mistaken for solid blocks.
7. Enumerate grass tiles with sword/potion-eligible variants near the player and tall walls. Confirm actual top exposure, range eligibility, and a traversable player route to every sword candidate that could spawn; do not treat proximity, wall thickness, or debug range visualization as proof of reachability.
8. Confirm the map has intentional, theme-appropriate decoration (including palm trees for tropical maps). Inspect front/back foliage in actual gameplay; editor visibility alone does not prove that the runtime renders the chosen off-grid status. Check that scenery doesn't obscure routes, entities, or hazards.
9. Test the map at normal zoom and check that terrain, hazards, spawners, and platforms remain visually readable and don't obscure one another.
10. If only JSON changes, parse and validate the map and playtest it. If code or registration changes, add focused tests and run `npm run test:unit`, `npm run test:types`, and `npm run lint`.
11. Report the exact file, map bounds, key wall dimensions, spawn/hazard placements, validation performed, and any unverified assumptions.

## References

- Source of truth: `src/shared/mapData.ts`, `types.ts`, `constants.ts`, `levels.ts`, `dailyRun.ts`; `src/client/systems/Tilemap.ts`, `Spawner.ts`, `Swords.ts`, `PotionSystem.ts`, `CannonSystem.ts`; `src/client/entities/Player.ts`, `PhysicsEntity.ts`; and `src/client/scenes/EditorScene.ts`, `Game.ts`.
- [Phaser Tilemap API](https://docs.phaser.io/api-documentation/class/tilemaps-tilemap) explains the distinction between map data and rendered tilemap layers.
- [Tiled JSON map format](https://doc.mapeditor.org/en/stable/reference/json-map-format/) is useful general background, but is not this project's map format.
- [GitHub Level Designer agent](https://github.com/lando-labs/game-dev-guild/blob/b5507da7ec443e3399c5d9a10095a458617760b9/level-designer.md) provides a discovery-and-design workflow; adapt it to this project's custom schema, Phaser version, and systems.
