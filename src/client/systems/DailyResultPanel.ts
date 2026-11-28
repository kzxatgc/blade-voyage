import * as Phaser from 'phaser';
import { RENDER_DEPTH } from '../../shared/constants.ts';
import { BACKEND_CONFIG } from '../../shared/backendConfig.ts';
import {
  calculateDailyChallengeScore,
  formatDailyChallengeTime,
} from '../../shared/dailyRun.ts';
import type { DailyChallengeRunMetrics } from '../../shared/types.ts';

const PANEL_WIDTH_CSS = 400;
const PANEL_HEIGHT_CSS = 300;
const PANEL_MARGIN_CSS = 18;
const HOME_BUTTON_WIDTH_CSS = 184;
const HOME_BUTTON_HEIGHT_CSS = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type DailyResultPanelActions = {
  onHome: () => void;
  playUiClick: () => void;
  submitResult?: (metrics: DailyChallengeRunMetrics) => Promise<{
    isNewBest: boolean;
    streak: number;
  }>;
};

export class DailyResultPanel {
  private readonly backdrop: Phaser.GameObjects.Rectangle;
  private readonly root: Phaser.GameObjects.Container;
  private readonly panelImage: Phaser.GameObjects.Image;
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly scoreLabel: Phaser.GameObjects.BitmapText;
  private readonly scoreValue: Phaser.GameObjects.BitmapText;
  private readonly timeLabel: Phaser.GameObjects.BitmapText;
  private readonly retriesLabel: Phaser.GameObjects.BitmapText;
  private readonly breakdownLabel: Phaser.GameObjects.BitmapText;
  private readonly statusLabel: Phaser.GameObjects.BitmapText;
  private readonly homeLeft: Phaser.GameObjects.Image;
  private readonly homeMiddle: Phaser.GameObjects.Image;
  private readonly homeRight: Phaser.GameObjects.Image;
  private readonly homeText: Phaser.GameObjects.BitmapText;
  private readonly homeHitTarget: Phaser.GameObjects.Rectangle;
  private destroyed = false;
  private activated = false;

  private readonly handleKeyboard = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' && event.code !== 'Space') {
      return;
    }

    event.preventDefault();
    this.activateHome();
  };

  constructor(
    private readonly scene: Phaser.Scene,
    metrics: DailyChallengeRunMetrics,
    private readonly actions: DailyResultPanelActions
  ) {
    const score = calculateDailyChallengeScore(metrics);
    this.backdrop = scene.add
      .rectangle(0, 0, 1, 1, 0x17121c, 0.78)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_OVERLAY);

    this.panelImage = scene.add.image(0, 0, 'touch-settings-panel');
    this.title = scene.add
      .bitmapText(0, 0, 'touch-settings-font', 'DAILY COMPLETE', 18)
      .setOrigin(0.5);
    this.scoreLabel = scene.add
      .bitmapText(0, 0, 'touch-settings-font', 'SCORE', 12)
      .setOrigin(0.5);
    this.scoreValue = scene.add
      .bitmapText(0, 0, 'touch-settings-font', String(score.total), 34)
      .setOrigin(0.5);
    this.timeLabel = scene.add
      .bitmapText(
        0,
        0,
        'touch-settings-font',
        `TIME  ${formatDailyChallengeTime(metrics.activePlayTimeMs)}`,
        14
      )
      .setOrigin(0.5);
    this.retriesLabel = scene.add
      .bitmapText(
        0,
        0,
        'touch-settings-font',
        `RETRIES  ${metrics.retries}`,
        14
      )
      .setOrigin(0.5);
    const timeFactorPercent = Math.round(score.timeMultiplier * 100);
    const retryFactorPercent = Math.round(score.retryMultiplier * 100);
    this.breakdownLabel = scene.add
      .bitmapText(
        0,
        0,
        'touch-settings-font',
        `TIME ${timeFactorPercent}PCT  RETRIES ${retryFactorPercent}PCT`,
        10
      )
      .setOrigin(0.5);
    this.statusLabel = scene.add
      .bitmapText(0, 0, 'touch-settings-font', 'SAVING...', 11)
      .setOrigin(0.5)
      .setVisible(BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE);
    this.homeLeft = scene.add.image(0, 0, 'daily-button-left');
    this.homeMiddle = scene.add.image(0, 0, 'daily-button-middle');
    this.homeRight = scene.add.image(0, 0, 'daily-button-right');
    this.homeText = scene.add
      .bitmapText(0, 0, 'touch-settings-font', 'HOME', 16)
      .setOrigin(0.5);
    this.homeHitTarget = scene.add
      .rectangle(0, 0, 1, 1, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    this.homeHitTarget.on('pointerup', this.activateHome, this);

    this.root = scene.add
      .container(0, 0, [
        this.panelImage,
        this.title,
        this.scoreLabel,
        this.scoreValue,
        this.timeLabel,
        this.retriesLabel,
        this.breakdownLabel,
        this.statusLabel,
        this.homeLeft,
        this.homeMiddle,
        this.homeRight,
        this.homeText,
        this.homeHitTarget,
      ])
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_RESULT);

    scene.scale.on('resize', this.layout, this);
    scene.input.keyboard?.on('keydown', this.handleKeyboard);
    scene.events.once('shutdown', this.destroy, this);
    this.layout();
    this.root.setAlpha(0);
    scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 180,
      ease: 'Sine.Out',
    });

    void this.submit(metrics);
  }

  private async submit(metrics: DailyChallengeRunMetrics): Promise<void> {
    if (!BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE) {
      this.statusLabel.setVisible(false);
      return;
    }

    try {
      if (this.actions.submitResult) {
        const result = await this.actions.submitResult(metrics);
        if (this.destroyed) {
          return;
        }
        const streakText =
          result.streak === 1 ? '1 DAY' : `${result.streak} DAYS`;
        const prefix = result.isNewBest ? 'NEW BEST' : 'SAVED';
        this.statusLabel.setText(`${prefix}  STREAK ${streakText}`);
        return;
      }

      const response = await fetch('/api/daily/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activePlayTimeMs: metrics.activePlayTimeMs,
          retries: metrics.retries,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data: unknown = await response.json();
      if (
        isRecord(data) &&
        data.type === 'daily-submit' &&
        isRecord(data.stats) &&
        typeof data.stats.streak === 'number'
      ) {
        if (this.destroyed) {
          return;
        }
        const streak = data.stats.streak;
        const streakText = streak === 1 ? '1 DAY' : `${streak} DAYS`;
        const prefix = data.isNewBest === true ? 'NEW BEST' : 'SAVED';
        this.statusLabel.setText(`${prefix}  STREAK ${streakText}`);
        return;
      }

      throw new Error('Invalid response format');
    } catch (error) {
      if (this.destroyed) {
        return;
      }
      console.warn('Failed to save daily challenge result.', error);
      this.statusLabel.setText('SAVE FAILED (OFFLINE)');
    }
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.scene.events.off('shutdown', this.destroy, this);
    this.scene.scale.off('resize', this.layout, this);
    this.scene.input.keyboard?.off('keydown', this.handleKeyboard);
    this.scene.tweens.killTweensOf(this.root);
    this.backdrop.destroy();
    this.root.destroy();
  }

  private readonly layout = (): void => {
    if (this.destroyed) {
      return;
    }

    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const canvasBounds = this.scene.game.canvas.getBoundingClientRect();
    const canvasWidth = canvasBounds.width > 0 ? canvasBounds.width : width;
    const canvasHeight = canvasBounds.height > 0 ? canvasBounds.height : height;
    const unitScale = Math.min(width / canvasWidth, height / canvasHeight);
    const fitScale = Math.min(
      1,
      Math.max(1, canvasWidth - PANEL_MARGIN_CSS * 2) / PANEL_WIDTH_CSS,
      Math.max(1, canvasHeight - PANEL_MARGIN_CSS * 2) / PANEL_HEIGHT_CSS
    );
    const uiScale = unitScale * fitScale;
    const zoom = this.scene.cameras.main.zoom;
    const panelWidth = PANEL_WIDTH_CSS * uiScale;
    const panelHeight = PANEL_HEIGHT_CSS * uiScale;
    const homeWidth = Math.min(
      HOME_BUTTON_WIDTH_CSS * uiScale,
      panelWidth * 0.62
    );
    const homeHeight = HOME_BUTTON_HEIGHT_CSS * uiScale;
    const edgeWidth = Math.min(homeHeight, homeWidth / 3);
    const buttonY = panelHeight / 2 - 38 * uiScale;

    this.backdrop
      .setPosition(width / 2, height / 2)
      .setSize(width, height)
      .setScale(1 / zoom);
    this.root.setPosition(width / 2, height / 2).setScale(1 / zoom);
    this.panelImage.setPosition(0, 0).setDisplaySize(panelWidth, panelHeight);
    this.title
      .setPosition(0, -104 * uiScale)
      .setFontSize(Math.max(1, 18 * uiScale));
    this.scoreLabel
      .setPosition(0, -74 * uiScale)
      .setFontSize(Math.max(1, 12 * uiScale));
    this.scoreValue
      .setPosition(0, -42 * uiScale)
      .setFontSize(Math.max(1, 32 * uiScale));
    this.timeLabel
      .setPosition(0, -5 * uiScale)
      .setFontSize(Math.max(1, 13 * uiScale));
    this.retriesLabel
      .setPosition(0, 16 * uiScale)
      .setFontSize(Math.max(1, 13 * uiScale));
    this.breakdownLabel
      .setPosition(0, 38 * uiScale)
      .setFontSize(Math.max(1, 10 * uiScale));
    this.statusLabel
      .setPosition(0, 58 * uiScale)
      .setFontSize(Math.max(1, 11 * uiScale))
      .setVisible(BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE);

    this.homeLeft
      .setPosition(-homeWidth / 2 + edgeWidth / 2, buttonY)
      .setDisplaySize(edgeWidth, homeHeight);
    this.homeMiddle
      .setPosition(0, buttonY)
      .setDisplaySize(homeWidth - edgeWidth * 2, homeHeight);
    this.homeRight
      .setPosition(homeWidth / 2 - edgeWidth / 2, buttonY)
      .setDisplaySize(edgeWidth, homeHeight);
    this.homeText
      .setPosition(0, buttonY)
      .setFontSize(Math.max(1, 16 * uiScale));
    this.homeHitTarget
      .setPosition(0, buttonY)
      .setSize(homeWidth, homeHeight)
      .setInteractive({ useHandCursor: true });
  };

  private readonly activateHome = (): void => {
    if (this.activated || this.destroyed) {
      return;
    }
    this.activated = true;
    this.actions.playUiClick();
    this.actions.onHome();
  };
}
