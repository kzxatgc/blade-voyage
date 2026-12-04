import type {
  MapData,
  OffGridTile,
  Rect,
  TileData,
  TileLocation,
} from '../../shared/types';
import { PHYSICAL_TILES, RENDER_DEPTH } from '../../shared/constants.ts';

export type TileRowOpaqueInsets = {
  left: Int16Array;
  right: Int16Array;
};

export type TileTextureSourceProvider = (key: string) => unknown;

export function computeTileRowOpaqueInsets(
  width: number,
  height: number,
  isOpaque: (x: number, y: number) => boolean
): TileRowOpaqueInsets {
  const left = new Int16Array(height);
  const right = new Int16Array(height);
  for (let y = 0; y < height; y++) {
    let leftInset = -1;
    for (let x = 0; x < width; x++) {
      if (isOpaque(x, y)) {
        leftInset = x;
        break;
      }
    }
    let rightInset = -1;
    for (let x = width - 1; x >= 0; x--) {
      if (isOpaque(x, y)) {
        rightInset = width - 1 - x;
        break;
      }
    }
    left[y] = leftInset;
    right[y] = rightInset;
  }
  return { left, right };
}

export interface TilemapRenderImage {
  setOrigin(x: number, y: number): void;
  setTexture(texture: string): void;
  setDepth?(depth: number): void;
}

export interface TilemapRenderTexture {
  setOrigin(x: number, y: number): void;
  setDepth?(depth: number): void;
  stamp(
    key: string,
    frame?: string | number,
    x?: number,
    y?: number,
    config?: { originX?: number; originY?: number }
  ): void;
  render?(): void;
}

export interface TilemapRenderScene {
  add: {
    image(x: number, y: number, texture: string): TilemapRenderImage;
    renderTexture?(
      x: number,
      y: number,
      width: number,
      height: number
    ): TilemapRenderTexture;
  };
}

export interface AnimationFrameSource {
  img(): string;
}

export interface TilemapAnimation extends AnimationFrameSource {
  indexChanged: boolean;
  update(): void;
}

const NEIGHBOR_SHIFT_LOCS: readonly TileLocation[] = [
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [0, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

const AUTO_TILE_DIRECTIONS: readonly {
  shift: TileLocation;
  bit: number;
}[] = [
  { shift: [-1, 0], bit: 0b0001 },
  { shift: [1, 0], bit: 0b0010 },
  { shift: [0, -1], bit: 0b0100 },
  { shift: [0, 1], bit: 0b1000 },
];

const AUTO_TILE_SETS: Readonly<Record<number, number>> = {
  0b0000: 12,
  0b0001: 11,
  0b0010: 9,
  0b0011: 10,
  0b0100: 15,
  0b0101: 8,
  0b0110: 6,
  0b0111: 7,
  0b1000: 13,
  0b1001: 2,
  0b1010: 0,
  0b1011: 1,
  0b1100: 14,
  0b1101: 5,
  0b1110: 3,
  0b1111: 4,
};

const PLATFORM_ADJUSTMENTS = {
  'palm_tree/front/left': { posOffset: [-30, 0], size: [25, 1] },
  'palm_tree/front/regular': { posOffset: [-7, 0], size: [25, 1] },
  'palm_tree/front/right': { posOffset: [-7, 0], size: [25, 1] },
} as const;

export function createTemporaryPlusMap(): MapData {
  const locations: readonly [TileLocation, number][] = [
    [[8, 5], 9],
    [[9, 5], 10],
    [[10, 5], 4],
    [[11, 5], 10],
    [[12, 5], 11],
    [[10, 3], 13],
    [[10, 4], 14],
    [[10, 6], 14],
    [[10, 7], 15],
  ];
  const tiles: Record<string, TileData> = {};

  locations.forEach(([loc, variant]) => {
    tiles[`${loc[0]};${loc[1]}`] = { type: 'grass', variant, loc };
  });

  return { tiles, off_grid_tiles: [] };
}

export class Tilemap {
  tiles: Record<string, TileData> = {};
  offGridTiles: OffGridTile[] = [];
  readonly tileSize: number;
  private readonly animatedImages: {
    type: string;
    image: TilemapRenderImage;
  }[] = [];
  private textureSourceProvider: TileTextureSourceProvider | undefined;
  private readonly opaqueInsetCache = new Map<string, TileRowOpaqueInsets>();

  constructor(size = 32) {
    this.tileSize = size;
  }

  load(data: MapData) {
    this.loadFromData(data);
  }

  loadFromData(data: MapData) {
    this.tiles = Object.fromEntries(
      Object.entries(data.tiles).map(([location, tile]) => [
        location,
        { ...tile, loc: [...tile.loc] },
      ])
    );
    this.offGridTiles = data.off_grid_tiles.map((tile) => ({
      ...tile,
      pos: [...tile.pos],
    }));
  }

  save(): MapData {
    return {
      tiles: this.tiles,
      off_grid_tiles: this.offGridTiles,
    };
  }

  autoTile() {
    for (const tile of Object.values(this.tiles)) {
      if (tile.type !== 'grass') {
        continue;
      }

      let neighborMask = 0;
      for (const { shift, bit } of AUTO_TILE_DIRECTIONS) {
        const neighborKey = `${tile.loc[0] + shift[0]};${tile.loc[1] + shift[1]}`;
        if (this.tiles[neighborKey]?.type === tile.type) {
          neighborMask |= bit;
        }
      }

      const variant = AUTO_TILE_SETS[neighborMask];
      if (variant !== undefined) {
        tile.variant = variant;
      }
    }
  }

  extract(idPairs: readonly (readonly [string, number])[], keep = true) {
    const matches: TileData[] = [];

    for (const [location, tile] of Object.entries(this.tiles)) {
      if (
        !idPairs.some(
          ([type, variant]) =>
            tile.type === type && tile.variant === variant
        )
      ) {
        continue;
      }

      matches.push({ ...tile });
      if (!keep) {
        delete this.tiles[location];
      }
    }

    return matches;
  }

  tilesAround(pos: TileLocation): TileData[] {
    const loc: TileLocation = [
      Math.floor((pos[0] + 22) / this.tileSize),
      Math.floor((pos[1] + 4) / this.tileSize),
    ];
    const nearbyTiles: TileData[] = [];

    for (const shift of NEIGHBOR_SHIFT_LOCS) {
      const location = `${loc[0] + shift[0]};${loc[1] + shift[1]}`;
      const tile = this.tiles[location];
      if (tile) {
        nearbyTiles.push(tile);
      }
    }

    return nearbyTiles;
  }

  physicalRectsAround(pos: TileLocation): Rect[] {
    return this.tilesAround(pos)
      .filter((tile) => PHYSICAL_TILES.has(tile.type))
      .map((tile) => ({
        x: tile.loc[0] * this.tileSize,
        y: tile.loc[1] * this.tileSize,
        width: this.tileSize,
        height: this.tileSize,
      }));
  }

  setTextureSourceProvider(provider: TileTextureSourceProvider): void {
    this.textureSourceProvider = provider;
    this.opaqueInsetCache.clear();
  }

  getEmbeddedEdgeInset(rect: Rect, hitSide: 'left' | 'right'): number {
    const startY = Math.floor(rect.y);
    const endY = Math.floor(rect.y + rect.height - 1);
    if (endY < startY) {
      return 0;
    }

    const tileCol =
      hitSide === 'right'
        ? Math.floor((rect.x + rect.width) / this.tileSize)
        : Math.floor((rect.x - 1) / this.tileSize);
    const startRow = Math.floor(startY / this.tileSize);
    const endRow = Math.floor(endY / this.tileSize);
    const maxInset = Math.floor(this.tileSize / 2);

    let minInset = Infinity;
    for (let row = startRow; row <= endRow; row++) {
      const tile = this.tiles[`${tileCol};${row}`];
      if (!tile || !PHYSICAL_TILES.has(tile.type)) {
        continue;
      }
      const insets = this.getOrComputeTileInsets(`${tile.type}/${tile.variant}`);
      if (!insets) {
        continue;
      }
      const tileY = row * this.tileSize;
      const localStartY = Math.max(0, startY - tileY);
      const localEndY = Math.min(insets.left.length - 1, endY - tileY);
      const rowInsets = hitSide === 'right' ? insets.left : insets.right;
      for (let localY = localStartY; localY <= localEndY; localY++) {
        const inset = rowInsets[localY] ?? -1;
        if (inset >= 0 && inset < minInset) {
          minInset = inset;
        }
      }
    }

    if (!Number.isFinite(minInset)) {
      return 0;
    }
    return Math.max(0, Math.min(maxInset, minInset));
  }

  private getOrComputeTileInsets(
    textureKey: string
  ): TileRowOpaqueInsets | undefined {
    const cached = this.opaqueInsetCache.get(textureKey);
    if (cached) {
      return cached;
    }
    const source = this.textureSourceProvider?.(textureKey);
    if (
      !(
        typeof HTMLImageElement !== 'undefined' &&
        source instanceof HTMLImageElement
      ) &&
      !(
        typeof HTMLCanvasElement !== 'undefined' &&
        source instanceof HTMLCanvasElement
      )
    ) {
      return undefined;
    }
    const width = source.width;
    const height = source.height;
    if (width <= 0 || height <= 0 || typeof document === 'undefined') {
      return undefined;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }
    ctx.drawImage(source, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    const computed = computeTileRowOpaqueInsets(
      width,
      height,
      (x, y) => (data[(y * width + x) * 4 + 3] ?? 0) > 0
    );
    this.opaqueInsetCache.set(textureKey, computed);
    return computed;
  }

  solidCheck(pos: TileLocation): TileData | undefined {
    const loc: TileLocation = [
      Math.floor(pos[0] / this.tileSize),
      Math.floor(pos[1] / this.tileSize),
    ];
    const tile = this.tiles[`${loc[0]};${loc[1]}`];
    return tile && PHYSICAL_TILES.has(tile.type) ? tile : undefined;
  }

  offGridTilesAround(pos: TileLocation, radius = 40): OffGridTile[] {
    return this.offGridTiles.filter(
      (tile) =>
        Math.abs(tile.pos[0] - pos[0]) <= radius &&
        Math.abs(tile.pos[1] - pos[1]) <= radius
    );
  }

  platformsAround(pos: TileLocation, type: keyof typeof PLATFORM_ADJUSTMENTS): Rect[] {
    const adjustment = PLATFORM_ADJUSTMENTS[type];
    return this.offGridTilesAround(pos)
      .filter((tile) => tile.type === type)
      .map((tile) => ({
        x: tile.pos[0] - adjustment.posOffset[0],
        y: tile.pos[1] - adjustment.posOffset[1],
        width: adjustment.size[0],
        height: adjustment.size[1],
      }));
  }

  frontRender(
    scene: TilemapRenderScene,
    offset: TileLocation = [0, 0],
    animations: Readonly<Record<string, AnimationFrameSource>> = {},
    excludedTileTypes: ReadonlySet<string> = new Set()
  ) {
    const staticTiles: TileData[] = [];
    for (const tile of Object.values(this.tiles)) {
      if (excludedTileTypes.has(tile.type)) {
        continue;
      }

      const animation = animations[tile.type];
      if (!animation && typeof scene.add.renderTexture === 'function') {
        staticTiles.push(tile);
        continue;
      }

      const image = scene.add.image(
        tile.loc[0] * this.tileSize - offset[0],
        tile.loc[1] * this.tileSize - offset[1],
        animation?.img() ?? `${tile.type}/${tile.variant}`
      );
      image.setOrigin(0, 0);
      image.setDepth?.(RENDER_DEPTH.FRONT_TILES);
      if (animation) {
        this.animatedImages.push({ type: tile.type, image });
      }
    }

    if (
      staticTiles.length > 0 &&
      typeof scene.add.renderTexture === 'function'
    ) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const tile of staticTiles) {
        const worldX = tile.loc[0] * this.tileSize - offset[0];
        const worldY = tile.loc[1] * this.tileSize - offset[1];
        minX = Math.min(minX, worldX);
        minY = Math.min(minY, worldY);
        maxX = Math.max(maxX, worldX + this.tileSize);
        maxY = Math.max(maxY, worldY + this.tileSize);
      }
      const rt = scene.add.renderTexture(
        minX,
        minY,
        Math.max(1, maxX - minX),
        Math.max(1, maxY - minY)
      );
      rt.setOrigin(0, 0);
      rt.setDepth?.(RENDER_DEPTH.FRONT_TILES);
      for (const tile of staticTiles) {
        const localX = tile.loc[0] * this.tileSize - offset[0] - minX;
        const localY = tile.loc[1] * this.tileSize - offset[1] - minY;
        rt.stamp(`${tile.type}/${tile.variant}`, undefined, localX, localY, {
          originX: 0,
          originY: 0,
        });
      }
      rt.render?.();
    }

    for (const tile of this.offGridTiles) {
      if (tile.depth !== 'front' || tile.status !== 'animated') {
        continue;
      }

      const animation = animations[tile.type];
      if (!animation) {
        throw new Error(`Missing animation for front tile "${tile.type}".`);
      }

      this.renderAnimatedTile(
        scene,
        tile.type,
        tile.pos,
        offset,
        animation,
        RENDER_DEPTH.FRONT_TILES
      );
    }
  }

  backRender(
    scene: TilemapRenderScene,
    offset: TileLocation = [0, 0],
    animations: Readonly<Record<string, AnimationFrameSource>> = {}
  ) {
    for (const tile of this.offGridTiles) {
      if (tile.depth !== 'back' || tile.status !== 'animated') {
        continue;
      }

      const animation = animations[tile.type];
      if (!animation) {
        throw new Error(`Missing animation for back tile "${tile.type}".`);
      }

      this.renderAnimatedTile(
        scene,
        tile.type,
        tile.pos,
        offset,
        animation,
        RENDER_DEPTH.BACK_TILES
      );
    }
  }

  updateAnimations(animations: Readonly<Record<string, TilemapAnimation>>) {
    const updatedTypes = new Set<string>();
    const updateType = (type: string) => {
      if (updatedTypes.has(type)) {
        return;
      }

      const animation = animations[type];
      if (!animation) {
        throw new Error(`Missing animation for animated tile "${type}".`);
      }

      animation.update();
      updatedTypes.add(type);

      if (animation.indexChanged) {
        for (const entry of this.animatedImages) {
          if (entry.type === type) {
            entry.image.setTexture(animation.img());
          }
        }
      }
    };

    for (const tile of this.offGridTiles) {
      if (tile.status === 'animated') {
        updateType(tile.type);
      }
    }

    for (const tile of Object.values(this.tiles)) {
      if (animations[tile.type]) {
        updateType(tile.type);
      }
    }
  }

  private renderAnimatedTile(
    scene: TilemapRenderScene,
    type: string,
    pos: TileLocation,
    offset: TileLocation,
    animation: AnimationFrameSource,
    depth = 0
  ) {
    const image = scene.add
      .image(pos[0] - offset[0], pos[1] - offset[1], animation.img());
    image.setOrigin(0, 0);
    image.setDepth?.(depth);
    this.animatedImages.push({ type, image });
  }
}
