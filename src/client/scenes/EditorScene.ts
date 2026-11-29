import * as Phaser from 'phaser';
import { TILE_SIZE } from '../../shared/constants';
import type { MapData, OffGridTile, TileLocation } from '../../shared/types';
import { countEnemySpawners } from '../utils/countEnemySpawners';
import { MapGallery } from '../systems/MapGallery';
import { Tilemap } from '../systems/Tilemap';

export const EDITOR_SCENE_KEY = 'EditorScene';

export class EditorScene extends Phaser.Scene {
  private readonly tileCategories = [
    { name: 'grass', types: ['grass'] },
    {
      name: 'palm_tree',
      types: [
        'palm_tree/front/regular',
        'palm_tree/front/left',
        'palm_tree/front/right',
        'palm_tree/back/regular',
        'palm_tree/back/left',
        'palm_tree/back/right',
      ],
    },
    { name: 'spawner', types: ['spawner'] },
    { name: 'cannon', types: ['cannon'] },
  ] as const;
  private readonly spawnerIconBounds = [
    { x: 20, y: 4, width: 24, height: 28 },
    { x: 3, y: 4, width: 27, height: 25 },
    { x: 17, y: 4, width: 40, height: 25 },
    { x: 6, y: 7, width: 23, height: 21 },
  ] as const;
  private readonly tilemap = new Tilemap();
  private currentMapFilename: string | undefined;
  private depthToggleKey: Phaser.Input.Keyboard.Key | undefined;
  private gridToggleKey: Phaser.Input.Keyboard.Key | undefined;
  private shiftKey: Phaser.Input.Keyboard.Key | undefined;
  private ctrlKey: Phaser.Input.Keyboard.Key | undefined;
  private autoTileKey: Phaser.Input.Keyboard.Key | undefined;
  private gridGraphics?: Phaser.GameObjects.Graphics;
  private tileObjects?: Phaser.GameObjects.Container;
  private editorActionButtons: Phaser.GameObjects.Rectangle[] = [];
  private ignorePointerDrag = false;
  private onGrid = true;
  private selectedDepth: 'front' | 'back' = 'front';
  private zoom = 1;
  private zoomVelocity = 0;
  private isPanning = false;
  private panStartMouse: TileLocation | undefined;
  private panStartScroll: TileLocation | undefined;
  private tileGroup = 0;
  private subTypeIndex = 0;
  private tileVariant = 0;
  private selectedTileType = 'grass';
  private selectedTileStatus: 'static' | 'animated' = 'static';
  private lastOffGridPos: TileLocation | undefined;
  private tileIcon?: Phaser.GameObjects.Image;
  private tilePreview?: Phaser.GameObjects.Image;
  private statusText?: Phaser.GameObjects.Text;
  private enemyCountText?: Phaser.GameObjects.Text;
  private actionStatusText?: Phaser.GameObjects.Text;
  private zoomText?: Phaser.GameObjects.Text;
  private helpButton?: Phaser.GameObjects.Rectangle;
  private mapGallery: MapGallery | undefined;

  constructor() {
    super(EDITOR_SCENE_KEY);
  }

  preload() {
    // Load all editor textures in one pass so create() can run before scene updates.
    this.load.maxParallelDownloads = 64;
    this.load.setPath('../assets');

    for (let variant = 0; variant < 16; variant++) {
      const fileName = `${String(variant).padStart(2, '0')}.png`;
      this.load.image(`grass/${variant}`, `img/map/grass/${fileName}`);
    }

    for (const depth of ['front', 'back']) {
      for (const variant of ['left', 'regular', 'right']) {
        for (let frame = 0; frame < 4; frame++) {
          this.load.image(
            `palm_tree/${depth}/${variant}/${frame}`,
            `img/map/palm_tree/${depth}/${variant}/${frame}.png`
          );
        }
      }
    }

    for (let variant = 0; variant < 4; variant++) {
      this.load.image(`spawner/${variant}`, `img/map/spawner/${variant}.png`);
    }

    for (let variant = 0; variant < 2; variant++) {
      this.load.image(`cannon/${variant}`, 'img/map/cannon/idle/0.png');
    }
  }

  create() {
    const camera = this.cameras.main;
    camera.setBackgroundColor('#ffffff');
    camera.setZoom(this.zoom);
    camera.setScroll(
      -camera.width / 2 + camera.width / (2 * this.zoom),
      -camera.height / 2 + camera.height / (2 * this.zoom)
    );
    this.input.mouse?.disableContextMenu();
    const gridGraphics = this.add.graphics().setDepth(10);
    this.gridGraphics = gridGraphics;
    const tileObjects = this.add.container().setDepth(0);
    this.tileObjects = tileObjects;
    const tilePreview = this.add
      .image(0, 0, 'grass/0')
      .setOrigin(0, 0)
      .setDepth(20);
    this.tilePreview = tilePreview;

    const hudPanel = this.add
      .rectangle(4, 4, 360, 76, 0xffffff, 0.95)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(100)
      .setStrokeStyle(1, 0x333333, 0.5);
    const tileIcon = this.add
      .image(10, 6, 'grass/0')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(101);
    this.tileIcon = tileIcon;
    const statusText = this.add
      .text(68, 7, '', {
        color: '#111827',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(101);
    this.statusText = statusText;
    this.updateTileIcon();

    const enemyCountText = this.add
      .text(68, 55, 'Enemies: 0', {
        color: '#111827',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(101);
    this.enemyCountText = enemyCountText;

    const createActionButton = (
      icon: 'new' | 'save' | 'saveAs' | 'open',
      label: string,
      x: number,
      color: number,
      action: () => void,
      minimumWidth: number
    ) => {
      const labelText = this.add
        .text(x + 40, 29, label, {
          color: '#ffffff',
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
        })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(102);
      const buttonWidth = Math.max(
        minimumWidth,
        Math.ceil(labelText.width + 52)
      );
      const background = this.add
        .rectangle(x, 10, buttonWidth, 38, color, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(101)
        .setInteractive({ useHandCursor: true });
      const iconGraphics = this.add.graphics().setScrollFactor(0).setDepth(102);
      iconGraphics.lineStyle(2, 0xffffff, 1);
      if (icon === 'new') {
        iconGraphics.lineBetween(x + 10, 18, x + 24, 18);
        iconGraphics.lineBetween(x + 24, 18, x + 24, 28);
        iconGraphics.lineBetween(x + 24, 28, x + 18, 28);
        iconGraphics.lineBetween(x + 18, 28, x + 18, 38);
        iconGraphics.lineBetween(x + 18, 38, x + 10, 38);
        iconGraphics.lineBetween(x + 10, 38, x + 10, 18);
        iconGraphics.lineBetween(x + 13, 23, x + 21, 23);
        iconGraphics.lineBetween(x + 13, 26, x + 21, 26);
        iconGraphics.lineBetween(x + 29, 30, x + 29, 40);
        iconGraphics.lineBetween(x + 24, 35, x + 34, 35);
      } else if (icon === 'save' || icon === 'saveAs') {
        iconGraphics.lineBetween(x + 10, 18, x + 27, 18);
        iconGraphics.lineBetween(x + 27, 18, x + 30, 21);
        iconGraphics.lineBetween(x + 30, 21, x + 30, 38);
        iconGraphics.lineBetween(x + 30, 38, x + 10, 38);
        iconGraphics.lineBetween(x + 10, 38, x + 10, 18);
        iconGraphics.lineBetween(x + 15, 18, x + 15, 25);
        iconGraphics.lineBetween(x + 15, 25, x + 25, 25);
        iconGraphics.lineBetween(x + 25, 25, x + 25, 18);
        iconGraphics.lineBetween(x + 15, 29, x + 25, 29);
        iconGraphics.lineBetween(x + 25, 29, x + 25, 37);
        iconGraphics.lineBetween(x + 25, 37, x + 15, 37);
        iconGraphics.lineBetween(x + 15, 37, x + 15, 29);
        if (icon === 'saveAs') {
          iconGraphics.lineBetween(x + 25, 17, x + 31, 11);
          iconGraphics.lineBetween(x + 31, 11, x + 35, 15);
          iconGraphics.lineBetween(x + 35, 15, x + 29, 21);
          iconGraphics.lineBetween(x + 29, 21, x + 25, 17);
          iconGraphics.lineBetween(x + 26, 19, x + 23, 22);
        }
      } else if (icon === 'open') {
        iconGraphics.lineBetween(x + 9, 23, x + 17, 23);
        iconGraphics.lineBetween(x + 17, 23, x + 20, 27);
        iconGraphics.lineBetween(x + 20, 27, x + 31, 27);
        iconGraphics.lineBetween(x + 31, 27, x + 27, 38);
        iconGraphics.lineBetween(x + 27, 38, x + 10, 38);
        iconGraphics.lineBetween(x + 10, 38, x + 9, 23);
        iconGraphics.lineBetween(x + 13, 20, x + 24, 20);
        iconGraphics.lineBetween(x + 24, 20, x + 29, 25);
        iconGraphics.lineBetween(x + 29, 25, x + 26, 25);
      }
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (pointer.leftButtonDown()) {
          action();
        }
      });

      return { background, iconGraphics, labelText, width: buttonWidth };
    };
    const actionButtonGap = 8;
    let actionButtonX = 385;
    const newButton = createActionButton(
      'new',
      'New',
      actionButtonX,
      0x475569,
      () => this.newMap(),
      72
    );
    actionButtonX += newButton.width + actionButtonGap;
    const saveButton = createActionButton(
      'save',
      'Save',
      actionButtonX,
      0x15803d,
      () => {
        void this.saveMap();
      },
      72
    );
    actionButtonX += saveButton.width + actionButtonGap;
    const saveAsButton = createActionButton(
      'saveAs',
      'Save As',
      actionButtonX,
      0x2563eb,
      () => {
        void this.saveMapAs();
      },
      92
    );
    actionButtonX += saveAsButton.width + actionButtonGap;
    const browseButton = createActionButton(
      'open',
      'Browse',
      actionButtonX,
      0x0f766e,
      () => {
        void this.mapGallery?.open();
      },
      92
    );
    actionButtonX += browseButton.width + actionButtonGap;
    const actionButtons = [newButton, saveButton, saveAsButton, browseButton];
    const galleryRoot = document.getElementById('map-gallery');
    if (!galleryRoot) {
      throw new Error('Map gallery element is missing from the editor page.');
    }
    this.mapGallery = new MapGallery({
      root: galleryRoot,
      returnFocus: this.game.canvas,
      createPreview: (data) => this.createMapThumbnail(data),
      onSelect: (filename, data) => {
        this.tilemap.loadFromData(data);
        this.currentMapFilename = filename;
        this.lastOffGridPos = undefined;
        this.renderTilemap();
        this.setActionStatus(`Loaded: ${filename}`, '#166534');
      },
    });
    this.events.once('shutdown', () => {
      this.mapGallery?.destroy();
      this.mapGallery = undefined;
    });
    this.editorActionButtons = actionButtons.map(
      ({ background }) => background
    );
    const actionStatusText = this.add
      .text(actionButtonX + 4, 20, '', {
        color: '#166534',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(101);
    this.actionStatusText = actionStatusText;

    const zoomPanel = this.add
      .rectangle(1086, 10, 132, 38, 0xffffff, 0.95)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(100)
      .setStrokeStyle(1, 0x333333, 0.5);
    const zoomText = this.add
      .text(1097, 18, `Zoom: ${this.getZoomLabel()}`, {
        color: '#111827',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(101);
    this.zoomText = zoomText;

    const helpButton = this.add
      .rectangle(1230, 10, 38, 38, 0x1f2937, 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(101)
      .setInteractive({ useHandCursor: true });
    this.helpButton = helpButton;
    const helpLabel = this.add
      .text(1249, 29, '?', {
        color: '#ffffff',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(102);
    const helpPanel = this.add
      .rectangle(790, 58, 478, 260, 0x1f2937, 0.98)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(102)
      .setStrokeStyle(1, 0x64748b, 1)
      .setVisible(false);
    const helpTitle = this.add
      .text(806, 69, 'Editor controls', {
        color: '#ffffff',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(103)
      .setVisible(false);
    const helpText = this.add
      .text(
        806,
        94,
        [
          'Left click / drag: Place selected tile',
          'Right click: Delete tile',
          'Wheel: Cycle subtype or variant',
          'Shift + wheel: Switch tile category',
          'Middle mouse drag: Pan the view',
          'Ctrl + wheel: Zoom (0.50x-3.00x)',
          'G: Toggle grid snapping',
          'B: Toggle front/back depth',
          'Space: Auto-tile grass',
          'New: Clear the map (confirmation if populated)',
          'Save: Choose a name for the map',
          'Open: Load a map by filename',
        ].join('\n'),
        {
          color: '#f9fafb',
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: '14px',
        }
      )
      .setScrollFactor(0)
      .setDepth(103)
      .setVisible(false);
    const showHelp = () => {
      helpPanel.setVisible(true);
      helpTitle.setVisible(true);
      helpText.setVisible(true);
    };
    const hideHelp = () => {
      helpPanel.setVisible(false);
      helpTitle.setVisible(false);
      helpText.setVisible(false);
    };
    helpButton.on('pointerover', showHelp);
    helpButton.on('pointerout', hideHelp);

    const hudCamera = this.cameras.add(0, 0, camera.width, camera.height);
    hudCamera.ignore([gridGraphics, tileObjects, tilePreview]);
    camera.ignore([
      hudPanel,
      tileIcon,
      statusText,
      enemyCountText,
      ...actionButtons.flatMap(({ background, iconGraphics }) => [
        background,
        iconGraphics,
      ]),
      ...actionButtons.map(({ labelText }) => labelText),
      actionStatusText,
      zoomPanel,
      zoomText,
      helpButton,
      helpLabel,
      helpPanel,
      helpTitle,
      helpText,
    ]);

    this.gridToggleKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.G
    );
    this.depthToggleKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.B
    );
    this.shiftKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.SHIFT
    );
    this.ctrlKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.CTRL
    );
    this.autoTileKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.SPACE
    );
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);
    this.input.on('wheel', this.handleWheel, this);

    this.renderTilemap();
    this.updateStatusText();
  }

  override update() {
    let statusChanged = false;
    if (
      this.gridToggleKey &&
      Phaser.Input.Keyboard.JustDown(this.gridToggleKey)
    ) {
      this.onGrid = !this.onGrid;
      statusChanged = true;
    }
    if (
      this.depthToggleKey &&
      Phaser.Input.Keyboard.JustDown(this.depthToggleKey)
    ) {
      this.selectedDepth = this.selectedDepth === 'front' ? 'back' : 'front';
      statusChanged = true;
    }
    if (this.autoTileKey && Phaser.Input.Keyboard.JustDown(this.autoTileKey)) {
      this.triggerAutoTile();
    }
    if (statusChanged) {
      this.updateStatusText();
    }

    this.updateZoom();
    this.drawGrid();

    const pointer = this.input.activePointer;
    const camera = this.cameras.main;
    const worldX =
      camera.scrollX +
      camera.width / 2 +
      (pointer.x - camera.width / 2) / camera.zoom;
    const worldY =
      camera.scrollY +
      camera.height / 2 +
      (pointer.y - camera.height / 2) / camera.zoom;
    const tileX = Math.floor(worldX / TILE_SIZE);
    const tileY = Math.floor(worldY / TILE_SIZE);
    const previewFrame = this.textures.getFrame(this.getSelectedTextureKey());
    const gridOnly = this.selectedTileType === 'cannon';
    const snapToGrid = this.onGrid || gridOnly;
    const horizontalOffset = gridOnly
      ? (TILE_SIZE - previewFrame.width) / 2
      : 0;
    const groundOffset = gridOnly
      ? Math.max(0, TILE_SIZE - previewFrame.height)
      : 0;

    this.tilePreview
      ?.setPosition(
        snapToGrid
          ? tileX * TILE_SIZE + horizontalOffset
          : worldX - previewFrame.width,
        snapToGrid
          ? tileY * TILE_SIZE + groundOffset
          : worldY - previewFrame.height
      )
      .setAlpha(this.getSelectedDepth() === 'back' ? 0.3 : 0.55);
    this.tileIcon?.setAlpha(this.getSelectedDepth() === 'back' ? 0.35 : 1);
  }

  private drawGrid() {
    const graphics = this.gridGraphics;
    if (!graphics) {
      return;
    }

    graphics.clear();
    if (!this.onGrid) {
      return;
    }

    const camera = this.cameras.main;
    const leftWorld =
      camera.scrollX + camera.width / 2 - camera.width / (2 * camera.zoom);
    const topWorld =
      camera.scrollY + camera.height / 2 - camera.height / (2 * camera.zoom);
    const left = Math.floor(leftWorld / TILE_SIZE) * TILE_SIZE;
    const top = Math.floor(topWorld / TILE_SIZE) * TILE_SIZE;
    const right = leftWorld + camera.width / camera.zoom;
    const bottom = topWorld + camera.height / camera.zoom;
    graphics.lineStyle(1, 0x64748b, 0.2);

    for (let x = left; x <= right; x += TILE_SIZE) {
      graphics.lineBetween(x, top, x, bottom);
    }
    for (let y = top; y <= bottom; y += TILE_SIZE) {
      graphics.lineBetween(left, y, right, y);
    }
  }

  private renderTilemap() {
    const tileObjects = this.tileObjects;
    if (!tileObjects) {
      return;
    }

    tileObjects.removeAll(true);
    this.renderOffGridTiles('back', 0.35);

    for (const tile of Object.values(this.tilemap.tiles)) {
      const textureKey = `${tile.type}/${tile.variant}`;
      const frame = this.textures.getFrame(textureKey);
      const horizontalOffset =
        tile.type === 'cannon' ? (TILE_SIZE - frame.width) / 2 : 0;
      const groundOffset =
        tile.type === 'cannon' ? Math.max(0, TILE_SIZE - frame.height) : 0;
      const image = this.add
        .image(
          tile.loc[0] * TILE_SIZE + horizontalOffset,
          tile.loc[1] * TILE_SIZE + groundOffset,
          textureKey
        )
        .setOrigin(0, 0);
      if (tile.type === 'cannon') {
        image.setFlipX(tile.variant === 0);
      }
      tileObjects.add(image);
    }

    this.renderOffGridTiles('front', 1);
    this.enemyCountText?.setText(
      `Enemies: ${countEnemySpawners(this.tilemap.save())}`
    );
  }

  private renderOffGridTiles(depth: 'back' | 'front', alpha: number) {
    for (const tile of this.tilemap.offGridTiles) {
      if (tile.depth !== depth) {
        continue;
      }

      const frame = tile.status === 'animated' ? 0 : (tile.variant ?? 0);
      this.tileObjects?.add(
        this.add
          .image(tile.pos[0], tile.pos[1], `${tile.type}/${frame}`)
          .setOrigin(0, 0)
          .setAlpha(alpha)
      );
    }
  }

  private createMapThumbnail(data: MapData) {
    const width = 320;
    const height = 180;
    const padding = 8;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to create a map preview canvas.');
    }

    context.imageSmoothingEnabled = false;
    context.fillStyle = '#dbeafe';
    context.fillRect(0, 0, width, height);

    const images: {
      image: CanvasImageSource;
      x: number;
      y: number;
      width: number;
      height: number;
      alpha: number;
      flipX: boolean;
    }[] = [];
    const addImage = (
      textureKey: string,
      x: number,
      y: number,
      alpha: number,
      flipX = false
    ) => {
      const frame = this.textures.getFrame(textureKey);
      const sourceImage = this.textures.get(textureKey).source[0]?.image;
      if (!sourceImage) {
        throw new Error(`Unable to load preview texture "${textureKey}".`);
      }
      images.push({
        image: sourceImage,
        x,
        y,
        width: frame.width,
        height: frame.height,
        alpha,
        flipX,
      });
    };

    for (const tile of data.off_grid_tiles) {
      if (tile.depth === 'back') {
        const frame = tile.status === 'animated' ? 0 : (tile.variant ?? 0);
        addImage(`${tile.type}/${frame}`, tile.pos[0], tile.pos[1], 0.35);
      }
    }
    for (const tile of Object.values(data.tiles)) {
      const textureKey = `${tile.type}/${tile.variant}`;
      const horizontalOffset =
        tile.type === 'cannon'
          ? (TILE_SIZE - this.textures.getFrame(textureKey).width) / 2
          : 0;
      const groundOffset =
        tile.type === 'cannon'
          ? Math.max(0, TILE_SIZE - this.textures.getFrame(textureKey).height)
          : 0;
      addImage(
        textureKey,
        tile.loc[0] * TILE_SIZE + horizontalOffset,
        tile.loc[1] * TILE_SIZE + groundOffset,
        1,
        tile.type === 'cannon' && tile.variant === 0
      );
    }
    for (const tile of data.off_grid_tiles) {
      if (tile.depth === 'front') {
        const frame = tile.status === 'animated' ? 0 : (tile.variant ?? 0);
        addImage(`${tile.type}/${frame}`, tile.pos[0], tile.pos[1], 1);
      }
    }

    if (images.length === 0) {
      context.fillStyle = '#475569';
      context.font = '14px Arial, Helvetica, sans-serif';
      context.textAlign = 'center';
      context.fillText('Empty map', width / 2, height / 2);
      return canvas;
    }

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const image of images) {
      minX = Math.min(minX, image.x);
      minY = Math.min(minY, image.y);
      maxX = Math.max(maxX, image.x + image.width);
      maxY = Math.max(maxY, image.y + image.height);
    }
    const mapWidth = Math.max(1, maxX - minX);
    const mapHeight = Math.max(1, maxY - minY);
    const scale = Math.min(
      (width - padding * 2) / mapWidth,
      (height - padding * 2) / mapHeight
    );
    const offsetX = (width - mapWidth * scale) / 2;
    const offsetY = (height - mapHeight * scale) / 2;

    for (const image of images) {
      const drawX = offsetX + (image.x - minX) * scale;
      const drawY = offsetY + (image.y - minY) * scale;
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;
      context.globalAlpha = image.alpha;
      if (image.flipX) {
        context.save();
        context.translate(drawX + drawWidth, drawY);
        context.scale(-1, 1);
        context.drawImage(image.image, 0, 0, drawWidth, drawHeight);
        context.restore();
      } else {
        context.drawImage(image.image, drawX, drawY, drawWidth, drawHeight);
      }
    }
    context.globalAlpha = 1;

    return canvas;
  }

  private handlePointerDown(
    pointer: Phaser.Input.Pointer,
    currentlyOver: Phaser.GameObjects.GameObject[]
  ) {
    if (
      (this.helpButton && currentlyOver.includes(this.helpButton)) ||
      this.editorActionButtons.some((button) => currentlyOver.includes(button))
    ) {
      this.ignorePointerDrag = true;
      return;
    }

    if (pointer.middleButtonDown()) {
      this.isPanning = true;
      this.panStartMouse = [pointer.x, pointer.y];
      this.panStartScroll = [
        this.cameras.main.scrollX,
        this.cameras.main.scrollY,
      ];
    } else if (pointer.leftButtonDown()) {
      this.placeTile(pointer);
    } else if (pointer.rightButtonDown()) {
      this.deleteTile(pointer);
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer) {
    if (this.ignorePointerDrag) {
      return;
    }

    if (this.isPanning && this.panStartMouse && this.panStartScroll) {
      const camera = this.cameras.main;
      camera.setScroll(
        this.panStartScroll[0] -
          (pointer.x - this.panStartMouse[0]) / camera.zoom,
        this.panStartScroll[1] -
          (pointer.y - this.panStartMouse[1]) / camera.zoom
      );
    } else if (pointer.leftButtonDown()) {
      this.placeTile(pointer);
    } else if (pointer.rightButtonDown()) {
      this.deleteTile(pointer);
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer) {
    this.ignorePointerDrag = false;
    if (pointer.middleButtonReleased()) {
      this.isPanning = false;
      this.panStartMouse = undefined;
      this.panStartScroll = undefined;
    }
    this.lastOffGridPos = undefined;
  }

  private placeTile(pointer: Phaser.Input.Pointer) {
    const [worldX, worldY] = this.getWorldPosition(pointer);
    const tileX = Math.floor(worldX / TILE_SIZE);
    const tileY = Math.floor(worldY / TILE_SIZE);
    const location: TileLocation = [tileX, tileY];

    const gridOnly = this.selectedTileType === 'cannon';
    if ((this.onGrid || gridOnly) && this.selectedTileStatus === 'static') {
      const key = `${tileX};${tileY}`;
      const existing = this.tilemap.tiles[key];
      if (
        existing?.type === this.selectedTileType &&
        existing.variant === this.tileVariant
      ) {
        return;
      }

      this.tilemap.tiles[key] = {
        type: this.selectedTileType,
        variant: this.tileVariant,
        loc: location,
      };
      this.renderTilemap();
      return;
    }

    const textureKey = this.getSelectedTextureKey();
    const frame = this.textures.getFrame(textureKey);
    const pos: TileLocation = this.onGrid
      ? [tileX * TILE_SIZE, tileY * TILE_SIZE]
      : [worldX - frame.width, worldY - frame.height];
    const minDistance = this.onGrid ? TILE_SIZE : 16;
    if (this.lastOffGridPos) {
      const dx = pos[0] - this.lastOffGridPos[0];
      const dy = pos[1] - this.lastOffGridPos[1];
      if (dx * dx + dy * dy < minDistance * minDistance) {
        return;
      }
    }

    const tile: OffGridTile = {
      type: this.selectedTileType,
      variant: this.tileVariant,
      depth: this.getSelectedDepth(),
      status: this.selectedTileStatus,
      pos,
    };
    this.tilemap.offGridTiles.push(tile);
    this.lastOffGridPos = pos;
    this.renderTilemap();
  }

  private deleteTile(pointer: Phaser.Input.Pointer) {
    const [worldX, worldY] = this.getWorldPosition(pointer);
    const tileX = Math.floor(worldX / TILE_SIZE);
    const tileY = Math.floor(worldY / TILE_SIZE);
    let changed = false;

    if (this.tilemap.tiles[`${tileX};${tileY}`]) {
      delete this.tilemap.tiles[`${tileX};${tileY}`];
      changed = true;
    }

    for (
      let index = this.tilemap.offGridTiles.length - 1;
      index >= 0;
      index--
    ) {
      const tile = this.tilemap.offGridTiles[index];
      if (!tile) {
        continue;
      }

      const frame = this.textures.getFrame(this.getTextureKey(tile));
      if (
        worldX >= tile.pos[0] &&
        worldX < tile.pos[0] + frame.width &&
        worldY >= tile.pos[1] &&
        worldY < tile.pos[1] + frame.height
      ) {
        this.tilemap.offGridTiles.splice(index, 1);
        changed = true;
      }
    }

    if (changed) {
      this.renderTilemap();
    }
  }

  private getWorldPosition(pointer: Phaser.Input.Pointer): TileLocation {
    const camera = this.cameras.main;
    return [
      camera.scrollX +
        camera.width / 2 +
        (pointer.x - camera.width / 2) / camera.zoom,
      camera.scrollY +
        camera.height / 2 +
        (pointer.y - camera.height / 2) / camera.zoom,
    ];
  }

  private getSelectedTextureKey() {
    return `${this.selectedTileType}/${this.selectedTileStatus === 'animated' ? 0 : this.tileVariant}`;
  }

  private getTextureKey(tile: OffGridTile) {
    return `${tile.type}/${tile.status === 'animated' ? 0 : (tile.variant ?? 0)}`;
  }

  private handleWheel(
    _pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number
  ) {
    if (deltaY === 0) {
      return;
    }

    const direction = deltaY < 0 ? 1 : -1;
    if (this.ctrlKey?.isDown) {
      this.zoomVelocity += direction * 0.04;
      return;
    }
    if (this.shiftKey?.isDown) {
      this.tileGroup =
        (this.tileGroup + direction + this.tileCategories.length) %
        this.tileCategories.length;
      this.subTypeIndex = 0;
      this.tileVariant = 0;
    } else {
      const category = this.getSelectedCategory();
      if (category.types.length > 1) {
        this.subTypeIndex =
          (this.subTypeIndex + direction + category.types.length) %
          category.types.length;
        this.tileVariant = 0;
      } else {
        const variantCount =
          category.name === 'cannon' ? 2 : category.name === 'grass' ? 16 : 4;
        this.tileVariant =
          (this.tileVariant + direction + variantCount) % variantCount;
      }
    }

    this.updateSelectedTile();
  }

  private getSelectedCategory() {
    const category = this.tileCategories[this.tileGroup];
    if (!category) {
      throw new Error(`Unknown editor tile category index: ${this.tileGroup}`);
    }

    return category;
  }

  private updateSelectedTile() {
    const category = this.getSelectedCategory();
    const selectedType = category.types[this.subTypeIndex];
    if (!selectedType) {
      throw new Error(`Unknown tile subtype index: ${this.subTypeIndex}`);
    }

    this.selectedTileType = selectedType;
    this.selectedTileStatus =
      category.name === 'palm_tree' ? 'animated' : 'static';
    const textureKey = this.getSelectedTextureKey();
    this.tilePreview
      ?.setTexture(textureKey)
      .setFlipX(this.selectedTileType === 'cannon' && this.tileVariant === 0);
    this.updateTileIcon();
    this.updateStatusText();
  }

  private updateTileIcon() {
    const tileIcon = this.tileIcon;
    if (!tileIcon) {
      return;
    }

    const textureKey = this.getSelectedTextureKey();
    const frame = this.textures.getFrame(textureKey);
    const crop =
      this.selectedTileType === 'spawner'
        ? this.spawnerIconBounds[this.tileVariant]
        : undefined;
    const iconTextureKey = crop
      ? this.createCroppedIconTexture(textureKey, crop)
      : textureKey;
    const widthToFit = crop?.width ?? frame.width;
    const heightToFit = crop?.height ?? frame.height;
    const areaWidth = TILE_SIZE * 1.5;
    const areaHeight = TILE_SIZE * 2;
    const scale = Math.min(areaWidth / widthToFit, areaHeight / heightToFit);
    const width = widthToFit * scale;
    const height = heightToFit * scale;

    tileIcon
      .setTexture(iconTextureKey)
      .setDisplaySize(width, height)
      .setPosition(8 + (areaWidth - width) / 2, 6 + (areaHeight - height) / 2)
      .setFlipX(this.selectedTileType === 'cannon' && this.tileVariant === 0);
  }

  private updateZoom() {
    if (Math.abs(this.zoomVelocity) <= 0.0001) {
      return;
    }

    const camera = this.cameras.main;
    const centerWorldX = camera.scrollX + camera.width / 2;
    const centerWorldY = camera.scrollY + camera.height / 2;
    this.zoom = Math.max(0.5, Math.min(3, this.zoom * 2 ** this.zoomVelocity));
    camera.setZoom(this.zoom);
    this.zoomText?.setText(`Zoom: ${this.getZoomLabel()}`);
    camera.setScroll(
      centerWorldX - camera.width / 2,
      centerWorldY - camera.height / 2
    );

    this.zoomVelocity *= 0.8;
    if (Math.abs(this.zoomVelocity) < 0.0001) {
      this.zoomVelocity = 0;
    }
  }

  private getZoomLabel() {
    return Number.isInteger(this.zoom)
      ? `${this.zoom}x`
      : `${this.zoom.toFixed(2)}x`;
  }

  private createCroppedIconTexture(
    textureKey: string,
    crop: { x: number; y: number; width: number; height: number }
  ) {
    const iconTextureKey = `editor-icon:${textureKey}`;
    if (this.textures.exists(iconTextureKey)) {
      return iconTextureKey;
    }

    const canvas = document.createElement('canvas');
    canvas.width = crop.width;
    canvas.height = crop.height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to create the editor tile icon canvas.');
    }

    const sourceImage = this.textures.get(textureKey).source[0]?.image;
    if (!sourceImage) {
      throw new Error(`Unable to load source image for ${textureKey}.`);
    }

    context.drawImage(
      sourceImage,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height
    );
    this.textures.addCanvas(iconTextureKey, canvas);

    return iconTextureKey;
  }

  private getSelectedDepth(): 'front' | 'back' {
    if (this.selectedTileType.startsWith('palm_tree/back/')) {
      return 'back';
    }
    if (this.selectedTileType.startsWith('palm_tree/front/')) {
      return 'front';
    }

    return this.selectedDepth;
  }

  private triggerAutoTile() {
    this.tilemap.autoTile();
    this.renderTilemap();
  }

  private newMap() {
    const hasTiles =
      Object.keys(this.tilemap.tiles).length > 0 ||
      this.tilemap.offGridTiles.length > 0;
    if (
      hasTiles &&
      !window.confirm('Start a new layout? All current tiles will be cleared.')
    ) {
      return;
    }

    this.tilemap.loadFromData({ tiles: {}, off_grid_tiles: [] });
    this.currentMapFilename = undefined;
    this.lastOffGridPos = undefined;
    this.renderTilemap();
    this.setActionStatus('New layout', '#334155');
  }

  private async saveMap() {
    const filename = this.currentMapFilename;
    if (!filename) {
      await this.saveMapAs();
      return;
    }

    await this.saveMapToFile(filename, true);
  }

  private async saveMapAs() {
    const currentName = this.currentMapFilename?.replace(/\.json$/i, '') ?? '';
    const mapName = window.prompt('Save as:', currentName);
    if (mapName === null || !mapName.trim()) {
      return;
    }

    const filename = this.getMapFilename(mapName);
    if (!filename) {
      console.error(
        'Invalid filename. Use letters, numbers, spaces, hyphens, or underscores.'
      );
      this.setActionStatus('Invalid filename', '#b91c1c');
      return;
    }

    await this.saveMapToFile(filename, false);
  }

  private async saveMapToFile(filename: string, overwrite: boolean) {
    if (!window.confirm(`Do you want to save to "${filename}"?`)) {
      this.setActionStatus('Save canceled', '#334155');
      return;
    }

    this.setActionStatus('Saving...', '#334155');

    try {
      const data = this.tilemap.save();
      const sendSaveRequest = (overwrite: boolean) =>
        fetch('/api/save-map', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename, data, overwrite }),
        });
      let response = await sendSaveRequest(overwrite);
      if (response.status === 409 && !overwrite) {
        if (!window.confirm(`"${filename}" already exists. Overwrite it?`)) {
          this.setActionStatus('Save canceled', '#334155');
          return;
        }

        response = await sendSaveRequest(true);
      }
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `Map save failed with status ${response.status}: ${detail}`
        );
      }

      this.currentMapFilename = filename;
      console.log(`Map saved to ${filename}!`);
      this.setActionStatus(`Saved: ${filename}`, '#166534');
    } catch (error) {
      console.error(`Failed to save map "${filename}".`, error);
      this.setActionStatus('Save failed', '#b91c1c');
    }
  }

  private getMapFilename(input: string) {
    const name = input
      .trim()
      .replace(/\.json$/i, '')
      .replace(/\s+/g, '-');
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
      return undefined;
    }

    return `${name}.json`;
  }

  private setActionStatus(message: string, color: string) {
    this.actionStatusText?.setText(message).setColor(color);
  }

  private updateStatusText() {
    const category = this.getSelectedCategory();
    const selection =
      category.name === 'palm_tree'
        ? `Palm ${this.selectedTileType.slice('palm_tree/'.length).replace(/\//g, ' ')}`
        : category.name === 'cannon'
          ? `Cannon ${this.tileVariant === 0 ? 'right' : 'left'}`
          : `${category.name === 'grass' ? 'Grass' : 'Spawner'} ${this.tileVariant}`;
    const gridStatus =
      category.name === 'cannon'
        ? 'grid-only'
        : `G: grid ${this.onGrid ? 'on' : 'off'}`;
    this.statusText?.setText(
      `${selection}\n${gridStatus} | B: ${this.getSelectedDepth()}`
    );
  }
}
