import * as Phaser from 'phaser';
import { attachMenuPopParticles } from '../systems/MenuPopParticles';

const TITLE_HERO_KEY = 'title-hero-perspective';
const TITLE_NEXT_KEY = 'title-next';
const TITLE_NEXT_PRESSED_KEY = 'title-next-pressed';
const TITLE_CLICK_SOUND = 'settings-click';
const PLAY_BUTTON_PRESSED_SCALE_FACTOR = 0.85;
const PLAY_BUTTON_PRESS_DURATION_MS = 89;
const PLAY_BUTTON_RELEASE_DURATION_MS = 169;
const TITLE_EXIT_DURATION_MS = 839;
const TITLE_GROUP_BOTTOM_EXTENT = 175;
const TITLE_EXIT_SAFE_MARGIN = 8;

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  create() {
    const { width, height } = this.scale;
    const centerX = width / 2;
    const centerY = height / 2;
    const entranceY = centerY + height * 0.42;

    this.add
      .image(centerX, centerY, 'background')
      .setScrollFactor(0)
      .setDisplaySize(width, height)
      .setDepth(0);

    attachMenuPopParticles(this, {
      depth: 5,
    });

    const titleGroup = this.add
      .container(centerX, entranceY)
      .setDepth(1)
      .setAlpha(0);
    const hero = this.add
      .image(-70, -10, TITLE_HERO_KEY)
      .setDisplaySize(360, 360);
    const nextButton = this.add
      .image(172, 65, TITLE_NEXT_KEY)
      .setDisplaySize(224, 224);
    const nextButtonScaleX = nextButton.scaleX;
    const nextButtonScaleY = nextButton.scaleY;
    const floatGroup = this.add.container(0, 0, [hero, nextButton]);
    titleGroup.add(floatGroup);

    this.tweens.add({
      targets: floatGroup,
      y: -6,
      duration: 1800,
      ease: 'Sine.InOut',
      yoyo: true,
      repeat: -1,
    });

    let isStarting = false;
    const startTitleExit = () => {
      this.tweens.add({
        targets: titleGroup,
        y: -TITLE_GROUP_BOTTOM_EXTENT - TITLE_EXIT_SAFE_MARGIN,
        duration: TITLE_EXIT_DURATION_MS,
        ease: 'Sine.In',
        onComplete: () => this.scene.start('LevelSelectScene'),
      });
    };
    const startGame = () => {
      if (isStarting) {
        return;
      }

      isStarting = true;
      this.sound.play(TITLE_CLICK_SOUND, { volume: 0.45 });
      this.input.enabled = false;
      this.tweens.killTweensOf(nextButton);
      nextButton.setTexture(TITLE_NEXT_PRESSED_KEY);
      this.tweens.add({
        targets: nextButton,
        scaleX: nextButtonScaleX * PLAY_BUTTON_PRESSED_SCALE_FACTOR,
        scaleY: nextButtonScaleY * PLAY_BUTTON_PRESSED_SCALE_FACTOR,
        duration: PLAY_BUTTON_PRESS_DURATION_MS,
        ease: 'Sine.Out',
        onComplete: () => {
          nextButton.setTexture(TITLE_NEXT_KEY);
          this.tweens.add({
            targets: nextButton,
            scaleX: nextButtonScaleX,
            scaleY: nextButtonScaleY,
            duration: PLAY_BUTTON_RELEASE_DURATION_MS,
            ease: 'Sine.Out',
            onComplete: startTitleExit,
          });
        },
      });
    };
    const showDefaultButton = () => {
      if (isStarting) {
        return;
      }

      this.tweens.killTweensOf(nextButton);
      nextButton.setTexture(TITLE_NEXT_KEY);
      this.tweens.add({
        targets: nextButton,
        scaleX: nextButtonScaleX,
        scaleY: nextButtonScaleY,
        duration: PLAY_BUTTON_RELEASE_DURATION_MS,
        ease: 'Sine.Out',
      });
    };

    nextButton.on('pointerdown', () => {
      if (isStarting) {
        return;
      }

      this.tweens.killTweensOf(nextButton);
      nextButton.setTexture(TITLE_NEXT_PRESSED_KEY);
      this.tweens.add({
        targets: nextButton,
        scaleX: nextButtonScaleX * PLAY_BUTTON_PRESSED_SCALE_FACTOR,
        scaleY: nextButtonScaleY * PLAY_BUTTON_PRESSED_SCALE_FACTOR,
        duration: PLAY_BUTTON_PRESS_DURATION_MS,
        ease: 'Sine.Out',
      });
    });
    nextButton.on('pointerup', startGame);
    nextButton.on('pointerout', showDefaultButton);
    nextButton.on('pointerupoutside', showDefaultButton);

    this.tweens.add({
      targets: titleGroup,
      y: centerY,
      alpha: 1,
      duration: 800,
      ease: 'Back.Out',
      onComplete: () => {
        nextButton.setInteractive({ useHandCursor: true });
        this.input.keyboard?.on('keydown-ENTER', startGame);
        this.input.keyboard?.on('keydown-SPACE', startGame);
      },
    });
  }
}
