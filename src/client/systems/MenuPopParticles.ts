import type * as Phaser from 'phaser';
import { Sparks, type SparksRenderSurface } from './Sparks.ts';

const MAX_ACTIVE_BURSTS = 12;
const REFERENCE_FRAME_MS = 1000 / 60;

export type MenuPopConfig = {
  depth?: number;
  maxBursts?: number;
};

/**
 * Pure state/update manager for interactive pointer-pop diamond Sparks bursts
 * in menu scenes (TitleScene and LevelSelectScene).
 */
export class MenuPopParticleController {
  bursts: Sparks[] = [];
  private readonly maxBursts: number;
  private readonly random: () => number;

  constructor(
    random: () => number = Math.random,
    maxBursts = MAX_ACTIVE_BURSTS
  ) {
    this.random = random;
    this.maxBursts = maxBursts;
  }

  spawnPopAt(x: number, y: number): void {
    while (this.bursts.length >= this.maxBursts) {
      this.bursts.shift();
    }

    const newBursts = [
      new Sparks(
        [x, y],
        false,
        4.8,
        4,
        [255, 215, 0],
        'burst',
        'diamond',
        [4.8, 3.5],
        this.random,
        0,
        2.8
      ),
      new Sparks(
        [x, y],
        false,
        4.8,
        4,
        [255, 238, 130],
        'burst',
        'diamond',
        [4.8, 3.5],
        this.random,
        0,
        2.8
      ),
      new Sparks(
        [x, y],
        false,
        4.8,
        4,
        [255, 255, 255],
        'burst',
        'diamond',
        [4.8, 3.5],
        this.random,
        0,
        2.8
      ),
    ];

    // Advance one step immediately so the first rendered frame already shows an outward pop.
    for (const burst of newBursts) {
      burst.update();
    }

    this.bursts.push(...newBursts);
  }

  update(deltaMs: number): void {
    const safeDelta = Number.isFinite(deltaMs)
      ? Math.max(0, Math.min(deltaMs, 100))
      : 0;
    const stepScale = safeDelta / REFERENCE_FRAME_MS;
    if (stepScale <= 0) {
      return;
    }
    this.bursts = this.bursts.filter((burst) => !burst.update(stepScale));
  }

  render(surface: SparksRenderSurface): void {
    for (const burst of this.bursts) {
      burst.render(surface);
    }
  }
}

export type AttachedMenuPopParticles = {
  popAt: (x: number, y: number) => void;
  destroy: () => void;
};

/**
 * Attaches interactive pointer-down diamond bursts to a Phaser scene.
 * Automatically cleans up graphics and listeners on scene shutdown.
 */
export function attachMenuPopParticles(
  scene: Phaser.Scene,
  config: MenuPopConfig = {}
): AttachedMenuPopParticles {
  const { depth = 9, maxBursts = MAX_ACTIVE_BURSTS } = config;

  const controller = new MenuPopParticleController(Math.random, maxBursts);
  const graphics = scene.add.graphics().setScrollFactor(0).setDepth(depth);

  const canvas = scene.game?.canvas;

  const onScenePointerDown = (pointer: Phaser.Input.Pointer) => {
    controller.spawnPopAt(pointer.x, pointer.y);
  };

  const onCanvasPointerDown = (event: PointerEvent) => {
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const x = ((event.clientX - rect.left) / rect.width) * scene.scale.width;
    const y = ((event.clientY - rect.top) / rect.height) * scene.scale.height;
    controller.spawnPopAt(x, y);
  };

  const onUpdate = (_time: number, delta: number) => {
    controller.update(delta);
    graphics.clear();
    controller.render(graphics);
  };

  let destroyed = false;
  const destroy = () => {
    if (destroyed) {
      return;
    }
    destroyed = true;
    if (canvas) {
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    } else {
      scene.input.off('pointerdown', onScenePointerDown);
    }
    scene.events.off('update', onUpdate);
    graphics.destroy();
  };

  if (canvas) {
    canvas.addEventListener('pointerdown', onCanvasPointerDown);
  } else {
    scene.input.on('pointerdown', onScenePointerDown);
  }
  scene.events.on('update', onUpdate);
  scene.events.once('shutdown', destroy);

  return {
    popAt: (x: number, y: number) => controller.spawnPopAt(x, y),
    destroy,
  };
}
