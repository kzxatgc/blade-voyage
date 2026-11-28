import * as Phaser from 'phaser';
import { RENDER_DEPTH } from '../../shared/constants.ts';
import { BACKEND_CONFIG } from '../../shared/backendConfig.ts';
import type { DailyLeaderboardEntry } from '../../shared/api.ts';
import type { DailyChallengeRunMetrics } from '../../shared/types.ts';

const PANEL_WIDTH_CSS = 400;
const PANEL_HEIGHT_CSS = 300;
const PANEL_MARGIN_CSS = 18;
const HOME_BUTTON_SIZE_CSS = 32;
const LEADERBOARD_ROW_COUNT = 5;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLeaderboardEntries(value: unknown): DailyLeaderboardEntry[] {
  if (
    !isRecord(value) ||
    value.type !== 'daily-leaderboard' ||
    !Array.isArray(value.entries)
  ) {
    throw new Error('Invalid leaderboard response format');
  }

  const entries: DailyLeaderboardEntry[] = [];
  for (const entry of value.entries) {
    if (
      !isRecord(entry) ||
      typeof entry.rank !== 'number' ||
      !Number.isSafeInteger(entry.rank) ||
      typeof entry.name !== 'string' ||
      typeof entry.score !== 'number' ||
      !Number.isFinite(entry.score) ||
      typeof entry.streak !== 'number' ||
      !Number.isSafeInteger(entry.streak)
    ) {
      throw new Error('Invalid leaderboard entry format');
    }

    entries.push({
      rank: entry.rank,
      name: entry.name,
      score: entry.score,
      streak: entry.streak,
    });
  }

  return entries;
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
  private readonly title: Phaser.GameObjects.Text;
  private readonly tableHeader: Phaser.GameObjects.Text;
  private readonly leaderboardRows: Phaser.GameObjects.Text[];
  private readonly statusLabel: Phaser.GameObjects.Text;
  private readonly homeButton: Phaser.GameObjects.Image;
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
    const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Press Start 2P", monospace',
      color: '#e5a078',
      stroke: '#34202b',
      strokeThickness: 2,
      align: 'center',
    };

    this.backdrop = scene.add
      .rectangle(0, 0, 1, 1, 0x17121c, 0.78)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_OVERLAY);

    this.panelImage = scene.add.image(0, 0, 'touch-settings-panel');
    this.title = scene.add
      .text(0, 0, 'DAILY COMPLETE', { ...textStyle, fontSize: '12px' })
      .setOrigin(0.5);
    this.tableHeader = scene.add
      .text(0, 0, 'RANK  NAME       SCORE STREAK', {
        ...textStyle,
        fontSize: '6px',
        color: '#f2c284',
      })
      .setOrigin(0.5);
    this.leaderboardRows = Array.from({ length: LEADERBOARD_ROW_COUNT }, () =>
      scene.add
        .text(0, 0, '', { ...textStyle, fontSize: '6px' })
        .setOrigin(0.5)
        .setVisible(false)
    );
    this.statusLabel = scene.add
      .text(0, 0, 'SAVING...', { ...textStyle, fontSize: '7px' })
      .setOrigin(0.5)
      .setVisible(BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE);
    this.homeButton = scene.add.image(0, 0, 'touch-settings-home');
    this.homeHitTarget = scene.add
      .rectangle(0, 0, 1, 1, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    this.homeHitTarget.on('pointerup', this.activateHome, this);

    this.root = scene.add
      .container(0, 0, [
        this.panelImage,
        this.title,
        this.tableHeader,
        ...this.leaderboardRows,
        this.statusLabel,
        this.homeButton,
        this.homeHitTarget,
      ])
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_RESULT);

    scene.scale.on('resize', this.layout, this);
    scene.input.keyboard?.on('keydown', this.handleKeyboard);
    scene.events.once('shutdown', this.destroy, this);
    this.layout();
    void scene.game.canvas.ownerDocument.fonts
      .load('8px "Press Start 2P"')
      .then(() => {
        if (this.destroyed) {
          return;
        }

        [
          this.title,
          this.tableHeader,
          ...this.leaderboardRows,
          this.statusLabel,
        ].forEach((label) => label.setText(label.text));
      })
      .catch((error: unknown) => {
        console.warn('Failed to load the leaderboard font.', error);
      });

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
      this.showMessage('LEADERBOARD OFFLINE');
      return;
    }

    try {
      if (this.actions.submitResult) {
        await this.actions.submitResult(metrics);
      } else {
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
        if (!isRecord(data) || data.type !== 'daily-submit') {
          throw new Error('Invalid daily submission response format');
        }
      }

      if (this.destroyed) {
        return;
      }
      this.statusLabel.setText('LOADING LEADERBOARD...');
      await this.loadLeaderboard();
    } catch (error) {
      if (this.destroyed) {
        return;
      }
      console.warn('Failed to save or load daily leaderboard.', error);
      this.showMessage('LEADERBOARD FAILED');
    }
  }

  private async loadLeaderboard(): Promise<void> {
    const response = await fetch('/api/daily/leaderboard');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data: unknown = await response.json();
    const entries = parseLeaderboardEntries(data);
    if (this.destroyed) {
      return;
    }

    this.leaderboardRows.forEach((row, index) => {
      const entry = entries[index];
      if (!entry) {
        row.setVisible(false);
        return;
      }

      const name = entry.name.slice(0, 10).toUpperCase().padEnd(10);
      const rank = String(entry.rank).padStart(2);
      const score = String(entry.score).padStart(6);
      const streak = `${String(entry.streak).padStart(3)}D`;
      row.setText(`${rank}  ${name} ${score} ${streak}`).setVisible(true);
    });

    if (entries.length === 0) {
      this.showMessage('NO SCORES YET');
    } else {
      this.statusLabel.setVisible(false);
    }
  }

  private showMessage(message: string): void {
    this.leaderboardRows.forEach((row) => row.setVisible(false));
    this.statusLabel.setText(message).setVisible(true);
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

    this.backdrop
      .setPosition(width / 2, height / 2)
      .setSize(width, height)
      .setScale(1 / zoom);
    this.root.setPosition(width / 2, height / 2).setScale(1 / zoom);
    this.panelImage.setPosition(0, 0).setDisplaySize(panelWidth, panelHeight);
    this.title
      .setPosition(0, -104 * uiScale)
      .setFontSize(Math.max(1, 12 * uiScale));
    this.tableHeader
      .setPosition(0, -70 * uiScale)
      .setFontSize(Math.max(1, 6 * uiScale));
    this.leaderboardRows.forEach((row, index) => {
      row
        .setPosition(0, (-46 + index * 21) * uiScale)
        .setFontSize(Math.max(1, 6 * uiScale));
    });
    this.statusLabel
      .setPosition(0, 82 * uiScale)
      .setFontSize(Math.max(1, 7 * uiScale));

    const homeY = panelHeight / 2 - 25 * uiScale;
    this.homeButton
      .setPosition(0, homeY)
      .setDisplaySize(
        HOME_BUTTON_SIZE_CSS * uiScale,
        HOME_BUTTON_SIZE_CSS * uiScale
      );
    this.homeHitTarget
      .setPosition(0, homeY)
      .setSize(52 * uiScale, 44 * uiScale)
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
