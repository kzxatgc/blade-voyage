import * as Phaser from 'phaser';
import { RENDER_DEPTH } from '../../shared/constants.ts';
import { BACKEND_CONFIG } from '../../shared/backendConfig.ts';
import type { DailyLeaderboardPreviewCase } from '../../shared/debug.ts';
import type { DailyLeaderboardEntry } from '../../shared/api.ts';
import type { DailyChallengeRunMetrics } from '../../shared/types.ts';
import {
  animateSettingsToggleIcon,
  SETTINGS_BUTTON_SIZE_CSS,
} from './SettingsUI.ts';
import type { IrisFocus } from './IrisTransition.ts';
import { formatLeaderboardRank } from './formatLeaderboardRank.ts';

const PANEL_SCALE = 1.75;
const PANEL_WIDTH_CSS = Math.round(400 * PANEL_SCALE);
const PANEL_HEIGHT_CSS = Math.round(300 * PANEL_SCALE);
const PANEL_CONTENT_VERTICAL_OFFSET_RATIO = 0.03;
const PANEL_MARGIN_CSS = 18;
const PANEL_TARGET_HEIGHT_RATIO = 0.9;
const HOME_STATUS_GAP_CSS = 8;
const LEADERBOARD_ROW_COUNT = 7;
const LEADERBOARD_FONT_KEY = 'daily-leaderboard-font';
const LEADERBOARD_TEXT_COLOR = 0x000000;
const LEADERBOARD_PLAYER_TEXT_COLOR = 0x3b2618;
const LEADERBOARD_ALERT_TEXT_COLOR = 0x8b1e1e;
const LEADERBOARD_FONT_BASE_SIZE = 32;
const LEADERBOARD_FONT_ADVANCE = 26;
const LEADERBOARD_TITLE_FONT_SIZE_CSS = 42;
const LEADERBOARD_HEADER_FONT_SIZE_CSS = 22;
const LEADERBOARD_ROW_FONT_SIZE_CSS = 22;
const LEADERBOARD_STATUS_FONT_SIZE_CSS = 20;
const LEADERBOARD_FAILURE_FONT_SIZE_CSS = 32;
const LEADERBOARD_TEXT_MARGIN_CSS = 52;
const LEADERBOARD_NAME_TOOLTIP_FONT_SIZE_CSS = 16;
const LEADERBOARD_NAME_TOOLTIP_PADDING_X_CSS = 12;
const LEADERBOARD_NAME_TOOLTIP_PADDING_Y_CSS = 8;
const LEADERBOARD_NAME_TOOLTIP_GAP_CSS = 4;
const LEADERBOARD_NAME_TOOLTIP_BACKGROUND_COLOR = 0xf0d29a;
const LEADERBOARD_NAME_TOOLTIP_TEXT_COLOR = 0x17121c;
const LEADERBOARD_COLUMN_CHARACTER_COUNT = 32;
const LEADERBOARD_COLUMN_ANCHOR_OFFSETS = {
  rank: 4,
  name: 6,
  score: 25,
  streak: 26,
} as const;
const LEADERBOARD_TEXT_SCALE_X =
  (PANEL_WIDTH_CSS - LEADERBOARD_TEXT_MARGIN_CSS * 2) /
  (LEADERBOARD_COLUMN_CHARACTER_COUNT *
    LEADERBOARD_HEADER_FONT_SIZE_CSS *
    LEADERBOARD_FONT_ADVANCE /
    LEADERBOARD_FONT_BASE_SIZE);
const LEADERBOARD_COLUMN_WIDTH_CSS =
  LEADERBOARD_COLUMN_CHARACTER_COUNT *
  LEADERBOARD_HEADER_FONT_SIZE_CSS *
  (LEADERBOARD_FONT_ADVANCE / LEADERBOARD_FONT_BASE_SIZE) *
  LEADERBOARD_TEXT_SCALE_X;

type LeaderboardDisplayRow =
  | { type: 'entry'; entry: DailyLeaderboardEntry }
  | { type: 'gap' };

type LeaderboardColumnTexts = {
  rank: Phaser.GameObjects.BitmapText;
  name: Phaser.GameObjects.BitmapText;
  score: Phaser.GameObjects.BitmapText;
  streak: Phaser.GameObjects.BitmapText;
};

type OverflowingNameRow = {
  fullName: string;
  index: number;
  isCurrentPlayer: boolean;
};

function getLeaderboardColumnTexts(
  columns: LeaderboardColumnTexts
): Phaser.GameObjects.BitmapText[] {
  return [columns.rank, columns.name, columns.score, columns.streak];
}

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
      !Number.isSafeInteger(entry.streak) ||
      (entry.isCurrentPlayer !== undefined &&
        typeof entry.isCurrentPlayer !== 'boolean')
    ) {
      throw new Error('Invalid leaderboard entry format');
    }

    entries.push({
      rank: entry.rank,
      name: entry.name,
      score: entry.score,
      streak: entry.streak,
      ...(entry.isCurrentPlayer === true ? { isCurrentPlayer: true } : {}),
    });
  }

  return entries;
}

export type DailyResultPanelActions = {
  onHome: (focus: IrisFocus) => void;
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
  private readonly tableHeaders: LeaderboardColumnTexts;
  private readonly leaderboardRows: LeaderboardColumnTexts[];
  private readonly statusLabel: Phaser.GameObjects.BitmapText;
  private readonly ellipsisGraphics: Phaser.GameObjects.Graphics;
  private readonly homeButton: Phaser.GameObjects.Image;
  private readonly fullNameTooltipBackground: Phaser.GameObjects.Rectangle;
  private readonly fullNameTooltipText: Phaser.GameObjects.BitmapText;
  private readonly canvas: HTMLCanvasElement;
  private uiScale = 1;
  private contentVerticalOffset = 0;
  private fullNameTooltip: OverflowingNameRow | undefined;
  private homeSize = 0;
  private homeFocus: IrisFocus = { x: 0, y: 0 };
  private pressedPointerId: number | undefined;
  private destroyed = false;
  private activated = false;
  private gapRowIndex: number | undefined;
  private overflowingNameRows: OverflowingNameRow[] = [];
  private statusPlacement: 'center' | 'bottom' = 'bottom';

  private readonly handleKeyboard = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' && event.code !== 'Space') {
      return;
    }

    event.preventDefault();
    this.pressHome();
    this.activateHome();
  };

  private readonly handlePointerDown = (
    event: PointerEvent
  ): void => {
    if (this.destroyed || this.activated || this.pressedPointerId !== undefined) {
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    const point = this.getCanvasPoint(event);
    if (!point) {
      return;
    }

    if (this.isHomeButtonPoint(point)) {
      this.hideFullNameTooltip();
      event.preventDefault();
      this.pressedPointerId = event.pointerId;
      this.canvas.setPointerCapture(event.pointerId);
      this.pressHome();
      return;
    }

    const truncatedNameRow = this.getTruncatedNameAtPoint(point);
    if (truncatedNameRow) {
      event.preventDefault();
      this.fullNameTooltip = truncatedNameRow;
      this.layout();
    } else {
      this.hideFullNameTooltip();
    }
  };

  private readonly handlePointerUp = (
    event: PointerEvent
  ): void => {
    if (event.pointerId !== this.pressedPointerId) {
      return;
    }

    this.pressedPointerId = undefined;
    const point = this.getCanvasPoint(event);
    if (point && this.isHomeButtonPoint(point)) {
      this.activateHome();
    }
  };

  private readonly handlePointerCancel = (
    event: PointerEvent
  ): void => {
    if (event.pointerId === this.pressedPointerId) {
      this.pressedPointerId = undefined;
    }
  };

  constructor(
    private readonly scene: Phaser.Scene,
    metrics: DailyChallengeRunMetrics | undefined,
    private readonly actions: DailyResultPanelActions,
    previewCase?: DailyLeaderboardPreviewCase
  ) {
    this.backdrop = scene.add
      .rectangle(0, 0, 1, 1, 0x17121c, 0.78)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_OVERLAY);

    this.panelImage = scene.add.image(0, 0, 'touch-settings-panel');
    this.title = scene.add
      .bitmapText(
        0,
        0,
        LEADERBOARD_FONT_KEY,
        'DAILY COMPLETE',
        LEADERBOARD_TITLE_FONT_SIZE_CSS
      )
      .setOrigin(0.5)
      .setTint(LEADERBOARD_TEXT_COLOR);
    const createColumnText = (
      text: string,
      fontSize: number,
      originX: number,
      visible = true
    ) =>
      scene.add
        .bitmapText(0, 0, LEADERBOARD_FONT_KEY, text, fontSize)
        .setOrigin(originX, 0.5)
        .setScale(LEADERBOARD_TEXT_SCALE_X, 1)
        .setTint(LEADERBOARD_TEXT_COLOR)
        .setVisible(visible);
    this.tableHeaders = {
      rank: createColumnText('RANK', LEADERBOARD_HEADER_FONT_SIZE_CSS, 1),
      name: createColumnText('NAME', LEADERBOARD_HEADER_FONT_SIZE_CSS, 0),
      score: createColumnText('SCORE', LEADERBOARD_HEADER_FONT_SIZE_CSS, 1),
      streak: createColumnText('STREAK', LEADERBOARD_HEADER_FONT_SIZE_CSS, 0),
    };
    this.leaderboardRows = Array.from({ length: LEADERBOARD_ROW_COUNT }, () => ({
      rank: createColumnText('', LEADERBOARD_ROW_FONT_SIZE_CSS, 1, false),
      name: createColumnText('', LEADERBOARD_ROW_FONT_SIZE_CSS, 0, false),
      score: createColumnText('', LEADERBOARD_ROW_FONT_SIZE_CSS, 1, false),
      streak: createColumnText('', LEADERBOARD_ROW_FONT_SIZE_CSS, 0, false),
    }));
    this.statusLabel = scene.add
      .bitmapText(
        0,
        0,
        LEADERBOARD_FONT_KEY,
        'SAVING',
        LEADERBOARD_STATUS_FONT_SIZE_CSS
      )
      .setOrigin(0.5)
      .setTint(LEADERBOARD_TEXT_COLOR)
      .setVisible(BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE);
    this.ellipsisGraphics = scene.add.graphics().setVisible(false);
    this.homeButton = scene.add.image(0, 0, 'touch-settings-home');
    this.fullNameTooltipBackground = scene.add
      .rectangle(
        0,
        0,
        1,
        1,
        LEADERBOARD_NAME_TOOLTIP_BACKGROUND_COLOR,
        0.82
      )
      .setOrigin(0.5)
      .setStrokeStyle(4, LEADERBOARD_NAME_TOOLTIP_TEXT_COLOR, 1)
      .setVisible(false);
    this.fullNameTooltipText = scene.add
      .bitmapText(
        0,
        0,
        LEADERBOARD_FONT_KEY,
        '',
        LEADERBOARD_NAME_TOOLTIP_FONT_SIZE_CSS
      )
      .setOrigin(0.5)
      .setScale(LEADERBOARD_TEXT_SCALE_X, 1)
      .setTint(LEADERBOARD_NAME_TOOLTIP_TEXT_COLOR)
      .setVisible(false);
    this.canvas = scene.game.canvas;

    this.root = scene.add
      .container(0, 0, [
        this.panelImage,
        this.title,
        ...getLeaderboardColumnTexts(this.tableHeaders),
        ...this.leaderboardRows.flatMap(getLeaderboardColumnTexts),
        this.ellipsisGraphics,
        this.statusLabel,
        this.homeButton,
        this.fullNameTooltipBackground,
        this.fullNameTooltipText,
      ])
      .setScrollFactor(0)
      .setDepth(RENDER_DEPTH.HUD_RESULT);

    scene.scale.on('resize', this.layout, this);
    scene.input.keyboard?.on('keydown', this.handleKeyboard);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    scene.events.once('shutdown', this.destroy, this);
    this.layout();

    this.root.setAlpha(0);
    scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 180,
      ease: 'Sine.Out',
    });

    if (metrics) {
      void this.submit(metrics);
    } else if (previewCase !== undefined && previewCase !== 0) {
      this.showDebugLeaderboardPreview(previewCase);
    } else {
      this.statusLabel.setText('LOADING LEADERBOARD');
      void this.loadLeaderboard().catch((error: unknown) => {
        if (this.destroyed) {
          return;
        }
        console.warn('Failed to load daily leaderboard preview.', error);
        this.showMessage(
          'LEADERBOARD FAILED',
          'center',
          false,
          'FAILED'
        );
      });
    }
  }

  private async submit(metrics: DailyChallengeRunMetrics): Promise<void> {
    if (!BACKEND_CONFIG.ENABLE_REDIS_PERSISTENCE) {
      this.showMessage('LEADERBOARD OFFLINE', 'center', true, 'OFFLINE');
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

        if (response.status === 401) {
          if (this.destroyed) {
            return;
          }
          this.statusLabel.setText('LOADING LEADERBOARD');
          await this.loadLeaderboard();
          if (this.destroyed) {
            return;
          }
          this.showBottomNotice('LOG IN TO SAVE SCORE', 'LOG IN');
          return;
        }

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
      this.statusLabel.setText('LOADING LEADERBOARD');
      await this.loadLeaderboard();
    } catch (error) {
      if (this.destroyed) {
        return;
      }
      console.warn('Failed to save or load daily leaderboard.', error);
      this.showMessage(
        'LEADERBOARD FAILED',
        'center',
        false,
        'FAILED'
      );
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

    this.showLeaderboardEntries(entries);
  }

  private showDebugLeaderboardPreview(
    previewCase: Exclude<DailyLeaderboardPreviewCase, 0>
  ): void {
    switch (previewCase) {
      case 1:
        this.showLeaderboardEntries([
          { rank: 1, name: 'captain', score: 1450, streak: 12 },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          {
            rank: 3,
            name: 'seafox',
            score: 1180,
            streak: 21,
            isCurrentPlayer: true,
          },
          { rank: 4, name: 'deepdiver', score: 1050, streak: 10 },
          { rank: 5, name: 'firstmate', score: 940, streak: 7 },
          { rank: 6, name: 'shortname', score: 820, streak: 4 },
          { rank: 7, name: 'lastmate', score: 720, streak: 2 },
        ]);
        return;
      case 2:
        this.showLeaderboardEntries([
          { rank: 1, name: 'captain', score: 1450, streak: 12 },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          { rank: 3, name: 'seafox', score: 1180, streak: 21 },
          { rank: 70, name: 'deepdiver', score: 740, streak: 5 },
          {
            rank: 71,
            name: 'lastmate',
            score: 720,
            streak: 2,
            isCurrentPlayer: true,
          },
        ]);
        return;
      case 3:
        this.showLeaderboardEntries([
          { rank: 1, name: 'captain', score: 1450, streak: 12 },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          { rank: 3, name: 'seafox', score: 1180, streak: 21 },
          { rank: 6, name: 'deepdiver', score: 760, streak: 6 },
          {
            rank: 7,
            name: 'yourname',
            score: 740,
            streak: 5,
            isCurrentPlayer: true,
          },
          { rank: 8, name: 'nextmate', score: 720, streak: 2 },
        ]);
        return;
      case 4:
        this.showLeaderboardEntries([
          { rank: 1, name: 'extraordinarilylongname', score: 1450, streak: 12 },
          { rank: 2, name: 'tenletters', score: 1320, streak: 8 },
          { rank: 3, name: 'tiny', score: 1180, streak: 21 },
          {
            rank: 4,
            name: 'anotherverylongplayer',
            score: 1050,
            streak: 10,
            isCurrentPlayer: true,
          },
          { rank: 5, name: 'name with spaces', score: 940, streak: 7 },
          { rank: 6, name: 'shortname', score: 820, streak: 4 },
        ]);
        return;
      case 5:
        this.showMessage(
          'LEADERBOARD FAILED',
          'center',
          false,
          'FAILED'
        );
        return;
      case 6:
        this.showMessage('LEADERBOARD OFFLINE', 'center', true, 'OFFLINE');
        return;
      case 7:
        this.showLeaderboardEntries([
          {
            rank: 1,
            name: 'captain',
            score: 1450,
            streak: 12,
          },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          { rank: 3, name: 'seafox', score: 1180, streak: 21 },
          { rank: 9998, name: 'fifthmate', score: 999995, streak: 995 },
          {
            rank: 9999,
            name: 'fourthmate',
            score: 999996,
            streak: 996,
            isCurrentPlayer: true,
          },
          { rank: 10000, name: 'nextmate', score: 999994, streak: 994 },
          { rank: 9998, name: 'fifthmate', score: 999995, streak: 995 },
          { rank: 9999, name: 'sixthmate', score: 999994, streak: 994 },
        ]);
        return;
      case 8:
        this.showLeaderboardEntries([
          { rank: 1, name: 'captain', score: 1450, streak: 12 },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          { rank: 3, name: 'seafox', score: 1180, streak: 21 },
          {
            rank: 999_999_999,
            name: 'rankabove',
            score: 940,
            streak: 7,
          },
          {
            rank: 1_000_000_000,
            name: 'oneb',
            score: 820,
            streak: 4,
            isCurrentPlayer: true,
          },
          {
            rank: 1_000_000_001,
            name: 'nextmate',
            score: 810,
            streak: 3,
          },
        ]);
        return;
      case 9:
        this.showLeaderboardEntries([
          { rank: 1, name: 'captain', score: 1450, streak: 12 },
          { rank: 2, name: 'voyager', score: 1320, streak: 8 },
          { rank: 3, name: 'seafox', score: 1180, streak: 21 },
          { rank: 4, name: 'deepdiver', score: 1050, streak: 10 },
          { rank: 5, name: 'firstmate', score: 940, streak: 7 },
          {
            rank: 6,
            name: 'yourname',
            score: 820,
            streak: 4,
            isCurrentPlayer: true,
          },
          { rank: 7, name: 'nextmate', score: 800, streak: 3 },
        ]);
        return;
      default:
        throw new Error(`Unknown daily leaderboard preview case: ${previewCase}`);
    }
  }

  private showLeaderboardEntries(entries: DailyLeaderboardEntry[]): void {
    this.hideFullNameTooltip();
    getLeaderboardColumnTexts(this.tableHeaders).forEach((header) =>
      header.setVisible(true)
    );
    if (entries.length === 0) {
      this.showMessage('NO SCORES YET');
    } else {
      this.statusLabel.setVisible(false);
    }

    const displayRows: LeaderboardDisplayRow[] = [];
    entries.forEach((entry, index) => {
      const previous = entries[index - 1];
      if (previous && entry.rank > previous.rank + 1) {
        displayRows.push({ type: 'gap' });
      }
      displayRows.push({ type: 'entry', entry });
    });
    const gapRowIndex = displayRows.findIndex((row) => row.type === 'gap');
    this.gapRowIndex = gapRowIndex < 0 ? undefined : gapRowIndex;
    this.overflowingNameRows = [];
    this.leaderboardRows.forEach((row, index) => {
      const displayRow = displayRows[index];
      if (displayRow?.type !== 'entry') {
        getLeaderboardColumnTexts(row).forEach((column) =>
          column.setVisible(false)
        );
        return;
      }

      const normalizedName = displayRow.entry.name
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ');
      const hasOverflowingName = normalizedName.length > 10;
      const name = hasOverflowingName
        ? normalizedName.slice(0, 7)
        : normalizedName;
      if (hasOverflowingName) {
        this.overflowingNameRows.push({
          fullName: displayRow.entry.name,
          index,
          isCurrentPlayer: displayRow.entry.isCurrentPlayer === true,
        });
      }
      const rank = formatLeaderboardRank(displayRow.entry.rank);
      const score = String(displayRow.entry.score);
      const streak = String(displayRow.entry.streak);
      const textColor = displayRow.entry.isCurrentPlayer
        ? LEADERBOARD_PLAYER_TEXT_COLOR
        : LEADERBOARD_TEXT_COLOR;
      row.rank.setText(rank);
      row.name.setText(name);
      row.score.setText(score);
      row.streak.setText(streak);
      getLeaderboardColumnTexts(row).forEach((column) => {
        column.setTint(textColor).setVisible(true);
      });
    });
    this.drawEllipsis();
  }

  private showMessage(
    message: string,
    placement: 'center' | 'bottom' = 'bottom',
    showHeader = true,
    highlightedWord?: 'FAILED' | 'OFFLINE'
  ): void {
    this.hideFullNameTooltip();
    this.leaderboardRows.forEach((row) => {
      getLeaderboardColumnTexts(row).forEach((column) =>
        column.setVisible(false)
      );
    });
    this.gapRowIndex = undefined;
    this.overflowingNameRows = [];
    this.ellipsisGraphics.clear().setVisible(false);
    getLeaderboardColumnTexts(this.tableHeaders).forEach((header) =>
      header.setVisible(showHeader)
    );
    this.applyStatusLabel(message, placement, highlightedWord);
  }

  private showBottomNotice(message: string, highlightedWord?: string): void {
    this.applyStatusLabel(message, 'bottom', highlightedWord);
  }

  private applyStatusLabel(
    message: string,
    placement: 'center' | 'bottom',
    highlightedWord?: string
  ): void {
    this.statusLabel.setCharacterTint(0, -1);
    this.statusLabel
      .setText(message)
      .setTint(LEADERBOARD_TEXT_COLOR)
      .setVisible(true);
    if (highlightedWord) {
      this.statusLabel.setWordTint(
        highlightedWord,
        1,
        Phaser.TintModes.MULTIPLY,
        LEADERBOARD_ALERT_TEXT_COLOR
      );
    }
    this.statusPlacement = placement;
    this.layout();
  }

  private drawEllipsis(): void {
    const rowIndex = this.gapRowIndex;
    const graphics = this.ellipsisGraphics;
    const overflowingNameRows = this.overflowingNameRows;
    if (rowIndex === undefined && overflowingNameRows.length === 0) {
      graphics.clear().setVisible(false);
      return;
    }

    graphics
      .clear()
      .fillStyle(LEADERBOARD_TEXT_COLOR, 1);
    if (rowIndex !== undefined) {
      const rowY =
        (-80.5 + rowIndex * 36.75) * this.uiScale +
        this.contentVerticalOffset;
      const dotSize = 8 * this.uiScale;
      const gap = 12 * this.uiScale;
      graphics
        .fillRect(-gap - dotSize / 2, rowY - dotSize / 2, dotSize, dotSize)
        .fillRect(-dotSize / 2, rowY - dotSize / 2, dotSize, dotSize)
        .fillRect(gap - dotSize / 2, rowY - dotSize / 2, dotSize, dotSize);
    }

    const rowStartX = (-LEADERBOARD_COLUMN_WIDTH_CSS / 2) * this.uiScale;
    const characterAdvance =
      LEADERBOARD_ROW_FONT_SIZE_CSS *
      (LEADERBOARD_FONT_ADVANCE / LEADERBOARD_FONT_BASE_SIZE) *
      LEADERBOARD_TEXT_SCALE_X *
      this.uiScale;
    const nameColumnStartX =
      rowStartX +
      LEADERBOARD_COLUMN_ANCHOR_OFFSETS.name * characterAdvance;
    const nameEllipsisStartIndex = 7;
    const nameEllipsisSize = 8 * this.uiScale;
    overflowingNameRows.forEach(({ index, isCurrentPlayer }) => {
      graphics.fillStyle(
        isCurrentPlayer
          ? LEADERBOARD_PLAYER_TEXT_COLOR
          : LEADERBOARD_TEXT_COLOR,
        1
      );
      const rowY =
        (-80.5 + index * 36.75) * this.uiScale +
        this.contentVerticalOffset;
      const dotY =
        rowY + LEADERBOARD_ROW_FONT_SIZE_CSS * 0.34 * this.uiScale;
      for (let dotIndex = 0; dotIndex < 3; dotIndex += 1) {
        const dotX =
          nameColumnStartX +
          (nameEllipsisStartIndex + dotIndex + 0.5) * characterAdvance;
        graphics.fillRect(
          dotX - nameEllipsisSize / 2,
          dotY - nameEllipsisSize / 2,
          nameEllipsisSize,
          nameEllipsisSize
        );
      }
    });
    graphics.setVisible(true);
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.scene.events.off('shutdown', this.destroy, this);
    this.scene.scale.off('resize', this.layout, this);
    this.scene.input.keyboard?.off('keydown', this.handleKeyboard);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.scene.tweens.killTweensOf(this.root);
    this.backdrop.destroy();
    this.root.destroy();
  }

  private positionLeaderboardColumns(
    columns: LeaderboardColumnTexts,
    y: number,
    fontSizeCss: number
  ): void {
    const columnStartX = (-LEADERBOARD_COLUMN_WIDTH_CSS / 2) * this.uiScale;
    const characterAdvance =
      fontSizeCss *
      (LEADERBOARD_FONT_ADVANCE / LEADERBOARD_FONT_BASE_SIZE) *
      LEADERBOARD_TEXT_SCALE_X *
      this.uiScale;
    const fontSize = Math.max(1, fontSizeCss * this.uiScale);
    columns.rank
      .setPosition(
        columnStartX + LEADERBOARD_COLUMN_ANCHOR_OFFSETS.rank * characterAdvance,
        y
      )
      .setFontSize(fontSize);
    columns.name
      .setPosition(
        columnStartX + LEADERBOARD_COLUMN_ANCHOR_OFFSETS.name * characterAdvance,
        y
      )
      .setFontSize(fontSize);
    columns.score
      .setPosition(
        columnStartX + LEADERBOARD_COLUMN_ANCHOR_OFFSETS.score * characterAdvance,
        y
      )
      .setFontSize(fontSize);
    columns.streak
      .setPosition(
        columnStartX +
          LEADERBOARD_COLUMN_ANCHOR_OFFSETS.streak * characterAdvance,
        y
      )
      .setFontSize(fontSize);
  }

  private positionFullNameTooltip(
    panelWidth: number,
    panelHeight: number
  ): void {
    const tooltip = this.fullNameTooltip;
    if (!tooltip) {
      this.fullNameTooltipBackground.setVisible(false);
      this.fullNameTooltipText.setVisible(false);
      return;
    }

    const horizontalPadding =
      LEADERBOARD_NAME_TOOLTIP_PADDING_X_CSS * this.uiScale;
    const verticalPadding =
      LEADERBOARD_NAME_TOOLTIP_PADDING_Y_CSS * this.uiScale;
    const maximumWidth =
      panelWidth - PANEL_MARGIN_CSS * 2 * this.uiScale;
    const maximumTextWidth = maximumWidth - horizontalPadding * 2;
    const initialFontSize =
      LEADERBOARD_NAME_TOOLTIP_FONT_SIZE_CSS * this.uiScale;
    this.fullNameTooltipText
      .setText(tooltip.fullName)
      .setFontSize(initialFontSize)
      .setScale(LEADERBOARD_TEXT_SCALE_X, 1)
      .setTint(LEADERBOARD_NAME_TOOLTIP_TEXT_COLOR)
      .setVisible(true);

    const initialTextWidth =
      this.fullNameTooltipText.getTextBounds().global.width;
    if (initialTextWidth > maximumTextWidth) {
      this.fullNameTooltipText.setFontSize(
        Math.max(1, initialFontSize * (maximumTextWidth / initialTextWidth))
      );
    }
    const textBounds = this.fullNameTooltipText.getTextBounds().global;
    const tooltipWidth = Math.min(
      maximumWidth,
      textBounds.width + horizontalPadding * 2
    );
    const tooltipHeight = textBounds.height + verticalPadding * 2;
    const characterAdvance =
      LEADERBOARD_ROW_FONT_SIZE_CSS *
      (LEADERBOARD_FONT_ADVANCE / LEADERBOARD_FONT_BASE_SIZE) *
      LEADERBOARD_TEXT_SCALE_X *
      this.uiScale;
    const nameStartX =
      (-LEADERBOARD_COLUMN_WIDTH_CSS / 2) * this.uiScale +
      LEADERBOARD_COLUMN_ANCHOR_OFFSETS.name * characterAdvance;
    const nameColumnWidth = 10 * characterAdvance;
    const minX =
      -panelWidth / 2 +
      PANEL_MARGIN_CSS * this.uiScale +
      tooltipWidth / 2;
    const maxX =
      panelWidth / 2 -
      PANEL_MARGIN_CSS * this.uiScale -
      tooltipWidth / 2;
    const preferredX = nameStartX + nameColumnWidth / 2;
    const x = Math.max(minX, Math.min(maxX, preferredX));
    const rowY =
      (-80.5 + tooltip.index * 36.75) * this.uiScale +
      this.contentVerticalOffset;
    const preferredY =
      rowY -
      (18.375 * this.uiScale +
        tooltipHeight / 2 +
        LEADERBOARD_NAME_TOOLTIP_GAP_CSS * this.uiScale);
    const minY =
      -panelHeight / 2 +
      PANEL_MARGIN_CSS * this.uiScale +
      tooltipHeight / 2;
    const y = Math.max(minY, preferredY);

    this.fullNameTooltipBackground
      .setPosition(x, y)
      .setSize(tooltipWidth, tooltipHeight)
      .setVisible(true);
    this.fullNameTooltipText.setPosition(x, y);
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
      Math.max(1, canvasWidth - PANEL_MARGIN_CSS * 2) / PANEL_WIDTH_CSS,
      Math.max(1, canvasHeight * PANEL_TARGET_HEIGHT_RATIO) / PANEL_HEIGHT_CSS
    );
    const uiScale = unitScale * fitScale;
    this.uiScale = uiScale;
    const zoom = this.scene.cameras.main.zoom;
    const panelWidth = PANEL_WIDTH_CSS * uiScale;
    const panelHeight = PANEL_HEIGHT_CSS * uiScale;
    const contentVerticalOffset =
      panelHeight * PANEL_CONTENT_VERTICAL_OFFSET_RATIO;
    this.contentVerticalOffset = contentVerticalOffset;
    const bottomStatusFontSize = LEADERBOARD_STATUS_FONT_SIZE_CSS * uiScale;
    const statusFontSize =
      Math.max(
        1,
        (this.statusPlacement === 'center'
          ? LEADERBOARD_FAILURE_FONT_SIZE_CSS
          : LEADERBOARD_STATUS_FONT_SIZE_CSS) * uiScale
      );
    const statusBottom =
      152 * uiScale + bottomStatusFontSize / 2;
    const maxHomeSize = Math.max(
      1,
      Math.min(
        panelWidth - PANEL_MARGIN_CSS * 2 * uiScale,
        panelHeight / 2 -
          18 * uiScale -
          statusBottom -
          HOME_STATUS_GAP_CSS * uiScale
      )
    );
    const homeSize = Math.min(
      SETTINGS_BUTTON_SIZE_CSS * uiScale,
      maxHomeSize
    );
    this.homeSize = homeSize;

    this.backdrop
      .setPosition(width / 2, height / 2)
      .setSize(width, height)
      .setScale(1 / zoom);
    this.root.setPosition(width / 2, height / 2).setScale(1 / zoom);
    this.panelImage.setPosition(0, 0).setDisplaySize(panelWidth, panelHeight);
    this.title
      .setPosition(0, -182 * uiScale + contentVerticalOffset)
      .setFontSize(Math.max(1, LEADERBOARD_TITLE_FONT_SIZE_CSS * uiScale));
    this.positionLeaderboardColumns(
      this.tableHeaders,
      -122.5 * uiScale + contentVerticalOffset,
      LEADERBOARD_HEADER_FONT_SIZE_CSS
    );
    this.leaderboardRows.forEach((row, index) => {
      this.positionLeaderboardColumns(
        row,
        (-80.5 + index * 36.75) * uiScale + contentVerticalOffset,
        LEADERBOARD_ROW_FONT_SIZE_CSS
      );
    });
    this.drawEllipsis();
    this.statusLabel
      .setPosition(
        0,
        (this.statusPlacement === 'center' ? 0 : 152 * uiScale) +
          contentVerticalOffset
      )
      .setFontSize(statusFontSize);

    const homeLocalY =
      panelHeight / 2 - homeSize / 2 - 18 * uiScale;
    this.homeFocus = {
      x: width / 2,
      y: height / 2 + homeLocalY,
    };
    this.homeButton
      .setPosition(0, homeLocalY)
      .setDisplaySize(homeSize, homeSize);
    this.positionFullNameTooltip(panelWidth, panelHeight);
  };

  private getCanvasPoint(event: PointerEvent): IrisFocus | undefined {
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return undefined;
    }

    return {
      x: (event.clientX - bounds.left) * (this.scene.scale.width / bounds.width),
      y: (event.clientY - bounds.top) * (this.scene.scale.height / bounds.height),
    };
  }

  private isHomeButtonPoint(point: IrisFocus): boolean {
    const halfSize = this.homeSize / 2;
    return (
      Math.abs(point.x - this.homeFocus.x) <= halfSize &&
      Math.abs(point.y - this.homeFocus.y) <= halfSize
    );
  }

  private getTruncatedNameAtPoint(
    point: IrisFocus
  ): OverflowingNameRow | undefined {
    const characterAdvance =
      LEADERBOARD_ROW_FONT_SIZE_CSS *
      (LEADERBOARD_FONT_ADVANCE / LEADERBOARD_FONT_BASE_SIZE) *
      LEADERBOARD_TEXT_SCALE_X *
      this.uiScale;
    const nameStartX =
      (-LEADERBOARD_COLUMN_WIDTH_CSS / 2) * this.uiScale +
      LEADERBOARD_COLUMN_ANCHOR_OFFSETS.name * characterAdvance;
    const nameEndX = nameStartX + 10 * characterAdvance;
    const localX = point.x - this.scene.scale.width / 2;
    const localY = point.y - this.scene.scale.height / 2;
    return this.overflowingNameRows.find(({ index }) => {
      const rowY =
        (-80.5 + index * 36.75) * this.uiScale + this.contentVerticalOffset;
      return (
        localX >= nameStartX &&
        localX <= nameEndX &&
        Math.abs(localY - rowY) <= (36.75 * this.uiScale) / 2
      );
    });
  }

  private hideFullNameTooltip(): void {
    this.fullNameTooltip = undefined;
    this.fullNameTooltipBackground.setVisible(false);
    this.fullNameTooltipText.setVisible(false);
  }

  private readonly activateHome = (): void => {
    if (this.activated || this.destroyed) {
      return;
    }
    this.activated = true;
    this.actions.onHome(this.homeFocus);
  };

  private readonly pressHome = (): void => {
    if (this.activated || this.destroyed) {
      return;
    }
    this.actions.playUiClick();
    animateSettingsToggleIcon(
      this.scene,
      this.homeButton,
      this.homeButton.scaleX,
      this.homeButton.scaleY
    );
  };
}
