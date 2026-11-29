import * as Phaser from 'phaser';
import { RENDER_DEPTH } from '../../shared/constants';
import { getActionPromptKeycapFrame } from './ActionPromptHUD';
import { getActionPromptScale } from './ActionPromptLayout';
import {
  getTouchZoomHintPlacement,
  getZoomHintVisibility,
  MOBILE_ZOOM_HINT_KEYCAP_FRAMES,
  TOUCH_CONTROL_BUTTON_SIZE_CSS,
} from './ZoomHintLayout';

export type ZoomHintInputMode = 'keyboard' | 'touch';
export type ZoomHintAction = 'zoomIn' | 'zoomOut';

type ZoomHintGroup = {
  container: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Rectangle;
  keycap: Phaser.GameObjects.Image;
  keycapX: number;
  keycapY: number;
  keycapScaleX: number;
  keycapScaleY: number;
  width: number;
  height: number;
};

const KEYCAP_SPRITE_KEY = 'action-prompt-keycaps';
const KEYCAP_SIZE_CSS = 26;
const KEYCAP_LABEL_GAP_CSS = 6;
const HINT_HORIZONTAL_PADDING_CSS = 8;
const HINT_VERTICAL_PADDING_CSS = 5;
const HINT_GAP_CSS = 12;
const HINT_BOTTOM_MARGIN_CSS = 18;
const HINT_FONT_SIZE_CSS = 8;
const PRESSED_OUTLINE_COLOR = 0xffd16b;
const PRESSED_OUTLINE_ALPHA = 0.95;
const PRESSED_KEYCAP_TINT = 0xffe6a3;
const ZOOM_KEY_ACTIONS: Readonly<Record<string, ZoomHintAction>> = {
  KeyN: 'zoomIn',
  KeyM: 'zoomOut',
};

export class ZoomHintHUD {
  private readonly root: Phaser.GameObjects.Container;
  private readonly pressedKeys = new Set<ZoomHintAction>();
  private readonly pressedTouchButtons = new Set<ZoomHintAction>();
  private targetZoom: number;
  private unitScale = 1;
  private inputMode: ZoomHintInputMode = 'keyboard';
  private hintsEnabled = true;
  private zoomInGroup: ZoomHintGroup | undefined;
  private zoomOutGroup: ZoomHintGroup | undefined;

  constructor(private readonly scene: Phaser.Scene, initialZoom: number) {
    this.targetZoom = initialZoom;
    this.root = scene.add
      .container(scene.scale.width / 2, scene.scale.height / 2)
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD)
      .setScale(1 / scene.cameras.main.zoom);
    this.scene.scale.on('resize', this.layout, this);
    this.scene.input.keyboard?.on('keydown', this.handleKeyDown);
    this.scene.input.keyboard?.on('keyup', this.handleKeyUp);
    this.scene.game.canvas.ownerDocument.defaultView?.addEventListener(
      'blur',
      this.handleBlur
    );
    this.layout();
  }

  setTargetZoom(targetZoom: number): void {
    this.targetZoom = targetZoom;
    this.updateVisibility();
  }

  setInputMode(inputMode: ZoomHintInputMode): void {
    if (this.inputMode === inputMode) {
      return;
    }

    this.inputMode = inputMode;
    this.layout();
  }

  setHintsEnabled(enabled: boolean): void {
    this.hintsEnabled = enabled;
    this.updateVisibility();
  }

  setCameraZoom(cameraZoom: number): void {
    this.root.setScale(1 / cameraZoom);
  }

  setTouchButtonPressed(button: ZoomHintAction, pressed: boolean): void {
    if (pressed) {
      this.pressedTouchButtons.add(button);
    } else {
      this.pressedTouchButtons.delete(button);
    }
    this.applyGroupPressedState(button);
  }

  destroy(): void {
    this.scene.scale.off('resize', this.layout, this);
    this.scene.input.keyboard?.off('keydown', this.handleKeyDown);
    this.scene.input.keyboard?.off('keyup', this.handleKeyUp);
    this.scene.game.canvas.ownerDocument.defaultView?.removeEventListener(
      'blur',
      this.handleBlur
    );
    this.root.destroy(true);
  }

  private layout(): void {
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const canvasBounds = this.scene.game.canvas.getBoundingClientRect();
    const canvasWidth = canvasBounds.width > 0 ? canvasBounds.width : width;
    const canvasHeight = canvasBounds.height > 0 ? canvasBounds.height : height;
    this.unitScale = getActionPromptScale(
      width,
      height,
      canvasWidth,
      canvasHeight
    );

    this.root.removeAll(true);
    const keycapFrames =
      this.inputMode === 'touch'
        ? MOBILE_ZOOM_HINT_KEYCAP_FRAMES
        : {
            zoomIn: getActionPromptKeycapFrame('N'),
            zoomOut: getActionPromptKeycapFrame('M'),
          };
    this.zoomInGroup = this.createGroup(
      'ZOOM IN',
      keycapFrames.zoomIn
    );
    this.zoomOutGroup = this.createGroup(
      'ZOOM OUT',
      keycapFrames.zoomOut
    );
    this.root.add([this.zoomInGroup.container, this.zoomOutGroup.container]);
    this.root
      .setPosition(width / 2, height / 2)
      .setScale(1 / this.scene.cameras.main.zoom);
    this.applyGroupPressedState('zoomIn');
    this.applyGroupPressedState('zoomOut');
    this.updateVisibility();
  }

  private createGroup(
    label: string,
    keycapFrame: number
  ): ZoomHintGroup {
    const scale = this.unitScale;
    const keycapSize = KEYCAP_SIZE_CSS * scale;
    const horizontalPadding = HINT_HORIZONTAL_PADDING_CSS * scale;
    const verticalPadding = HINT_VERTICAL_PADDING_CSS * scale;
    const labelGap = KEYCAP_LABEL_GAP_CSS * scale;
    const text = this.scene.add.text(0, 0, label, {
      color: '#ffffff',
      fontFamily: '"Press Start 2P", monospace',
      fontSize: `${HINT_FONT_SIZE_CSS * scale}px`,
      stroke: '#000000',
      strokeThickness: scale,
      padding: { x: scale, y: scale },
    });
    const width =
      horizontalPadding * 2 + keycapSize + labelGap + text.width;
    const height =
      Math.max(keycapSize, text.height) + verticalPadding * 2;
    const background = this.scene.add
      .rectangle(0, 0, width, height, 0x111827, 0.72)
      .setOrigin(0, 0)
      .setStrokeStyle(scale, 0xffffff, 0.25);
    const keycap = this.scene.add
      .image(
        horizontalPadding,
        height / 2,
        KEYCAP_SPRITE_KEY,
        keycapFrame
      )
      .setOrigin(0, 0.5)
      .setDisplaySize(keycapSize, keycapSize);
    text
      .setOrigin(0, 0.5)
      .setPosition(horizontalPadding + keycapSize + labelGap, height / 2);

    const container = this.scene.add.container(0, 0, [
      background,
      keycap,
      text,
    ]);
    return {
      container,
      background,
      keycap,
      keycapX: horizontalPadding,
      keycapY: height / 2,
      keycapScaleX: keycap.scaleX,
      keycapScaleY: keycap.scaleY,
      width,
      height,
    };
  }

  private applyGroupPressedState(action: ZoomHintAction): void {
    const group = action === 'zoomIn' ? this.zoomInGroup : this.zoomOutGroup;
    if (!group) {
      return;
    }

    const pressed =
      this.pressedKeys.has(action) || this.pressedTouchButtons.has(action);
    group.background.setStrokeStyle(
      this.unitScale,
      pressed ? PRESSED_OUTLINE_COLOR : 0xffffff,
      pressed ? PRESSED_OUTLINE_ALPHA : 0.25
    );
    group.keycap
      .setPosition(
        group.keycapX,
        group.keycapY + (pressed ? 2 * this.unitScale : 0)
      )
      .setScale(
        group.keycapScaleX * (pressed ? 0.96 : 1),
        group.keycapScaleY * (pressed ? 0.96 : 1)
      );
    if (pressed) {
      group.keycap.setTint(PRESSED_KEYCAP_TINT);
    } else {
      group.keycap.clearTint();
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const action = ZOOM_KEY_ACTIONS[event.code];
    if (!action) {
      return;
    }
    this.pressedKeys.add(action);
    this.applyGroupPressedState(action);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    const action = ZOOM_KEY_ACTIONS[event.code];
    if (!action) {
      return;
    }
    this.pressedKeys.delete(action);
    this.applyGroupPressedState(action);
  };

  private readonly handleBlur = (): void => {
    for (const action of this.pressedKeys) {
      this.pressedKeys.delete(action);
      this.applyGroupPressedState(action);
    }
  };

  private updateVisibility(): void {
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const canvasBounds = this.scene.game.canvas.getBoundingClientRect();
    const canvasWidth = canvasBounds.width > 0 ? canvasBounds.width : width;
    const visibility = getZoomHintVisibility(
      this.targetZoom,
      this.hintsEnabled
    );
    const showZoomIn = visibility.zoomIn;
    const showZoomOut = visibility.zoomOut;
    this.zoomInGroup?.container.setVisible(showZoomIn);
    this.zoomOutGroup?.container.setVisible(showZoomOut);

    const visibleGroups = [
      ...(showZoomIn && this.zoomInGroup ? [this.zoomInGroup] : []),
      ...(showZoomOut && this.zoomOutGroup ? [this.zoomOutGroup] : []),
    ];
    const touchButtonSize =
      canvasWidth > 0
        ? (TOUCH_CONTROL_BUTTON_SIZE_CSS * width) / canvasWidth
        : TOUCH_CONTROL_BUTTON_SIZE_CSS;
    const baseGap = HINT_GAP_CSS * this.unitScale;
    const baseVerticalGap = Math.round((HINT_GAP_CSS * 0.5) * this.unitScale);
    const groupWidths = visibleGroups.map((group) => group.width);
    const baseTotalWidth =
      groupWidths.reduce((sum, groupWidth) => sum + groupWidth, 0) +
      baseGap * Math.max(0, visibleGroups.length - 1);
    const maxGroupHeight =
      visibleGroups.length > 0
        ? Math.max(...visibleGroups.map((group) => group.height))
        : 0;
    const bottomMargin = HINT_BOTTOM_MARGIN_CSS * this.unitScale;
    const touchPlacement =
      this.inputMode === 'touch' && visibleGroups.length > 0
        ? getTouchZoomHintPlacement(
            width,
            height,
            touchButtonSize,
            groupWidths,
            maxGroupHeight,
            baseGap,
            baseVerticalGap,
            bottomMargin
          )
        : undefined;
    const groupScale = touchPlacement?.scale ?? 1;
    const gap = baseGap * groupScale;

    if (touchPlacement?.stacked) {
      const verticalGap = baseVerticalGap * groupScale;
      let y = touchPlacement.y;
      for (const group of visibleGroups) {
        group.container.setScale(groupScale);
        group.container.setPosition(-(group.width * groupScale) / 2, y);
        y += group.height * groupScale + verticalGap;
      }
      return;
    }

    const totalWidth = baseTotalWidth * groupScale;
    let x = -totalWidth / 2;

    for (const group of visibleGroups) {
      group.container.setScale(groupScale);
      group.container.setPosition(
        x,
        touchPlacement?.y ??
          height / 2 - bottomMargin - group.height
      );
      x += group.width * groupScale + gap;
    }
  }
}
