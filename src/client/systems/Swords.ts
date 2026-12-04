import { PhysicsEntity } from '../entities/PhysicsEntity.ts';
import { RENDER_DEPTH, TICK_RATE } from '../../shared/constants.ts';
import type { EntityPosition, EntityRect, EntitySize } from '../../shared/types.ts';
import type { Tilemap } from './Tilemap.ts';
import { Animation } from '../utils/Animation.ts';
import { Sparks } from './Sparks.ts';
import { getDistanceVolumeScale, type PlaySfxOptions } from './Audio.ts';

const EMBEDDED_SWORD_SINK = 2;
const SWORD_SPAWN_CHANCE = 0.04;
const SWORD_PICKUP_LIFETIME_TICKS = 8 * TICK_RATE;
const SWORD_PICKUP_BLINK_LEAD_TICKS = 2.5 * TICK_RATE;
const SWORD_PICKUP_FAST_BLINK_LEAD_TICKS = TICK_RATE;
export const SWORD_SFX_MAX_DISTANCE = 750;
export const SWORD_EMBED_SFX_MIN_VOLUME_SCALE = 0.1;

export type SwordPickupArrowTransform = {
  x: number;
  y: number;
  scale: number;
  alpha: number;
};

export const getSwordPickupArrowTransform = (
  swordPos: readonly [number, number],
  timeMs: number,
  flip = false
): SwordPickupArrowTransform => {
  const wave = Math.sin(timeMs * 0.008);
  const pulse = 0.5 + 0.5 * wave;
  return {
    x: swordPos[0] + (flip ? 11 : 9),
    y: swordPos[1] - 8 + wave * 1.5,
    scale: 1,
    alpha: 0.9 + 0.1 * pulse,
  };
};

export const getHorizontalThrowShakeOffset = (
  elapsedMs: number,
  durationMs: number,
  amplitude: number,
  direction: 1 | -1
): number => {
  if (
    !Number.isFinite(elapsedMs) ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    elapsedMs <= 0 ||
    elapsedMs >= durationMs
  ) {
    return 0;
  }
  const progress = elapsedMs / durationMs;
  const decay = (1 - progress) * (1 - progress);
  return direction * Math.sin(progress * Math.PI * 3) * amplitude * decay;
};

export interface SwordEnemyTarget {
  enemyType: string;
  dead: boolean;
  attackTimer: number;
  pos: EntityPosition;
  rect(): EntityRect;
  takeDamage(amount: number): boolean;
}

export type SwordSpawnObstacleProvider = () => readonly EntityRect[];

const intersectsRect = (first: EntityRect, second: EntityRect): boolean =>
  first.x < second.x + second.width &&
  first.x + first.width > second.x &&
  first.y < second.y + second.height &&
  first.y + first.height > second.y;

const getPossibleSpawnBounds = (
  pos: readonly [number, number],
  tileSize: number
): EntityRect[] => {
  const x = pos[0] + tileSize * 0.1;
  const width = tileSize * 0.2 + 20;
  return [
    { x, y: pos[1] - 60, width, height: 20 },
    { x, y: pos[1] - 20, width, height: 20 },
  ];
};

export type SwordHitResult =
  | {
      type: 'hit';
      enemy: SwordEnemyTarget;
      sword: SpinningSword;
      damage: number;
    }
  | { type: 'deflection'; enemy: SwordEnemyTarget; sword: SpinningSword };

export interface SwordRenderImage {
  setOrigin(x: number, y: number): void;
  setPosition(x: number, y: number): void;
  setTexture(texture: string): void;
  setAngle?(angle: number): void;
  setRotation?(rotation: number): void;
  setFlipX?(flip: boolean): void;
  setFlipY?(flip: boolean): void;
  setVisible?(visible: boolean): void;
  setDepth?(depth: number): void;
  setAlpha?(alpha: number): void;
  destroy(): void;
}

export interface SwordRenderScene {
  add: {
    image(x: number, y: number, texture: string): SwordRenderImage;
  };
}

export class Sword extends PhysicsEntity {
  timer = 0;
  landed = false;
  override flip: boolean;
  sparksEffect: Sparks[] | undefined;
  private image: SwordRenderImage | null = null;
  private imageTexture: string | null = null;

  constructor(
    pos: EntityPosition,
    size: EntitySize = [20, 20],
    animations?: Readonly<Record<string, Animation>>,
    sparksEffect?: Sparks[],
    flip = false
  ) {
    super(
      'sword',
      pos,
      size,
      animations ?? {
        'sword/idle': new Animation('sword/idle', 8, 6),
        'sword/fall': new Animation('sword/fall', 1, 6),
      }
    );
    this.timer = 0;
    this.landed = false;
    this.flip = flip;
    this.sparksEffect = sparksEffect;
    this.setAction('fall');
  }

  override update(
    tilemap: Pick<Tilemap, 'physicalRectsAround' | 'platformsAround'> &
      Partial<Pick<Tilemap, 'getEmbeddedEdgeInset'>>,
    movement: EntityPosition = [0, 0]
  ) {
    super.update(tilemap, movement);

    if (!this.landed) {
      this.velocity[1] = Math.min(3.5, this.velocity[1] + 0.2);
    }

    if (this.collision.bottom) {
      if (!this.landed) {
        this.landed = true;
        this.velocity[1] = 0;
        this.sparksEffect?.push(
          new Sparks(
            [this.pos[0] + 10, this.pos[1] + 15],
            false,
            2.0,
            20,
            [255, 235, 170],
            'up',
            'diamond',
            [2, 2]
          )
        );
      }
    }

    if (!this.landed) {
      this.animation?.update();
    }
    this.timer += 1;
  }

  isBlinking(): boolean {
    if (
      this.timer >=
      SWORD_PICKUP_LIFETIME_TICKS - SWORD_PICKUP_BLINK_LEAD_TICKS
    ) {
      const blinkRate =
        this.timer >=
        SWORD_PICKUP_LIFETIME_TICKS - SWORD_PICKUP_FAST_BLINK_LEAD_TICKS
          ? 7
          : 12;
      return Math.floor(this.timer / blinkRate) % 2 === 0;
    }
    return false;
  }

  get isBlinkHidden(): boolean {
    return this.isBlinking();
  }

  get isVisible(): boolean {
    return !this.isBlinking();
  }

  render(
    scene: SwordRenderScene,
    offset: readonly [number, number] = [0, 0]
  ) {
    if (this.isBlinking()) {
      if (this.image) {
        this.image.setVisible?.(false);
      }
      return;
    }

    const texture = this.animation?.img() ?? 'sword/idle/0';
    const targetDepth = this.landed
      ? RENDER_DEPTH.EMBEDDED_SWORD
      : RENDER_DEPTH.ENTITIES;
    const renderX = this.pos[0] - offset[0] + 10;
    const renderY =
      this.pos[1] -
      offset[1] +
      10 +
      (this.landed ? EMBEDDED_SWORD_SINK : 0);
    if (!this.image) {
      this.image = scene.add.image(renderX, renderY, texture);
      this.image.setOrigin(0.5, 0.5);
      this.image.setAngle?.(90);
      this.image.setFlipY?.(this.flip);
      this.image.setDepth?.(targetDepth);
      this.imageTexture = texture;
    } else {
      if (this.imageTexture !== texture) {
        this.image.setTexture(texture);
        this.imageTexture = texture;
      }
      this.image.setPosition(renderX, renderY);
      this.image.setFlipY?.(this.flip);
      this.image.setDepth?.(targetDepth);
      this.image.setVisible?.(true);
    }
  }

  destroy() {
    this.image?.destroy();
    this.image = null;
  }
}

export class SpinningSword extends PhysicsEntity {
  timer = 0;
  sparksTriggered = false;
  spinningSfxIndex = 0;
  /** Frames remaining where the sword cannot be deflected again (prevents rapid-fire kicks). */
  deflectionCooldown = 0;
  sparksEffect: Sparks[] | undefined;
  private readonly random: () => number;
  private image: SwordRenderImage | null = null;
  private imageTexture: string | null = null;

  constructor(
    pos: EntityPosition,
    flip: boolean,
    size: EntitySize = [19, 5],
    animations?: Readonly<Record<string, Animation>>,
    sparksEffect?: Sparks[],
    random: () => number = Math.random
  ) {
    super(
      'sword',
      pos,
      size,
      animations ?? {
        'sword/idle': new Animation('sword/spinning', 4, 6),
        'sword/spinning': new Animation('sword/spinning', 4, 6),
        'sword/embedded': new Animation('sword/embedded', 4, 4, false),
      }
    );
    this.flip = flip;
    this.timer = 0;
    this.sparksEffect = sparksEffect;
    this.random = random;
    this.setAction('spinning');
    this.velocity[0] = this.flip ? -4 : 4;
    this.velocity[1] = 0;
  }

  get indexChanged(): boolean {
    return this.animation?.indexChanged ?? false;
  }

  override update(
    tilemap: Pick<Tilemap, 'physicalRectsAround' | 'platformsAround'> &
      Partial<Pick<Tilemap, 'getEmbeddedEdgeInset'>>,
    movement: EntityPosition = [0, 0],
    listenerPos?: readonly [number, number]
  ) {
    if (this.deflectionCooldown > 0) {
      this.deflectionCooldown -= 1;
    }

    if (this.action === 'spinning') {
      this.velocity[0] = this.flip ? -4 : 4;
      this.velocity[1] = 0;
    } else {
      this.velocity[0] = 0;
      this.velocity[1] = 0;
    }

    super.update(tilemap, movement);

    if (this.action === 'spinning') {
      this.velocity[0] = this.flip ? -4 : 4;
      this.velocity[1] = 0;
    } else {
      this.velocity[0] = 0;
      this.velocity[1] = 0;
    }

    if (this.collision.right || this.collision.left) {
      if (this.action !== 'embedded') {
        const hitSide = this.collision.right ? 'right' : 'left';
        const inset = tilemap.getEmbeddedEdgeInset?.(this.rect(), hitSide) ?? 0;
        if (inset > 0) {
          this.pos[0] += this.collision.right ? inset : -inset;
        }
      }
      this.setAction('embedded');
      this.velocity[0] = 0;
      this.velocity[1] = 0;

      if (!this.sparksTriggered) {
        const volumeScale = getDistanceVolumeScale(
          this.pos,
          listenerPos,
          SWORD_SFX_MAX_DISTANCE,
          SWORD_EMBED_SFX_MIN_VOLUME_SCALE
        );
        this.playSfx?.('sword/strike/stone', { volumeScale });
        const sparkPos: [number, number] = [
          this.pos[0] + (this.flip ? 0 : 12),
          this.pos[1],
        ];
        const sparkSpeed = this.random() * 1 + 2;
        const spark = new Sparks(
          sparkPos,
          this.flip,
          sparkSpeed,
          16,
          [140, 140, 160],
          Math.PI * 0.75,
          'diamond'
        );
        this.sparksEffect?.push(spark);
        this.sparksTriggered = true;
      }
    }

    this.animation?.update();
    this.timer += 1;
  }

  isBlinking(): boolean {
    return false;
  }

  get isBlinkHidden(): boolean {
    return this.isBlinking();
  }

  get isVisible(): boolean {
    return !this.isBlinking();
  }

  get fadeAlpha(): number | null {
    if (this.action !== 'embedded' || this.timer < 1140) {
      return null;
    }
    const remaining = Math.max(0, 1200 - this.timer);
    const fadeFrames = 60;
    return Math.max(0, Math.min(1, remaining / fadeFrames));
  }

  render(
    scene: SwordRenderScene,
    offset: readonly [number, number] = [0, 0]
  ) {
    const texture =
      this.animation?.img() ??
      (this.action === 'embedded' ? 'sword/embedded/0' : 'sword/spinning/0');
    const renderX = this.pos[0] - offset[0] + (this.flip ? -8 : 7);
    const renderY = this.pos[1] - offset[1] - 10;
    const targetDepth =
      this.action === 'embedded'
        ? RENDER_DEPTH.EMBEDDED_SWORD
        : RENDER_DEPTH.ENTITIES;

    if (!this.image) {
      this.image = scene.add.image(renderX, renderY, texture);
      this.image.setOrigin(0, 0);
      this.image.setFlipX?.(this.flip);
      this.image.setDepth?.(targetDepth);
      this.image.setVisible?.(true);
      this.image.setAlpha?.(this.fadeAlpha ?? 1);
      this.imageTexture = texture;
    } else {
      if (this.imageTexture !== texture) {
        this.image.setTexture(texture);
        this.imageTexture = texture;
      }
      this.image.setPosition(renderX, renderY);
      this.image.setFlipX?.(this.flip);
      this.image.setDepth?.(targetDepth);
      this.image.setVisible?.(true);
      this.image.setAlpha?.(this.fadeAlpha ?? 1);
    }
  }

  destroy() {
    this.image?.destroy();
    this.image = null;
  }
}

export class Swords {
  swords: Sword[] = [];
  thrownSwords: SpinningSword[] = [];
  offset: readonly [number, number];
  sparksEffect: Sparks[] | undefined;
  playSfx?: ((name: string, options?: PlaySfxOptions) => void) | undefined;
  horizontalTileRangeLeft = 7.5;
  horizontalTileRangeRight = 6.5;
  verticalTileRangeTop = 2.5;
  verticalTileRangeBottom = 3.5;
  private validSpawnPos: readonly [number, number][] | null = null;
  private readonly random: () => number;

  get horizontalTileRange(): number {
    return Math.max(this.horizontalTileRangeLeft, this.horizontalTileRangeRight);
  }

  set horizontalTileRange(val: number) {
    this.horizontalTileRangeLeft = val;
    this.horizontalTileRangeRight = val;
  }

  constructor(
    offset: readonly [number, number] = [0, 0],
    random: () => number = Math.random,
    sparksEffect?: Sparks[]
  ) {
    this.offset = offset;
    this.random = random;
    this.sparksEffect = sparksEffect;
  }

  getValidSpawnPositions(
    tilemap: Tilemap
  ): readonly (readonly [number, number])[] {
    if (this.validSpawnPos === null) {
      const surfaceVariants = [0, 1, 2, 9, 10, 11, 12, 13].map(
        (v) => ['grass', v] as const
      );
      this.validSpawnPos = tilemap
        .extract(surfaceVariants, true)
        .map((tile) => [
          tile.loc[0] * tilemap.tileSize,
          tile.loc[1] * tilemap.tileSize,
        ]);
    }
    return this.validSpawnPos;
  }

  getBlockedSpawnAreas(
    tilemap: Tilemap,
    playerPos?: readonly [number, number],
    enemies: readonly SwordEnemyTarget[] = [],
    additionalObstacles?: SwordSpawnObstacleProvider
  ): readonly EntityRect[] {
    return this.getSpawnPositionData(
      tilemap,
      playerPos,
      enemies,
      additionalObstacles
    ).blockedAreas;
  }

  spawnSword(
    tilemap: Tilemap,
    playerPos?: readonly [number, number],
    enemies: readonly SwordEnemyTarget[] = [],
    additionalObstacles?: SwordSpawnObstacleProvider
  ): Sword | null {
    if (this.getValidSpawnPositions(tilemap).length === 0) {
      return null;
    }

    if (!(this.random() < SWORD_SPAWN_CHANCE && this.swords.length < 5)) {
      return null;
    }

    const { availablePos } = this.getSpawnPositionData(
      tilemap,
      playerPos,
      enemies,
      additionalObstacles
    );

    if (availablePos.length === 0) {
      return null;
    }

    const tileSize = tilemap.tileSize;
    const selectedIndex = Math.floor(this.random() * availablePos.length);
    const posSelected = availablePos[selectedIndex];
    if (!posSelected) {
      return null;
    }
    const renderPos: [number, number] = [
      posSelected[0] + tileSize * (this.random() * 0.2 + 0.1),
      posSelected[1] - 60,
    ];

    const sword = new Sword(
      renderPos,
      undefined,
      undefined,
      this.sparksEffect,
      this.random() < 0.5
    );
    this.swords.push(sword);

    // 360-degree celestial starburst: bright white core + golden outer shimmer
    const centerSpawn: [number, number] = [
      renderPos[0] + 10,
      renderPos[1] + 10,
    ];
    this.sparksEffect?.push(
      new Sparks(
        centerSpawn,
        false,
        2.8,
        22,
        [255, 255, 255],
        'burst',
        'diamond',
        [3, 3]
      )
    );
    this.sparksEffect?.push(
      new Sparks(
        centerSpawn,
        false,
        1.8,
        13,
        [255, 215, 0],
        'burst',
        'diamond',
        [2, 2]
      )
    );

    return sword;
  }

  private getSpawnPositionData(
    tilemap: Tilemap,
    playerPos?: readonly [number, number],
    enemies: readonly SwordEnemyTarget[] = [],
    additionalObstacles?: SwordSpawnObstacleProvider
  ): { availablePos: readonly (readonly [number, number])[]; blockedAreas: EntityRect[] } {
    const tileSize = tilemap.tileSize;
    const validPositions = this.getValidSpawnPositions(tilemap);
    let filteredPositions = validPositions;

    if (playerPos) {
      const playerX = playerPos[0];
      const playerY = playerPos[1];
      const playerCx = playerX + 32;
      const maxHDistLeft = this.horizontalTileRangeLeft * tileSize;
      const maxHDistRight = this.horizontalTileRangeRight * tileSize;
      const maxVTop = this.verticalTileRangeTop * tileSize;
      const maxVBottom = this.verticalTileRangeBottom * tileSize;

      filteredPositions = validPositions.filter((pos) => {
        const hDist = pos[0] - playerCx;
        const hValid = hDist >= -maxHDistLeft && hDist <= maxHDistRight;
        const vValid =
          playerY - maxVTop <= pos[1] && pos[1] <= playerY + maxVBottom;
        return hValid && vValid;
      });
    }

    const occupiedRects = [
      ...enemies.map((enemy) => enemy.rect()),
      ...(additionalObstacles?.() ?? []),
      ...this.swords.map((sword) => sword.rect()),
    ];
    const blockedAreas: EntityRect[] = [];
    const availablePos = filteredPositions.filter((pos) => {
      const spawnBounds = getPossibleSpawnBounds(pos, tileSize);
      const blockedBounds = spawnBounds.filter((bounds) =>
        occupiedRects.some((obstacle) => intersectsRect(bounds, obstacle))
      );
      if (blockedBounds.length > 0) {
        blockedAreas.push(...blockedBounds);
        return false;
      }

      return true;
    });

    return { availablePos, blockedAreas };
  }

  throwSword(pos: EntityPosition, flip: boolean): SpinningSword {
    const sword = new SpinningSword(
      pos,
      flip,
      [19, 5],
      undefined,
      this.sparksEffect,
      this.random
    );
    sword.playSfx = this.playSfx;
    this.thrownSwords.push(sword);
    return sword;
  }

  update(
    tilemap: Tilemap,
    movement: EntityPosition = [0, 0],
    playerPos?: readonly [number, number],
    enemies?: readonly SwordEnemyTarget[],
    allowRandomSpawn = true,
    additionalSpawnObstacles?: SwordSpawnObstacleProvider
  ): SwordHitResult[] {
    if (allowRandomSpawn) {
      this.spawnSword(tilemap, playerPos, enemies, additionalSpawnObstacles);
    }

    this.swords = this.swords.filter((sword) => {
      if (sword.timer >= SWORD_PICKUP_LIFETIME_TICKS) {
        sword.destroy();
        return false;
      }
      return true;
    });

    for (const sword of this.swords) {
      sword.update(tilemap, movement);
    }

    const hitResults: SwordHitResult[] = [];

    this.thrownSwords = this.thrownSwords.filter((sword) => {
      sword.update(tilemap, movement, playerPos);

      if (sword.action === 'spinning') {
        if (sword.indexChanged) {
          const volumeScale = getDistanceVolumeScale(
            sword.pos,
            playerPos,
            SWORD_SFX_MAX_DISTANCE
          );
          if (volumeScale > 0) {
            sword.playSfx?.('sword/spinning', {
              sequenceIndex: sword.spinningSfxIndex,
              volumeScale,
            });
          }
          sword.spinningSfxIndex += 1;
        }
      }

      if (sword.action === 'spinning' && enemies) {
        const sRect = sword.rect();
        for (const enemy of enemies) {
          if (enemy.dead) {
            continue;
          }
          const eRect = enemy.rect();
          const collides =
            sRect.x < eRect.x + eRect.width &&
            sRect.x + sRect.width > eRect.x &&
            sRect.y < eRect.y + eRect.height &&
            sRect.y + sRect.height > eRect.y;

          if (collides) {
            if (enemy.attackTimer > 0 && enemy.enemyType === 'pink_star') {
              // Deflection: only once per collision event (cooldown prevents rapid-fire)
              if (sword.deflectionCooldown > 0) {
                continue;
              }
              sword.flip = !sword.flip;
              sword.velocity[0] = sword.flip ? -7 : 7;
              sword.pos[0] += sword.flip ? -2 : 2;
              sword.deflectionCooldown = 20; // ~0.33s at 60fps — enough to clear the hitbox
              hitResults.push({ type: 'deflection', enemy, sword });
            } else {
              const damage = 35;
              enemy.takeDamage(damage);
              hitResults.push({ type: 'hit', enemy, sword, damage });
              sword.destroy();
              return false;
            }
          }
        }
      }

      if (sword.timer >= 1200) {
        sword.destroy();
        return false;
      }
      return true;
    });

    return hitResults;
  }

  removeSword(sword: Sword): boolean {
    const index = this.swords.indexOf(sword);
    if (index !== -1) {
      sword.destroy();
      this.swords.splice(index, 1);
      return true;
    }
    return false;
  }

  render(
    scene: SwordRenderScene,
    offset: readonly [number, number] = this.offset
  ) {
    for (const sword of this.swords) {
      sword.render(scene, offset);
    }
    for (const sword of this.thrownSwords) {
      sword.render(scene, offset);
    }
  }

  destroy() {
    for (const sword of this.swords) {
      sword.destroy();
    }
    this.swords = [];
    for (const sword of this.thrownSwords) {
      sword.destroy();
    }
    this.thrownSwords = [];
  }
}


