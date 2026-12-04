import * as Phaser from 'phaser';
import {
  LEVEL_PAGE_COUNT,
  LEVELS_PER_PAGE,
  PLAYABLE_LEVELS,
  getLevelNumbersForPage,
} from '../../shared/levels';
import {
  animateSettingsToggleIcon,
  getResponsiveSettingsScale,
  SETTINGS_BUTTON_MARGIN_CSS,
  SETTINGS_BUTTON_SIZE_CSS,
  SOUND_STORAGE_KEY,
} from '../systems/SettingsUI';
import { IrisTransition, type IrisFocus } from '../systems/IrisTransition';
import { attachMenuPopParticles } from '../systems/MenuPopParticles';
import {
  getLevelNavArrowOffset,
  getLevelBoxFaceCenterOffsetY,
  getLevelBoxDisplaySize,
  LEVEL_BOX_DESIGN_SIZE,
} from './LevelSelectLayout';

export const LEVEL_SELECT_SCENE_KEY = 'LevelSelectScene';

const LEVEL_BOX_KEY = 'level-box';
const LEVEL_DIGITS_KEY = 'level-digits';
const LEVEL_NAV_ARROW_KEY = 'level-nav-arrow';
const LEVEL_NAV_DISABLED_TINT = 0x555555;
const LEVEL_NAV_GLYPH_WIDTH_FACTOR = 0.4464;
const MIN_TOUCH_TARGET_CSS = 44;
const MIN_CARD_GAP_CSS = 6;
const NAV_BUTTON_BASE_SIZE = Math.round(84 * 1.2);
const LEVEL_DIGIT_BASE_SIZE = 40;
const PANEL_WIDTH = 896;
const PANEL_HEIGHT = Math.round(480 * 0.88);
const LEVEL_PICKER_VERTICAL_OFFSET_RATIO = 0.03;
const LEVEL_CARD_OUTER_MARGIN_FACTOR = 1.2;
const PANEL_ARROW_INSET = 22;
const LEVEL_PICKER_SOUND = 'settings-click';
const LEVEL_CARD_PRESSED_SCALE_FACTOR = 0.74;
const LEVEL_CARD_PRESS_DURATION_MS = 90;
const LEVEL_CARD_RELEASE_DURATION_MS = 130;
const FAST_CLICK_THRESHOLD_MS = 100;
const FAST_CLICK_BOUNCE_PRESS_DURATION_MS = 50;
const FAST_CLICK_BOUNCE_RELEASE_DURATION_MS = 100;
const LEVEL_CARD_HOVER_SCALE_FACTOR = 1.04;
const LEVEL_CARD_HOVER_DURATION_MS = 100;
const LEVEL_CARD_POINTER_OUT_DURATION_MS = 120;
const LEVEL_PICKER_ENTRANCE_DURATION_MS = 839;
const SOUND_BUTTON_ENTRANCE_LEAD_MS = 516;
const PICKER_BUTTON_ENTRANCE_DELAY_MS =
  LEVEL_PICKER_ENTRANCE_DURATION_MS - SOUND_BUTTON_ENTRANCE_LEAD_MS;
const SOUND_BUTTON_ENTRANCE_DURATION_MS = 645;
const DAILY_BUTTON_LABEL = 'DAILY CHALLENGE';
const DAILY_BUTTON_MAX_WIDTH = 432;
const DAILY_BUTTON_MAX_HEIGHT = 68;
const DAILY_BUTTON_TEXT_BASE_SIZE = 36;
const DAILY_BUTTON_TEXT_MEASURE_SIZE = 16;
const DAILY_BUTTON_TEXT_WIDTH_FACTOR = 0.88;
const DAILY_BUTTON_TEXT_HEIGHT_FACTOR = 0.64;
const DAILY_BUTTON_ENTRANCE_DURATION_MS = 565;
const DAILY_BUTTON_IDLE_SCALE = 1.035;
const DAILY_BUTTON_IDLE_DURATION_MS = 900;
const DAILY_BUTTON_PRESS_SCALE = 0.96;
const LEVEL_PICKER_PANEL_HORIZONTAL_INSET = 0.01;
const LEVEL_PICKER_PANEL_VERTICAL_INSET = 0.01;

type PageArrow = {
  container: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Image;
  glyph: Phaser.GameObjects.Image;
};

export class LevelSelectScene extends Phaser.Scene {
  private pageIndex = 0;
  private cardGroup?: Phaser.GameObjects.Container;
  private previousArrow: PageArrow | undefined;
  private nextArrow: PageArrow | undefined;
  private levelPickerGroup!: Phaser.GameObjects.Container;
  private dailyButton?: Phaser.GameObjects.Container;
  private dailyButtonLeft?: Phaser.GameObjects.Image;
  private dailyButtonMiddle?: Phaser.GameObjects.Image;
  private dailyButtonRight?: Phaser.GameObjects.Image;
  private dailyButtonText?: Phaser.GameObjects.BitmapText;
  private dailyButtonHitTarget?: Phaser.GameObjects.Rectangle;
  private dailyButtonPulseTween?: Phaser.Tweens.Tween;
  private soundHitTarget?: Phaser.GameObjects.Rectangle;
  private soundIcon?: Phaser.GameObjects.Image;
  private soundEnabled = true;
  private isStartingLevel = false;
  private isAwaitingFastClickBounce = false;
  private readonly levelCardCenters = new Map<number, IrisFocus>();
  private irisTransition!: IrisTransition;

  constructor() {
    super(LEVEL_SELECT_SCENE_KEY);
  }

  create(
    data: {
      skipEntrance?: boolean;
      openOnLevelNumber?: number;
      openFromDailyChallenge?: boolean;
    } = {}
  ): void {
    this.input.enabled = true;
    this.pageIndex = 0;
    this.isStartingLevel = false;
    this.isAwaitingFastClickBounce = false;
    this.irisTransition = new IrisTransition(this);
    this.levelCardCenters.clear();

    let openOnLevelNumber: number | undefined;
    if (data.openOnLevelNumber !== undefined) {
      const requestedIndex = PLAYABLE_LEVELS.findIndex(
        (level) => level.number === data.openOnLevelNumber
      );
      const focusIndex =
        requestedIndex >= 0 ? requestedIndex : PLAYABLE_LEVELS.length - 1;
      const focusLevel = PLAYABLE_LEVELS[focusIndex];
      if (!focusLevel) {
        throw new Error('Cannot focus the level picker without a playable level.');
      }
      openOnLevelNumber = focusLevel.number;
      this.pageIndex = Math.floor(focusIndex / LEVELS_PER_PAGE);
    }

    const { width, height } = this.scale;
    const centerX = width / 2;
    const centerY = height / 2;
    const panelWidth = Math.min(width - 72, PANEL_WIDTH);
    const panelHeight = Math.min(height - 48, PANEL_HEIGHT);

    this.soundEnabled = this.readSoundPreference();
    this.sound.setMute(!this.soundEnabled);

    this.levelPickerGroup = this.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(2);
    this.add
      .image(centerX, centerY, 'background')
      .setScrollFactor(0)
      .setDisplaySize(width, height)
      .setDepth(0);
    attachMenuPopParticles(this, {
      depth: 9,
    });
    const panel = this.add
      .image(
        centerX,
        centerY + height * LEVEL_PICKER_VERTICAL_OFFSET_RATIO,
        'touch-settings-panel'
      )
      .setDisplaySize(
        panelWidth * (1 - 2 * LEVEL_PICKER_PANEL_HORIZONTAL_INSET),
        panelHeight * (1 - 2 * LEVEL_PICKER_PANEL_VERTICAL_INSET)
      )
      .setDepth(0);
    this.levelPickerGroup.add(panel);
    this.dailyButton = this.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(8);
    this.dailyButtonLeft = this.add.image(0, 0, 'daily-button-left');
    this.dailyButtonMiddle = this.add.image(0, 0, 'daily-button-middle');
    this.dailyButtonRight = this.add.image(0, 0, 'daily-button-right');
    this.dailyButtonText = this.add
      .bitmapText(0, 0, 'touch-settings-font', DAILY_BUTTON_LABEL, 16)
      .setOrigin(0.5);
    this.dailyButtonHitTarget = this.add
      .rectangle(0, 0, 1, 1, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    this.dailyButton.add([
      this.dailyButtonLeft,
      this.dailyButtonMiddle,
      this.dailyButtonRight,
      this.dailyButtonText,
      this.dailyButtonHitTarget,
    ]);
    this.bindDailyButton();

    this.soundHitTarget = this.add
      .rectangle(
        0,
        0,
        SETTINGS_BUTTON_SIZE_CSS,
        SETTINGS_BUTTON_SIZE_CSS,
        0xffffff,
        0.001
      )
      .setScrollFactor(0)
      .setDepth(6)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.soundIcon = this.add
      .image(
        0,
        0,
        this.soundEnabled
          ? 'touch-settings-sound-on'
          : 'touch-settings-sound-off'
      )
      .setScrollFactor(0)
      .setDepth(7)
      .setVisible(false);
    this.soundHitTarget.on('pointerdown', this.toggleSound, this);
    this.scale.on('resize', this.layoutResponsiveUI, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layoutResponsiveUI, this);
      this.dailyButtonPulseTween?.stop();
    });
    this.layoutResponsiveUI();
    if (
      data.skipEntrance ||
      openOnLevelNumber !== undefined ||
      data.openFromDailyChallenge
    ) {
      this.dailyButton?.setVisible(true);
      this.soundHitTarget?.setVisible(true);
      this.soundIcon?.setVisible(true);
      this.startDailyButtonIdleAnimation();
      if (data.openFromDailyChallenge) {
        const focus = this.dailyButton;
        if (!focus) {
          throw new Error('Missing daily challenge button for iris focus.');
        }
        this.irisTransition.startOpening({ x: focus.x, y: focus.y });
      } else if (openOnLevelNumber !== undefined) {
        const focus = this.levelCardCenters.get(openOnLevelNumber);
        if (!focus) {
          throw new Error(
            `Missing level-picker focus point for level ${openOnLevelNumber}.`
          );
        }
        this.irisTransition.startOpening(focus);
      }
      return;
    }

    this.input.enabled = false;
    this.dailyButton?.setVisible(false);
    this.time.delayedCall(
      PICKER_BUTTON_ENTRANCE_DELAY_MS,
      this.playSoundButtonEntrance,
      [],
      this
    );
    this.time.delayedCall(
      PICKER_BUTTON_ENTRANCE_DELAY_MS,
      this.playDailyButtonEntrance,
      [],
      this
    );
    this.playEntranceAnimation();
  }

  override update(_time: number, delta: number): void {
    this.irisTransition.update(delta);
  }

  private createPageArrow(
    x: number,
    y: number,
    flipped: boolean,
    displaySize: number
  ): PageArrow {
    const glyphDisplayWidth = displaySize * LEVEL_NAV_GLYPH_WIDTH_FACTOR;
    const glyphDisplayHeight = glyphDisplayWidth;
    const glyphOffset = getLevelNavArrowOffset(
      displaySize,
      glyphDisplayWidth,
      glyphDisplayHeight
    );
    const background = this.add
      .image(0, 0, LEVEL_BOX_KEY)
      .setDisplaySize(displaySize, displaySize);
    const glyph = this.add
      .image(0, 0, LEVEL_NAV_ARROW_KEY)
      .setPosition(glyphOffset.x, glyphOffset.y)
      .setDisplaySize(glyphDisplayWidth, glyphDisplayHeight)
      .setFlipX(flipped);
    const container = this.add
      .container(x, y, [background, glyph])
      .setDepth(6);
    background.setInteractive({ useHandCursor: true });

    const getNextPage = () => this.pageIndex + (flipped ? -1 : 1);
    const isAvailable = () => {
      const nextPage = getNextPage();
      return nextPage >= 0 && nextPage < LEVEL_PAGE_COUNT;
    };
    let isHovered = false;
    let pressedPointerId: number | undefined;
    let pressedAt = 0;
    let fastClickBounceActive = false;
    const getReleaseScale = () =>
      isHovered ? LEVEL_CARD_HOVER_SCALE_FACTOR : 1;
    const releaseArrow = () => {
      this.tweens.killTweensOf(container);
      const releaseScale = getReleaseScale();
      this.tweens.add({
        targets: container,
        scaleX: releaseScale,
        scaleY: releaseScale,
        duration: LEVEL_CARD_RELEASE_DURATION_MS,
        ease: 'Back.Out',
      });
    };

    background.on('pointerover', () => {
      isHovered = true;
      this.tweens.killTweensOf(container);
      this.tweens.add({
        targets: container,
        scaleX: LEVEL_CARD_HOVER_SCALE_FACTOR,
        scaleY: LEVEL_CARD_HOVER_SCALE_FACTOR,
        duration: LEVEL_CARD_HOVER_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (
        !isAvailable() ||
        pressedPointerId !== undefined ||
        this.isAwaitingFastClickBounce ||
        this.isStartingLevel
      ) {
        return;
      }

      pressedPointerId = pointer.id;
      pressedAt = this.time.now;
      this.tweens.killTweensOf(container);
      const pressedScale = getReleaseScale() * LEVEL_CARD_PRESSED_SCALE_FACTOR;
      this.tweens.add({
        targets: container,
        scaleX: pressedScale,
        scaleY: pressedScale,
        duration: LEVEL_CARD_PRESS_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    background.on('pointerout', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId === pointer.id) {
        pressedPointerId = undefined;
      }

      isHovered = false;
      if (fastClickBounceActive) {
        return;
      }

      this.tweens.killTweensOf(container);
      this.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: LEVEL_CARD_POINTER_OUT_DURATION_MS,
        ease: 'Sine.Out',
      });
      if (isAvailable()) {
        background.clearTint();
        glyph.clearTint();
      } else {
        background.setTint(LEVEL_NAV_DISABLED_TINT);
        glyph.setTint(LEVEL_NAV_DISABLED_TINT);
      }
    });
    background.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId !== pointer.id) {
        return;
      }
      pressedPointerId = undefined;
      const clickDuration = this.time.now - pressedAt;

      const nextPage = getNextPage();
      if (nextPage < 0 || nextPage >= LEVEL_PAGE_COUNT) {
        releaseArrow();
        return;
      }

      this.playUiClick();
      if (clickDuration < FAST_CLICK_THRESHOLD_MS) {
        this.isAwaitingFastClickBounce = true;
        fastClickBounceActive = true;
        this.playFastClickBounce(container, getReleaseScale(), () => {
          fastClickBounceActive = false;
          this.isAwaitingFastClickBounce = false;
          this.pageIndex = nextPage;
          this.renderPage();
        });
        return;
      }

      releaseArrow();
      this.pageIndex = nextPage;
      this.renderPage();
    });
    background.on(
      'pointerupoutside',
      (pointer: Phaser.Input.Pointer) => {
        if (pressedPointerId === pointer.id) {
          pressedPointerId = undefined;
        }
        releaseArrow();
      }
    );

    return { container, background, glyph };
  }

  private renderPage(): void {
    const { width, height } = this.scale;
    const canGoPrevious = this.pageIndex > 0;
    const canGoNext = this.pageIndex < LEVEL_PAGE_COUNT - 1;
    this.previousArrow?.container.setAlpha(1);
    this.nextArrow?.container.setAlpha(1);
    this.setPageArrowDisabled(this.previousArrow, !canGoPrevious);
    this.setPageArrowDisabled(this.nextArrow, !canGoNext);
    this.cardGroup?.destroy(true);
    this.levelCardCenters.clear();

    const cardGroup = this.add.container(0, 0).setDepth(4);
    const levelNumbers = getLevelNumbersForPage(this.pageIndex);
    const panelWidth = Math.min(width - 72, PANEL_WIDTH);
    const panelHeight = Math.min(height - 48, PANEL_HEIGHT);
    const panelLeft = (width - panelWidth) / 2;
    const panelTop =
      (height - panelHeight) / 2 + height * LEVEL_PICKER_VERTICAL_OFFSET_RATIO;
    const columns = 4;
    const rows = LEVELS_PER_PAGE / columns;
    const boxDisplaySize = getLevelBoxDisplaySize(
      this.getCanvasUnitScale(),
      MIN_TOUCH_TARGET_CSS
    );
    const boxScale = boxDisplaySize / LEVEL_BOX_DESIGN_SIZE;
    const digitDisplaySize =
      LEVEL_DIGIT_BASE_SIZE * boxScale;
    const outerMarginX =
      ((panelWidth - columns * boxDisplaySize) / (columns + 1)) *
      LEVEL_CARD_OUTER_MARGIN_FACTOR;
    const outerMarginY =
      ((panelHeight - rows * boxDisplaySize) / (rows + 1)) *
      LEVEL_CARD_OUTER_MARGIN_FACTOR;
    const gapX =
      (panelWidth - columns * boxDisplaySize - 2 * outerMarginX) /
      (columns - 1);
    const gapY =
      (panelHeight - rows * boxDisplaySize - 2 * outerMarginY) /
      (rows - 1);
    const firstX = panelLeft + outerMarginX + boxDisplaySize / 2;
    const firstY = panelTop + outerMarginY + boxDisplaySize / 2;

    levelNumbers.forEach((levelNumber, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = firstX + column * (boxDisplaySize + gapX);
      const y = firstY + row * (boxDisplaySize + gapY);
      this.levelCardCenters.set(levelNumber, { x, y });
      cardGroup.add(
        this.createLevelCard(
          levelNumber,
          x,
          y,
          boxDisplaySize,
          digitDisplaySize
        )
      );
    });

    this.levelPickerGroup.add(cardGroup);
    this.cardGroup = cardGroup;
  }

  private layoutResponsiveUI(): void {
    const { width, height } = this.scale;
    const panelWidth = Math.min(width - 72, PANEL_WIDTH);
    const panelHeight = Math.min(height - 48, PANEL_HEIGHT);
    const panelSide = (width - panelWidth) / 2;
    const panelTop =
      (height - panelHeight) / 2 + height * LEVEL_PICKER_VERTICAL_OFFSET_RATIO;
    const unitScale = this.getCanvasUnitScale();
    const navButtonSize = Math.max(
      NAV_BUTTON_BASE_SIZE,
      MIN_TOUCH_TARGET_CSS * unitScale
    );
    const boxDisplaySize = getLevelBoxDisplaySize(
      unitScale,
      MIN_TOUCH_TARGET_CSS
    );
    const boxGapX = (panelWidth - 4 * boxDisplaySize) / 5;
    const arrowOffset = Math.min(
      0,
      boxGapX -
        navButtonSize / 2 -
        MIN_CARD_GAP_CSS * unitScale -
        PANEL_ARROW_INSET
    );

    this.previousArrow?.container.destroy(true);
    this.nextArrow?.container.destroy(true);
    this.previousArrow = undefined;
    this.nextArrow = undefined;
    if (LEVEL_PAGE_COUNT > 1) {
      this.previousArrow = this.createPageArrow(
        panelSide + PANEL_ARROW_INSET + arrowOffset,
        height / 2,
        true,
        navButtonSize
      );
      this.nextArrow = this.createPageArrow(
        width - panelSide - PANEL_ARROW_INSET - arrowOffset,
        height / 2,
        false,
        navButtonSize
      );
      this.levelPickerGroup.add([
        this.previousArrow.container,
        this.nextArrow.container,
      ]);
    }

    this.layoutDailyButton(panelWidth, panelTop, unitScale);
    this.layoutSoundControl();
    this.renderPage();
  }

  private layoutDailyButton(
    panelWidth: number,
    panelTop: number,
    unitScale: number
  ): void {
    const button = this.dailyButton;
    const left = this.dailyButtonLeft;
    const middle = this.dailyButtonMiddle;
    const right = this.dailyButtonRight;
    const text = this.dailyButtonText;
    const hitTarget = this.dailyButtonHitTarget;
    if (
      !button ||
      !left ||
      !middle ||
      !right ||
      !text ||
      !hitTarget
    ) {
      return;
    }

    const buttonWidth = Math.min(
      panelWidth * 0.7,
      DAILY_BUTTON_MAX_WIDTH * unitScale
    );
    const topInset = 8 * unitScale;
    const containerGap = 18 * unitScale;
    const availableButtonHeight = Math.max(
      0,
      panelTop - topInset - containerGap
    );
    const buttonHeight = Math.min(
      DAILY_BUTTON_MAX_HEIGHT * unitScale,
      availableButtonHeight
    );
    const edgeWidth = Math.min(buttonHeight, buttonWidth / 3);
    const centerWidth = buttonWidth - edgeWidth * 2;
    const buttonY = panelTop - containerGap - buttonHeight / 2;

    left
      .setDisplaySize(edgeWidth, buttonHeight)
      .setPosition(-buttonWidth / 2 + edgeWidth / 2, 0);
    middle.setDisplaySize(centerWidth, buttonHeight).setPosition(0, 0);
    right
      .setDisplaySize(edgeWidth, buttonHeight)
      .setPosition(buttonWidth / 2 - edgeWidth / 2, 0);
    text.setScale(1).setFontSize(DAILY_BUTTON_TEXT_MEASURE_SIZE);
    const fittedFontSize = Math.min(
      DAILY_BUTTON_TEXT_BASE_SIZE * unitScale,
      (buttonWidth *
        DAILY_BUTTON_TEXT_WIDTH_FACTOR *
        DAILY_BUTTON_TEXT_MEASURE_SIZE) /
        text.width,
      (buttonHeight *
        DAILY_BUTTON_TEXT_HEIGHT_FACTOR *
        DAILY_BUTTON_TEXT_MEASURE_SIZE) /
        text.height
    );
    text.setFontSize(Math.max(1, fittedFontSize));
    hitTarget.setSize(buttonWidth, buttonHeight).setInteractive({
      useHandCursor: true,
    });
    button.setPosition(this.scale.width / 2, buttonY);
  }

  private bindDailyButton(): void {
    const button = this.dailyButton;
    const hitTarget = this.dailyButtonHitTarget;
    if (!button || !hitTarget) {
      return;
    }

    let pressedPointerId: number | undefined;
    hitTarget.on('pointerover', () => {
      if (this.isStartingLevel) {
        return;
      }

      this.dailyButtonPulseTween?.stop();
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scaleX: LEVEL_CARD_HOVER_SCALE_FACTOR,
        scaleY: LEVEL_CARD_HOVER_SCALE_FACTOR,
        duration: LEVEL_CARD_HOVER_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    hitTarget.on('pointerout', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId === pointer.id) {
        pressedPointerId = undefined;
      }
      this.dailyButtonPulseTween?.stop();
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scaleX: 1,
        scaleY: 1,
        duration: DAILY_BUTTON_IDLE_DURATION_MS,
        ease: 'Sine.InOut',
        onComplete: () => this.startDailyButtonIdleAnimation(),
      });
    });
    hitTarget.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId !== undefined || this.isStartingLevel) {
        return;
      }

      pressedPointerId = pointer.id;
      this.dailyButtonPulseTween?.stop();
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scaleX: DAILY_BUTTON_PRESS_SCALE,
        scaleY: DAILY_BUTTON_PRESS_SCALE,
        duration: LEVEL_CARD_PRESS_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    hitTarget.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId !== pointer.id) {
        return;
      }
      pressedPointerId = undefined;
      this.playUiClick();
      this.startDailyChallenge();
    });
    hitTarget.on('pointerupoutside', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId === pointer.id) {
        pressedPointerId = undefined;
      }
      this.dailyButtonPulseTween?.stop();
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scaleX: 1,
        scaleY: 1,
        duration: DAILY_BUTTON_IDLE_DURATION_MS,
        ease: 'Sine.InOut',
        onComplete: () => this.startDailyButtonIdleAnimation(),
      });
    });
  }

  private startDailyButtonIdleAnimation(): void {
    const button = this.dailyButton;
    if (!button || this.isStartingLevel) {
      return;
    }

    this.dailyButtonPulseTween?.stop();
    this.tweens.killTweensOf(button);
    button.setScale(1);
    this.dailyButtonPulseTween = this.tweens.add({
      targets: button,
      scaleX: DAILY_BUTTON_IDLE_SCALE,
      scaleY: DAILY_BUTTON_IDLE_SCALE,
      duration: DAILY_BUTTON_IDLE_DURATION_MS,
      ease: 'Sine.InOut',
      yoyo: true,
      repeat: -1,
    });
  }

  private startDailyChallenge(): void {
    const button = this.dailyButton;
    if (!button || this.isStartingLevel || this.irisTransition.isActive) {
      return;
    }

    this.isStartingLevel = true;
    this.dailyButtonPulseTween?.stop();
    this.tweens.killTweensOf(button);
    button.setScale(1);
    const transitionStarted = this.irisTransition.startClosing(
      { x: button.x, y: button.y },
      () => {
        this.scene.start('Game', {
          dailyChallenge: true,
          openIris: true,
        });
      }
    );
    if (!transitionStarted) {
      this.isStartingLevel = false;
    }
  }

  private playEntranceAnimation(): void {
    const { height } = this.scale;
    this.levelPickerGroup
      .setY(height)
      .setAlpha(0);
    this.tweens.add({
      targets: this.levelPickerGroup,
      y: 0,
      alpha: 1,
      duration: LEVEL_PICKER_ENTRANCE_DURATION_MS,
      ease: 'Back.Out',
    });
  }

  private playDailyButtonEntrance(): void {
    const button = this.dailyButton;
    if (!button) {
      this.input.enabled = true;
      return;
    }

    const targetY = button.y;
    button.setY(-this.scale.height).setAlpha(0).setVisible(true);
    this.tweens.add({
      targets: button,
      y: targetY,
      alpha: 1,
      duration: DAILY_BUTTON_ENTRANCE_DURATION_MS,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.startDailyButtonIdleAnimation();
        this.input.enabled = true;
      },
    });
  }

  private setPageArrowDisabled(
    arrow: PageArrow | undefined,
    disabled: boolean
  ): void {
    if (!arrow) {
      return;
    }

    if (disabled) {
      arrow.background.setTint(LEVEL_NAV_DISABLED_TINT);
      arrow.glyph.setTint(LEVEL_NAV_DISABLED_TINT);
      return;
    }

    arrow.background.clearTint();
    arrow.glyph.clearTint();
  }

  private playSoundButtonEntrance(): void {
    if (!this.soundIcon || !this.soundHitTarget) {
      return;
    }

    const { height } = this.scale;
    const soundY = this.soundIcon.y;
    const soundStartY = height + this.soundHitTarget.height / 2;
    this.soundIcon.setY(soundStartY).setVisible(true);
    this.soundHitTarget.setY(soundStartY).setVisible(true);
    this.tweens.add({
      targets: [this.soundIcon, this.soundHitTarget],
      y: soundY,
      duration: SOUND_BUTTON_ENTRANCE_DURATION_MS,
      ease: 'Sine.Out',
    });
  }

  private createLevelCard(
    levelNumber: number,
    x: number,
    y: number,
    boxDisplaySize: number,
    digitDisplaySize: number
  ): Phaser.GameObjects.Container {
    const card = this.add.container(x, y);
    const levelBox = this.add
      .image(0, 0, LEVEL_BOX_KEY)
      .setDisplaySize(boxDisplaySize, boxDisplaySize);
    const digitScale = digitDisplaySize / LEVEL_DIGIT_BASE_SIZE;
    const digitOffsetX = 13 * digitScale;
    const digitOffsetY = getLevelBoxFaceCenterOffsetY(boxDisplaySize);
    const digits = String(levelNumber)
      .padStart(2, '0')
      .split('')
      .map(Number);
    const digitSprites = digits.map((digit, index) =>
      this.add
        .image(
          index === 0 ? -digitOffsetX : digitOffsetX,
          digitOffsetY,
          LEVEL_DIGITS_KEY,
          digit
        )
        .setDisplaySize(digitDisplaySize, digitDisplaySize)
    );

    card.add([levelBox, ...digitSprites]);
    levelBox.setInteractive({ useHandCursor: true });
    let pressedPointerId: number | undefined;
    let pressedAt = 0;
    let fastClickBounceActive = false;
    let isHovered = false;
    const getReleaseScale = () =>
      isHovered ? LEVEL_CARD_HOVER_SCALE_FACTOR : 1;
    levelBox.on('pointerover', () => {
      isHovered = true;
      this.tweens.killTweensOf(card);
      this.tweens.add({
        targets: card,
        scaleX: LEVEL_CARD_HOVER_SCALE_FACTOR,
        scaleY: LEVEL_CARD_HOVER_SCALE_FACTOR,
        duration: LEVEL_CARD_HOVER_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    levelBox.on('pointerout', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId === pointer.id) {
        pressedPointerId = undefined;
      }

      isHovered = false;
      if (fastClickBounceActive) {
        return;
      }

      this.tweens.killTweensOf(card);
      this.tweens.add({
        targets: card,
        scaleX: 1,
        scaleY: 1,
        duration: LEVEL_CARD_POINTER_OUT_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    levelBox.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (
        pressedPointerId !== undefined ||
        this.isAwaitingFastClickBounce ||
        this.isStartingLevel
      ) {
        return;
      }

      pressedPointerId = pointer.id;
      pressedAt = this.time.now;
      this.tweens.killTweensOf(card);
      const pressedScale = getReleaseScale() * LEVEL_CARD_PRESSED_SCALE_FACTOR;
      this.tweens.add({
        targets: card,
        scaleX: pressedScale,
        scaleY: pressedScale,
        duration: LEVEL_CARD_PRESS_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    levelBox.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId !== pointer.id) {
        return;
      }

      pressedPointerId = undefined;
      const clickDuration = this.time.now - pressedAt;
      const releaseScale = getReleaseScale();
      this.playUiClick();
      if (clickDuration < FAST_CLICK_THRESHOLD_MS) {
        this.isAwaitingFastClickBounce = true;
        fastClickBounceActive = true;
        this.playFastClickBounce(card, releaseScale, () => {
          fastClickBounceActive = false;
          this.isAwaitingFastClickBounce = false;
          this.startLevel(levelNumber);
        });
        return;
      }

      this.tweens.killTweensOf(card);
      this.tweens.add({
        targets: card,
        scaleX: releaseScale,
        scaleY: releaseScale,
        duration: LEVEL_CARD_RELEASE_DURATION_MS,
        ease: 'Back.Out',
      });
      this.startLevel(levelNumber);
    });
    levelBox.on('pointerupoutside', (pointer: Phaser.Input.Pointer) => {
      if (pressedPointerId === pointer.id) {
        pressedPointerId = undefined;
        isHovered = false;
        this.tweens.killTweensOf(card);
        this.tweens.add({
          targets: card,
          scaleX: 1,
          scaleY: 1,
          duration: LEVEL_CARD_POINTER_OUT_DURATION_MS,
          ease: 'Sine.Out',
        });
      }
    });

    return card;
  }

  private playFastClickBounce(
    target: Phaser.GameObjects.Container,
    releaseScale: number,
    onComplete: () => void
  ): void {
    this.tweens.killTweensOf(target);
    const pressedScale = releaseScale * LEVEL_CARD_PRESSED_SCALE_FACTOR;
    this.tweens.add({
      targets: target,
      scaleX: pressedScale,
      scaleY: pressedScale,
      duration: FAST_CLICK_BOUNCE_PRESS_DURATION_MS,
      ease: 'Sine.Out',
      onComplete: () => {
        this.tweens.add({
          targets: target,
          scaleX: releaseScale,
          scaleY: releaseScale,
          duration: FAST_CLICK_BOUNCE_RELEASE_DURATION_MS,
          ease: 'Back.Out',
          onComplete,
        });
      },
    });
  }

  private startLevel(levelNumber: number): void {
    if (
      !PLAYABLE_LEVELS.some((level) => level.number === levelNumber) ||
      this.irisTransition.isActive ||
      this.isStartingLevel
    ) {
      return;
    }

    const focus = this.levelCardCenters.get(levelNumber);
    if (!focus) {
      throw new Error(`Missing level-picker focus point for level ${levelNumber}.`);
    }

    this.isStartingLevel = true;
    const transitionStarted = this.irisTransition.startClosing(focus, () => {
      this.scene.start('Game', { levelNumber, openIris: true });
    });
    if (!transitionStarted) {
      this.isStartingLevel = false;
    }
  }

  private toggleSound(): void {
    this.playUiClick();
    this.soundEnabled = !this.soundEnabled;
    this.sound.setMute(!this.soundEnabled);
    this.soundIcon?.setTexture(
      this.soundEnabled ? 'touch-settings-sound-on' : 'touch-settings-sound-off'
    );
    this.layoutSoundControl();

    if (this.soundIcon) {
      animateSettingsToggleIcon(
        this,
        this.soundIcon,
        this.soundIcon.scaleX,
        this.soundIcon.scaleY
      );
    }

    try {
      window.localStorage.setItem(
        SOUND_STORAGE_KEY,
        this.soundEnabled ? 'on' : 'off'
      );
    } catch (error) {
      console.error('Unable to save sound preference.', error);
    }
  }

  private readSoundPreference(): boolean {
    try {
      return window.localStorage.getItem(SOUND_STORAGE_KEY) !== 'off';
    } catch (error) {
      console.warn('Unable to read sound preference.', error);
      return true;
    }
  }

  private layoutSoundControl(): void {
    if (!this.soundHitTarget || !this.soundIcon) {
      return;
    }

    const { width, height } = this.scale;
    const canvasBounds = this.game.canvas.getBoundingClientRect();
    const canvasWidth =
      canvasBounds.width > 0 ? canvasBounds.width : width;
    const unitScale = this.getCanvasUnitScale();
    const responsiveScale = getResponsiveSettingsScale(canvasWidth);
    const buttonSize =
      SETTINGS_BUTTON_SIZE_CSS * unitScale * responsiveScale;
    const margin =
      SETTINGS_BUTTON_MARGIN_CSS * unitScale * responsiveScale;
    const buttonX = width - margin - buttonSize / 2;
    const buttonY = height - margin - buttonSize / 2;

    this.soundHitTarget
      .setPosition(buttonX, buttonY)
      .setSize(buttonSize, buttonSize)
      .setInteractive({ useHandCursor: true });
    this.soundIcon
      .setPosition(buttonX, buttonY)
      .setDisplaySize(buttonSize, buttonSize);
  }

  private getCanvasUnitScale(): number {
    const { width, height } = this.scale;
    const canvasBounds = this.game.canvas.getBoundingClientRect();
    const canvasWidth = canvasBounds.width > 0 ? canvasBounds.width : width;
    const canvasHeight = canvasBounds.height > 0 ? canvasBounds.height : height;
    return Math.min(width / canvasWidth, height / canvasHeight);
  }

  private playUiClick(): void {
    this.sound.play(LEVEL_PICKER_SOUND, { volume: 0.45 });
  }
}
