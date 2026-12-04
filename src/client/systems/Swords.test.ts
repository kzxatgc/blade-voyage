/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getHorizontalThrowShakeOffset,
  getSwordPickupArrowTransform,
  SWORD_EMBED_SFX_MIN_VOLUME_SCALE,
  SWORD_SFX_MAX_DISTANCE,
  Sword,
  SpinningSword,
  Swords,
} from './Swords.ts';
import type { PlaySfxOptions } from './Audio.ts';
import type { SwordEnemyTarget } from './Swords.ts';
import { Tilemap } from './Tilemap.ts';
import type { Sparks } from './Sparks.ts';
import { RENDER_DEPTH } from '../../shared/constants.ts';

void describe('Sword entity', () => {
  void it('starts falling immediately after spawning', () => {
    const sword = new Sword([100, 100]);
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    sword.update(tm);

    assert.equal(sword.timer, 1);
    assert.equal(sword.velocity[1], 0.7);
  });

  void it('starts in fall action with fall animation', () => {
    const sword = new Sword([100, 100]);
    assert.equal(sword.action, 'fall');
    assert.equal(sword.landed, false);
    assert.equal(sword.animation?.img(), 'sword/fall/0');
  });

  void it('accelerates downward until reaching its fall speed', () => {
    const sword = new Sword([100, 100]);
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    for (let i = 0; i < 10; i++) {
      sword.update(tm);
    }

    assert.equal(sword.velocity[1], 3.5);
  });

  void it('lands on the grass and keeps the fixed fall pose', () => {
    const sword = new Sword([100, 100]);
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '3;4': { type: 'grass', variant: 0, loc: [3, 4] }, // y = 128
      },
      off_grid_tiles: [],
    });

    // Sword at [100, 100], size [20, 20]. Tile top is at y = 128.
    while (!sword.landed && sword.timer < 100) {
      sword.update(tm);
    }

    assert.equal(sword.landed, true);
    assert.equal(sword.action, 'fall');
    assert.equal(sword.animation?.img(), 'sword/fall/0');
    assert.equal(sword.velocity[1], 0);
  });

  void it('renders landed swords embedded in grass at a fixed downward angle', () => {
    const sword = new Sword([100, 100]);
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '3;4': { type: 'grass', variant: 0, loc: [3, 4] },
      },
      off_grid_tiles: [],
    });

    let rendered: {
      texture: string;
      x: number;
      y: number;
      angle?: number;
      depth?: number;
    } | null = null;
    const scene = {
      add: {
        image(x: number, y: number, texture: string) {
          rendered = { x, y, texture };
          return {
            setOrigin() {},
            setPosition(nextX: number, nextY: number) {
              if (rendered) {
                rendered.x = nextX;
                rendered.y = nextY;
              }
            },
            setTexture(nextTexture: string) {
              if (rendered) rendered.texture = nextTexture;
            },
            setAngle(angle: number) {
              if (rendered) rendered.angle = angle;
            },
            setDepth(depth: number) {
              if (rendered) rendered.depth = depth;
            },
            destroy() {},
          };
        },
      },
    };

    sword.render(scene);
    assert.deepEqual(rendered, {
      x: 110,
      y: 110,
      texture: 'sword/fall/0',
      angle: 90,
      depth: RENDER_DEPTH.ENTITIES,
    });

    while (!sword.landed && sword.timer < 100) {
      sword.update(tm);
    }

    sword.render(scene);

    assert.deepEqual(rendered, {
      x: 110,
      y: 120,
      texture: 'sword/fall/0',
      angle: 90,
      depth: RENDER_DEPTH.EMBEDDED_SWORD,
    });
  });

  void it('emits one ground spark burst without bouncing the landed sword', () => {
    const sparksEffect: Sparks[] = [];
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '3;4': { type: 'grass', variant: 0, loc: [3, 4] }, // y = 128
      },
      off_grid_tiles: [],
    });

    const manager = new Swords([0, 0], () => 0.005, sparksEffect);
    const sword = manager.spawnSword(tm);
    assert.ok(sword);
    assert.equal(sparksEffect.length, 2);

    while (!sword.landed && sword.timer < 100) {
      sword.update(tm);
    }

    assert.equal(sword.landed, true);
    assert.equal(sparksEffect.length, 3);
    const impactSparks = sparksEffect[2];
    assert.ok(impactSparks);
    assert.deepEqual(impactSparks.color, [255, 235, 170]);
    assert.equal(impactSparks.speed, 2.0);
    assert.equal(impactSparks.shape, 'diamond');
    assert.equal(impactSparks.sparks.length, 20);

    const landedPosition: [number, number] = [...sword.pos];
    sword.update(tm);

    assert.deepEqual(sword.pos, landedPosition);
    assert.equal(sparksEffect.length, 3);
  });

  void it('starts blinking 2.5 seconds before pickup despawn', () => {
    const sword = new Sword([100, 100]);

    sword.timer = 329;
    assert.equal(sword.isBlinking(), false);

    sword.timer = 342;
    assert.equal(sword.isBlinking(), true);

    sword.timer = 420;
    assert.equal(sword.isBlinking(), true);
    sword.timer = 427;
    assert.equal(sword.isBlinking(), false);
  });

  void it('renders with 90 degree rotation and handles blinking', () => {
    const sword = new Sword([100, 100]);
    let createdImage: {
      x: number;
      y: number;
      texture: string;
      origin?: [number, number];
      angle?: number;
      visible?: boolean;
    } | null = null;

    const mockScene = {
      add: {
        image(x: number, y: number, texture: string) {
          createdImage = { x, y, texture };
          return {
            setOrigin(ox: number, oy: number) {
              if (createdImage) createdImage.origin = [ox, oy];
            },
            setPosition(px: number, py: number) {
              if (createdImage) {
                createdImage.x = px;
                createdImage.y = py;
              }
            },
            setTexture(tex: string) {
              if (createdImage) createdImage.texture = tex;
            },
            setAngle(angle: number) {
              if (createdImage) createdImage.angle = angle;
            },
            setVisible(vis: boolean) {
              if (createdImage) createdImage.visible = vis;
            },
            destroy() {
              createdImage = null;
            },
          };
        },
      },
    };

    sword.render(mockScene);
    assert.ok(createdImage !== null);
    const renderedImage = createdImage as {
      x: number;
      y: number;
      texture: string;
      origin?: [number, number];
      angle?: number;
      visible?: boolean;
    };
    assert.equal(renderedImage.angle, 90);
    assert.deepEqual(renderedImage.origin, [0.5, 0.5]);

    // Fast-forward to blinking frame
    sword.timer = 912;
    sword.render(mockScene);
    assert.equal(renderedImage.visible, false);

    sword.destroy();
  });
});

void describe('Swords manager', () => {
  void it('caches valid spawn positions from grass surface tiles (variants 0, 1, 2, 9, 10, 11, 12, 13)', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '0;0': { type: 'grass', variant: 0, loc: [0, 0] },
        '1;0': { type: 'grass', variant: 1, loc: [1, 0] },
        '2;0': { type: 'grass', variant: 4, loc: [2, 0] }, // internal tile, not surface
        '3;0': { type: 'grass', variant: 9, loc: [3, 0] },
        '4;0': { type: 'spawner', variant: 0, loc: [4, 0] },
      },
      off_grid_tiles: [],
    });

    const manager = new Swords();
    const positions = manager.getValidSpawnPositions(tm);
    assert.equal(positions.length, 3);
    assert.deepEqual(positions, [
      [0, 0],
      [32, 0],
      [96, 0],
    ]);

    // Subsequent call returns cached list
    const cached = manager.getValidSpawnPositions(tm);
    assert.equal(cached, positions);
  });

  void it('spawns a sword when RNG check passes and position is available', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '2;5': { type: 'grass', variant: 0, loc: [2, 5] }, // [64, 160]
      },
      off_grid_tiles: [],
    });

    // Mock RNG to pass the 4% probability check and use its value for offsets
    let callCount = 0;
    const mockRng = () => {
      callCount++;
      return 0.03; // passes < 0.04
    };

    const manager = new Swords([0, 0], mockRng);
    const spawned = manager.spawnSword(tm);

    assert.ok(spawned !== null);
    assert.equal(manager.swords.length, 1);
    // renderPos = [64 + 32 * (0.03 * 0.2 + 0.1), 160 - 60]
    // 64 + 32 * 0.106 = 67.392, 100
    assert.equal(spawned.pos[1], 100);
    assert.ok(Math.abs(spawned.pos[0] - 67.392) < 0.001);
  });

  void it('skips positions occupied by living or defeated enemies and multi-tile cannon parts', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '2;5': { type: 'grass', variant: 0, loc: [2, 5] },
        '4;5': { type: 'grass', variant: 0, loc: [4, 5] },
        '5;5': { type: 'grass', variant: 0, loc: [5, 5] },
        '6;5': { type: 'grass', variant: 0, loc: [6, 5] },
        '8;5': { type: 'grass', variant: 0, loc: [8, 5] },
      },
      off_grid_tiles: [],
    });

    const enemy: SwordEnemyTarget = {
      enemyType: 'crabby',
      dead: true,
      attackTimer: 0,
      pos: [64, 140],
      rect: () => ({ x: 64, y: 140, width: 32, height: 20 }),
      takeDamage: () => false,
    };
    const livingEnemy: SwordEnemyTarget = {
      ...enemy,
      dead: false,
      pos: [256, 110],
      rect: () => ({ x: 256, y: 110, width: 32, height: 20 }),
    };
    const cannonParts = [
      { x: 128, y: 140, width: 64, height: 20 },
    ];
    const manager = new Swords([0, 0], () => 0.005);

    const enemies = [enemy, livingEnemy];
    const blockedAreas = manager.getBlockedSpawnAreas(
      tm,
      undefined,
      enemies,
      () => cannonParts
    );
    assert.equal(blockedAreas.length, 4);

    const spawned = manager.spawnSword(tm, undefined, enemies, () => cannonParts);

    assert.ok(spawned !== null);
    assert.ok(spawned.pos[0] >= 192 && spawned.pos[0] < 224);

    const noAvailablePosition = manager.spawnSword(
      tm,
      undefined,
      enemies,
      () => [...cannonParts, { x: 192, y: 140, width: 32, height: 20 }]
    );
    assert.equal(noAvailablePosition, null);
    assert.equal(manager.swords.length, 1);
  });

  void it('allows a sword drop when an obstacle is only between its start and landing positions', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '2;5': { type: 'grass', variant: 0, loc: [2, 5] },
      },
      off_grid_tiles: [],
    });

    const obstacleBetweenPositions = {
      x: 64,
      y: 122,
      width: 32,
      height: 18,
    };
    const manager = new Swords([0, 0], () => 0.005);
    const getObstacles = () => [obstacleBetweenPositions];

    assert.equal(
      manager.getBlockedSpawnAreas(tm, undefined, [], getObstacles).length,
      0
    );
    assert.ok(manager.spawnSword(tm, undefined, [], getObstacles));
  });

  void it('does not spawn if probability check fails or max cap of 5 is reached', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '0;0': { type: 'grass', variant: 0, loc: [0, 0] },
      },
      off_grid_tiles: [],
    });

    // RNG fails (< 0.04 condition not met)
    const failingManager = new Swords([0, 0], () => 0.04);
    const result1 = failingManager.spawnSword(tm);
    assert.equal(result1, null);
    assert.equal(failingManager.swords.length, 0);

    // Max 5 swords reached
    const cappedManager = new Swords([0, 0], () => 0.005);
    for (let i = 0; i < 5; i++) {
      cappedManager.swords.push(new Sword([i * 100, 100]));
    }
    const result2 = cappedManager.spawnSword(tm);
    assert.equal(result2, null);
    assert.equal(cappedManager.swords.length, 5);
  });

  void it('can disable random sword spawning while updating existing swords', () => {
    const tm = new Tilemap();
    tm.loadFromData({
      tiles: {
        '0;0': { type: 'grass', variant: 0, loc: [0, 0] },
      },
      off_grid_tiles: [],
    });

    const manager = new Swords([0, 0], () => 0.005);
    manager.update(tm, [0, 0], undefined, undefined, false);

    assert.equal(manager.swords.length, 0);
  });

  void it('removes pickup swords after 8 seconds', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    // Mock RNG so spawnSword does not trigger during update
    const manager = new Swords([0, 0], () => 0.5);
    const sword1 = new Sword([100, 100]);
    const sword2 = new Sword([200, 100]);
    sword1.timer = 479;
    sword2.timer = 480;

    manager.swords = [sword1, sword2];

    manager.update(tm);

    // The 8-second-old pickup is removed; the younger pickup reaches 8 seconds.
    assert.equal(manager.swords.length, 1);
    assert.equal(manager.swords[0], sword1);
    assert.equal(sword1.timer, 480);

    // Next update removes sword1
    manager.update(tm);
    assert.equal(manager.swords.length, 0);
  });

  void it('updates and renders all managed swords', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    const manager = new Swords([0, 0], () => 0.5);
    const sword = new Sword([100, 100]);
    manager.swords = [sword];

    manager.update(tm);
    assert.equal(sword.timer, 1);

    let imagesRendered = 0;
    const mockScene = {
      add: {
        image() {
          imagesRendered++;
          return {
            setOrigin() {},
            setPosition() {},
            setTexture() {},
            destroy() {},
          };
        },
      },
    };

    manager.render(mockScene);
    assert.equal(imagesRendered, 1);

    manager.destroy();
    assert.equal(manager.swords.length, 0);
  });

  void it('manages thrown swords lifecycle and rendering', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    const manager = new Swords([0, 0], () => 0.5);
    const thrown = manager.throwSword([100, 100], false);
    assert.equal(manager.thrownSwords.length, 1);
    assert.equal(manager.thrownSwords[0], thrown);

    manager.update(tm);
    assert.equal(thrown.timer, 1);

    let imagesRendered = 0;
    const mockScene = {
      add: {
        image() {
          imagesRendered++;
          return {
            setOrigin() {},
            setPosition() {},
            setTexture() {},
            destroy() {},
          };
        },
      },
    };

    manager.render(mockScene);
    assert.equal(imagesRendered, 1);

    thrown.timer = 1198;
    manager.update(tm);
    assert.equal(manager.thrownSwords.length, 1);
    assert.equal(thrown.timer, 1199);

    // Reaching 1200 removes it on update
    manager.update(tm);
    assert.equal(manager.thrownSwords.length, 0);

    manager.throwSword([100, 100], false);
    assert.equal(manager.thrownSwords.length, 1);
    manager.destroy();
    assert.equal(manager.thrownSwords.length, 0);
  });

  void it('spawns celestial starburst and golden shimmer VFX on sword spawn', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '5;5': { type: 'grass', variant: 0, loc: [5, 5] },
      },
      off_grid_tiles: [],
    });

    const sparksEffect: Sparks[] = [];
    const manager = new Swords([0, 0], () => 0.005, sparksEffect); // random < 0.01
    const spawned = manager.spawnSword(tm);
    assert.ok(spawned !== null);
    assert.equal(sparksEffect.length, 2);

    const [starburst, shimmer] = sparksEffect;
    assert.ok(starburst !== undefined);
    assert.ok(shimmer !== undefined);

    // Starburst: bright white core
    assert.deepEqual(starburst.color, [255, 255, 255]);
    assert.equal(starburst.sparks.length, 22);
    assert.equal(starburst.speed, 2.8);
    assert.equal(starburst.shape, 'diamond');
    assert.deepEqual(starburst.size, [3, 3]);

    // Shimmer: golden outer shimmer
    assert.deepEqual(shimmer.color, [255, 215, 0]);
    assert.equal(shimmer.sparks.length, 13);
    assert.equal(shimmer.speed, 1.8);
    assert.equal(shimmer.shape, 'diamond');
    assert.deepEqual(shimmer.size, [2, 2]);
  });

  void it('filters spawn positions relative to player position', () => {
    const tm = new Tilemap(32);
    // Player at [320, 320] (loc [10, 10]). Player center cx = 352.
    // Horizontal range left = 7.5 tiles = 240px, right = 6.5 tiles = 208px
    // Vertical range top = 2.5 tiles = 80px, bottom = 3.5 tiles = 112px (240 <= pos[1] <= 432)
    tm.loadFromData({
      tiles: {
        '10;10': { type: 'grass', variant: 0, loc: [10, 10] }, // pos [320, 320]: valid
        '1;10': { type: 'grass', variant: 0, loc: [1, 10] }, // pos [32, 320]: too far left
        '25;10': { type: 'grass', variant: 0, loc: [25, 10] }, // pos [800, 320]: too far right
        '10;5': { type: 'grass', variant: 0, loc: [10, 5] }, // pos [320, 160]: too far above
        '10;18': { type: 'grass', variant: 0, loc: [10, 18] }, // pos [320, 576]: too far below
      },
      off_grid_tiles: [],
    });

    const manager = new Swords([0, 0], () => 0.005);
    const playerPos: readonly [number, number] = [320, 320];

    const sword = manager.spawnSword(tm, playerPos);
    assert.ok(sword !== null);
    // Render pos X is based on posSelected[0] (320) + offset, posSelected[1] (320) - 60 = 260
    assert.ok(sword.pos[0] >= 320 && sword.pos[0] <= 320 + 32);
    assert.equal(sword.pos[1], 320 - 60);

    // If player is too far away from all grass tiles, no sword spawns
    const farPlayerPos: readonly [number, number] = [5000, 5000];
    const farSword = manager.spawnSword(tm, farPlayerPos);
    assert.equal(farSword, null);
  });
});

void describe('SpinningSword entity', () => {
  void it('initializes with spinning action and horizontal velocity based on flip', () => {
    const swordRight = new SpinningSword([100, 100], false);
    assert.equal(swordRight.action, 'spinning');
    assert.equal(swordRight.flip, false);
    assert.deepEqual(swordRight.velocity, [4, 0]);

    const swordLeft = new SpinningSword([100, 100], true);
    assert.equal(swordLeft.action, 'spinning');
    assert.equal(swordLeft.flip, true);
    assert.deepEqual(swordLeft.velocity, [-4, 0]);
  });

  void it('moves horizontally and embeds on wall collision', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '4;3': { type: 'grass', variant: 0, loc: [4, 3] }, // tile at x=128..160, y=96..128
      },
      off_grid_tiles: [],
    });

    const sword = new SpinningSword([100, 100], false);
    assert.equal(sword.action, 'spinning');

    // Update towards the wall
    while (sword.action === 'spinning' && sword.timer < 30) {
      sword.update(tm);
    }

    assert.equal(sword.action, 'embedded');
    assert.deepEqual(sword.velocity, [0, 0]);

    // Stays embedded and does not move further
    const posAfterEmbed = [...sword.pos];
    sword.update(tm);
    assert.deepEqual(sword.pos, posAfterEmbed);
  });

  void it('fades embedded swords instead of blinking', () => {
    const sword = new SpinningSword([100, 100], false);
    sword.timer = 900;
    assert.equal(sword.isBlinking(), false);

    sword.action = 'embedded';
    sword.timer = 899;
    assert.equal(sword.isBlinking(), false);
    assert.equal(sword.fadeAlpha, null);

    sword.timer = 1140;
    assert.equal(sword.fadeAlpha, 1);

    sword.timer = 1170;
    assert.equal(sword.fadeAlpha, 0.5);

    sword.timer = 1200;
    assert.equal(sword.fadeAlpha, 0);
  });

  void it('renders with flip and correct offset', () => {
    const sword = new SpinningSword([100, 100], true);
    let capturedX = 0;
    let capturedY = 0;
    let capturedFlip = false;
    const mockScene = {
      add: {
        image(x: number, y: number) {
          capturedX = x;
          capturedY = y;
          return {
            setOrigin() {},
            setPosition() {},
            setTexture() {},
            setFlipX(flip: boolean) {
              capturedFlip = flip;
            },
            setVisible() {},
            destroy() {},
          };
        },
      },
    };

    sword.render(mockScene, [10, 10]);
    // pos[0] - offset[0] + (-8 if flip else 7) = 100 - 10 - 8 = 82
    // pos[1] - offset[1] - 10 = 100 - 10 - 10 = 80
    assert.equal(capturedX, 82);
    assert.equal(capturedY, 80);
    assert.equal(capturedFlip, true);
  });

  void it('renders spinning sword in front of tiles and switches behind tiles when embedded in wall', () => {
    const sword = new SpinningSword([100, 100], false);
    let capturedDepth: number | undefined;

    const mockScene = {
      add: {
        image() {
          return {
            setOrigin() {},
            setPosition() {},
            setTexture() {},
            setFlipX() {},
            setDepth(depth: number) {
              capturedDepth = depth;
            },
            setVisible() {},
            destroy() {},
          };
        },
      },
    };

    // 1. Spinning action: depth is RENDER_DEPTH.ENTITIES (5), in front of FRONT_TILES (4)
    assert.equal(sword.action, 'spinning');
    sword.render(mockScene);
    assert.equal(capturedDepth, RENDER_DEPTH.ENTITIES);
    assert.ok(capturedDepth > RENDER_DEPTH.FRONT_TILES);

    // 2. Embedded action: depth switches to RENDER_DEPTH.EMBEDDED_SWORD (2), behind FRONT_TILES (4)
    sword.setAction('embedded');
    sword.render(mockScene);
    assert.equal(capturedDepth, RENDER_DEPTH.EMBEDDED_SWORD);
    assert.ok(capturedDepth < RENDER_DEPTH.FRONT_TILES);
  });

  void it('creates diamond stone-strike sparks on wall embed and sets sparksTriggered', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '4;3': { type: 'grass', variant: 0, loc: [4, 3] }, // tile at x=128..160, y=96..128
      },
      off_grid_tiles: [],
    });

    const sparksEffect: Sparks[] = [];
    const sword = new SpinningSword([100, 100], false, [19, 5], undefined, sparksEffect, () => 0.5);
    assert.equal(sword.sparksTriggered, false);
    assert.equal(sparksEffect.length, 0);

    // Update towards the wall until embedded
    while (sword.action === 'spinning' && sword.timer < 30) {
      sword.update(tm);
    }

    assert.equal(sword.action, 'embedded');
    assert.equal(sword.sparksTriggered, true);
    assert.equal(sparksEffect.length, 1);

    const spark = sparksEffect[0];
    assert.ok(spark !== undefined);
    assert.equal(spark.shape, 'diamond');
    assert.deepEqual(spark.color, [140, 140, 160]);
    assert.equal(spark.sparks.length, 16);

    // Further updates do not trigger duplicate sparks
    sword.update(tm);
    assert.equal(sparksEffect.length, 1);
  });

  void it('tracks indexChanged state during spinning animation', () => {
    const sword = new SpinningSword([100, 100], false);
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });

    // sword/spinning animation has 4 frames, imgDur = 6
    assert.equal(sword.indexChanged, false);

    // Update 5 frames (timer 0..4, frame 0..4) - frameIndex is still 0
    for (let i = 0; i < 5; i++) {
      sword.update(tm);
      assert.equal(sword.indexChanged, false);
    }

    // 6th update (timer 5 -> frame reaches 6) -> frameIndex becomes 1
    sword.update(tm);
    assert.equal(sword.indexChanged, true);
  });

  void it('thrown sword deals 35 damage to normal enemy and is removed', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });
    const manager = new Swords([0, 0], () => 0.5);

    manager.throwSword([100, 100], false);
    assert.equal(manager.thrownSwords.length, 1);

    let enemyDamagedAmount = 0;
    const mockEnemy = {
      enemyType: 'crabby',
      dead: false,
      attackTimer: 0,
      pos: [120, 100] as [number, number],
      rect() {
        return { x: 104, y: 98, width: 32, height: 26 };
      },
      takeDamage(amount: number) {
        enemyDamagedAmount += amount;
        return true;
      },
    };

    const results = manager.update(tm, [0, 0], [0, 0], [mockEnemy]);
    assert.equal(results.length, 1);
    const hitResult = results[0];
    if (hitResult?.type !== 'hit') {
      assert.fail('Expected a sword hit result.');
    }
    assert.equal(hitResult.damage, 35);
    assert.equal(enemyDamagedAmount, 35);
    // Sword was removed on hit
    assert.equal(manager.thrownSwords.length, 0);
  });

  void it('thrown sword deflecting against attacking pink_star deals no damage and flips velocity', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });
    const manager = new Swords([0, 0], () => 0.5);

    const sword = manager.throwSword([100, 100], false);
    assert.equal(sword.flip, false);

    let enemyDamagedAmount = 0;
    const mockPinkStarAttacking = {
      enemyType: 'pink_star',
      dead: false,
      attackTimer: 60, // attacking!
      pos: [120, 100] as [number, number],
      rect() {
        return { x: 104, y: 98, width: 26, height: 23 };
      },
      takeDamage(amount: number) {
        enemyDamagedAmount += amount;
        return true;
      },
    };

    const results = manager.update(tm, [0, 0], [0, 0], [mockPinkStarAttacking]);
    assert.equal(results.length, 1);
    assert.equal(results[0]?.type, 'deflection');
    // Pink Star takes NO damage on deflection
    assert.equal(enemyDamagedAmount, 0);
    // Sword flipped direction and gained deflection velocity
    assert.equal(sword.flip, true);
    assert.equal(sword.velocity[0], -7);
    // Sword is NOT removed on deflection
    assert.equal(manager.thrownSwords.length, 1);
  });

  void it('thrown sword ignores dead enemies', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });
    const manager = new Swords([0, 0], () => 0.5);

    manager.throwSword([100, 100], false);

    let enemyDamagedAmount = 0;
    const mockDeadEnemy = {
      enemyType: 'crabby',
      dead: true,
      attackTimer: 0,
      pos: [120, 100] as [number, number],
      rect() {
        return { x: 104, y: 98, width: 32, height: 26 };
      },
      takeDamage(amount: number) {
        enemyDamagedAmount += amount;
        return true;
      },
    };

    const results = manager.update(tm, [0, 0], [0, 0], [mockDeadEnemy]);
    assert.equal(results.length, 0);
    assert.equal(enemyDamagedAmount, 0);
    assert.equal(manager.thrownSwords.length, 1);
  });
});

void describe('getSwordPickupArrowTransform', () => {
  void it('centers above the sword handle and mirrors x when flipped', () => {
    const base = getSwordPickupArrowTransform([100, 200], 0);
    assert.equal(base.x, 109);
    assert.equal(base.y, 192);
    assert.equal(base.scale, 1);
    assert.ok(base.alpha >= 0.9 && base.alpha <= 1);

    const flipped = getSwordPickupArrowTransform([100, 200], 0, true);
    assert.equal(flipped.x, 111);
    assert.equal(flipped.y, 192);

    const peakTime = (Math.PI / 2) / 0.008;
    const peak = getSwordPickupArrowTransform([100, 200], peakTime);
    assert.equal(peak.x, 109);
    assert.ok(Math.abs(peak.y - 193.5) < 1e-6);
    assert.equal(peak.scale, 1);
    assert.ok(Math.abs(peak.alpha - 1) < 1e-6);
  });

  void it('spawns swords with 50/50 flip orientation and applies flipY on render', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '0;5': { type: 'grass', variant: 0, loc: [0, 5] },
      },
      off_grid_tiles: [],
    });

    const seqA = [0.005, 0, 0.5, 0.2];
    let idxA = 0;
    const managerLeft = new Swords([0, 0], () => seqA[idxA++] ?? 0);
    const swordLeft = managerLeft.spawnSword(tm);
    assert.ok(swordLeft);
    assert.equal(swordLeft.flip, true);

    const seqB = [0.005, 0, 0.5, 0.8];
    let idxB = 0;
    const managerRight = new Swords([0, 0], () => seqB[idxB++] ?? 0);
    const swordRight = managerRight.spawnSword(tm);
    assert.ok(swordRight);
    assert.equal(swordRight.flip, false);

    let appliedFlipY: boolean | undefined;
    swordLeft.render({
      add: {
        image() {
          return {
            setOrigin() {},
            setPosition() {},
            setTexture() {},
            setFlipY(flip: boolean) {
              appliedFlipY = flip;
            },
            destroy() {},
          };
        },
      },
    });
    assert.equal(appliedFlipY, true);
  });
});

void describe('getHorizontalThrowShakeOffset', () => {
  void it('produces a smooth damped horizontal oscillation that ends at zero', () => {
    assert.equal(getHorizontalThrowShakeOffset(0, 180, 4, -1), 0);
    const initialKick = getHorizontalThrowShakeOffset(30, 180, 4, -1);
    assert.ok(initialKick < -2 && initialKick > -4);
    const rebound = getHorizontalThrowShakeOffset(90, 180, 4, -1);
    assert.ok(rebound > 0 && rebound < Math.abs(initialKick));
    assert.equal(getHorizontalThrowShakeOffset(180, 180, 4, -1), 0);
    assert.equal(getHorizontalThrowShakeOffset(250, 180, 4, -1), 0);
  });
});

void describe('SpinningSword pixel-edge embed alignment', () => {
  void it('advances an embedding sword by the tile opaque edge inset once', () => {
    const sword = new SpinningSword([12, 10], false);
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '1;0': { type: 'grass', variant: 8, loc: [1, 0] },
      },
      off_grid_tiles: [],
    });
    const mockTilemap = {
      physicalRectsAround: (pos: [number, number]) =>
        tm.physicalRectsAround(pos),
      platformsAround: (...args: Parameters<Tilemap['platformsAround']>) =>
        tm.platformsAround(...args),
      getEmbeddedEdgeInset: () => 5,
    };

    sword.update(mockTilemap);
    assert.equal(sword.action, 'embedded');
    assert.equal(sword.pos[0], 18); // 32 - 19 + 5

    // Subsequent updates while embedded do not shift again.
    sword.update(mockTilemap);
    assert.equal(sword.pos[0], 18);
  });
});

void describe('Thrown sword distance-based audio attenuation', () => {
  void it('scales spinning sword sound weaker as it flies away and mutes beyond max distance', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({ tiles: {}, off_grid_tiles: [] });
    const manager = new Swords();
    const played: Array<{ name: string; options: PlaySfxOptions | undefined }> = [];
    manager.playSfx = (name, options) => {
      played.push({ name, options });
    };

    const playerPos: [number, number] = [0, 100];
    manager.throwSword([0, 100], false);

    // Run until 2 spinning sfx ticks occur (every 6 frames)
    for (let i = 0; i < 12; i++) {
      manager.update(tm, [0, 0], playerPos, [], false);
    }

    const spinCalls = played.filter((c) => c.name === 'sword/spinning');
    assert.equal(spinCalls.length, 2);
    const firstScale = spinCalls[0]!.options?.volumeScale ?? 0;
    const secondScale = spinCalls[1]!.options?.volumeScale ?? 0;
    assert.ok(firstScale < 1 && firstScale > secondScale);

    // Move sword past max distance (750px): spinning sfx should not play
    const countBeforeFar = played.filter((c) => c.name === 'sword/spinning').length;
    manager.thrownSwords[0]!.pos[0] = SWORD_SFX_MAX_DISTANCE + 50;
    for (let i = 0; i < 6; i++) {
      manager.update(tm, [0, 0], playerPos, [], false);
    }
    const countAfterFar = played.filter((c) => c.name === 'sword/spinning').length;
    assert.equal(countAfterFar, countBeforeFar);

    // Move player closer: spinning sfx resumes with higher volume
    playerPos[0] = SWORD_SFX_MAX_DISTANCE;
    for (let i = 0; i < 6; i++) {
      manager.update(tm, [0, 0], playerPos, [], false);
    }
    const finalSpinCalls = played.filter((c) => c.name === 'sword/spinning');
    assert.equal(finalSpinCalls.length, countAfterFar + 1);
    assert.ok((finalSpinCalls.at(-1)!.options?.volumeScale ?? 0) > 0.8);
  });

  void it('scales stone embed sound by distance with a 10% minimum volume floor', () => {
    const tm = new Tilemap(32);
    tm.loadFromData({
      tiles: {
        '1;0': { type: 'grass', variant: 8, loc: [1, 0] },
      },
      off_grid_tiles: [],
    });

    // Near embed
    const nearPlayed: Array<{ name: string; options: PlaySfxOptions | undefined }> = [];
    const nearSword = new SpinningSword([12, 10], false);
    nearSword.playSfx = (name, options) => {
      nearPlayed.push({ name, options });
    };
    nearSword.update(tm, [0, 0], [12, 10]);
    assert.equal(nearPlayed.length, 1);
    assert.equal(nearPlayed[0]!.name, 'sword/strike/stone');
    assert.ok((nearPlayed[0]!.options?.volumeScale ?? 0) > 0.95);

    // Far embed (> 750px away from listener): clamps to 10% floor
    const farPlayed: Array<{ name: string; options: PlaySfxOptions | undefined }> = [];
    const farSword = new SpinningSword([12, 10], false);
    farSword.playSfx = (name, options) => {
      farPlayed.push({ name, options });
    };
    farSword.update(tm, [0, 0], [1000, 10]);
    assert.equal(farPlayed.length, 1);
    assert.equal(farPlayed[0]!.name, 'sword/strike/stone');
    assert.equal(
      farPlayed[0]!.options?.volumeScale,
      SWORD_EMBED_SFX_MIN_VOLUME_SCALE
    );
  });
});
