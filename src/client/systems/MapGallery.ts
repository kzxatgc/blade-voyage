import { isMapData } from '../../shared/mapData';
import type { MapData } from '../../shared/types';
import { countEnemySpawners } from '../utils/countEnemySpawners';

type MapGalleryOptions = {
  root: HTMLElement;
  returnFocus: HTMLElement;
  createPreview: (data: MapData) => HTMLCanvasElement;
  onSelect: (filename: string, data: MapData) => void;
};

function isMapFilename(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]+\.json$/.test(value);
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export class MapGallery {
  private readonly root: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly status: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private requestId = 0;

  constructor(private readonly options: MapGalleryOptions) {
    this.root = options.root;
    const grid = this.root.querySelector<HTMLElement>('#map-gallery-grid');
    const status = this.root.querySelector<HTMLElement>('#map-gallery-status');
    const closeButton = this.root.querySelector<HTMLButtonElement>(
      '[data-map-gallery-close]'
    );
    if (!grid || !status || !closeButton) {
      throw new Error('Map gallery markup is incomplete.');
    }

    this.grid = grid;
    this.status = status;
    this.closeButton = closeButton;
    this.closeButton.addEventListener('click', this.close);
    this.root.addEventListener('click', this.handleBackdropClick);
    document.addEventListener('keydown', this.handleKeyDown);
  }

  open = async () => {
    const requestId = ++this.requestId;
    this.root.hidden = false;
    this.status.textContent = 'Loading...';
    this.grid.replaceChildren();
    this.closeButton.focus();

    try {
      const response = await fetch('/api/maps');
      if (!response.ok) {
        throw new Error(`List request failed with status ${response.status}.`);
      }

      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) {
        throw new Error('List response is invalid.');
      }

      const filenames: string[] = [];
      for (const value of payload) {
        if (!isMapFilename(value)) {
          throw new Error('List contains an invalid filename.');
        }
        filenames.push(value);
      }

      if (requestId !== this.requestId) {
        return;
      }

      if (filenames.length === 0) {
        this.status.textContent = 'Nothing to browse.';
        return;
      }

      this.status.textContent = `${filenames.length} available`;
      const cards = await Promise.all(
        filenames.map((filename) => this.createMapCard(filename))
      );
      if (requestId === this.requestId) {
        this.grid.replaceChildren(...cards);
      }
    } catch (error) {
      if (requestId === this.requestId) {
        console.error('Failed to load editor map gallery.', error);
        this.status.textContent = `Could not load list: ${getErrorMessage(error)}`;
      }
    }
  };

  close = () => {
    this.requestId += 1;
    this.root.hidden = true;
    this.options.returnFocus.focus();
  };

  destroy() {
    this.closeButton.removeEventListener('click', this.close);
    this.root.removeEventListener('click', this.handleBackdropClick);
    document.removeEventListener('keydown', this.handleKeyDown);
    this.root.hidden = true;
  }

  private async createMapCard(filename: string) {
    try {
      const response = await fetch(
        `/assets/maps/${encodeURIComponent(filename)}`
      );
      if (!response.ok) {
        throw new Error(`File request failed with status ${response.status}.`);
      }

      const data: unknown = await response.json();
      if (!isMapData(data)) {
        throw new Error('File data is invalid.');
      }

      return this.createAvailableCard(filename, data);
    } catch (error) {
      console.error(`Failed to load map "${filename}".`, error);
      return this.createUnavailableCard(filename, getErrorMessage(error));
    }
  }

  private createAvailableCard(filename: string, data: MapData) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map-gallery-card';
    const enemyCount = countEnemySpawners(data);
    const enemyLabel = enemyCount === 1 ? 'enemy' : 'enemies';
    card.setAttribute(
      'aria-label',
      `Open ${filename}, ${enemyCount} ${enemyLabel}`
    );

    const preview = this.options.createPreview(data);
    preview.className = 'map-gallery-preview';
    preview.setAttribute('aria-hidden', 'true');

    const title = document.createElement('span');
    title.className = 'map-gallery-title';
    title.textContent = filename.slice(0, -'.json'.length);

    const details = document.createElement('span');
    details.className = 'map-gallery-details';
    const tileCount = Object.keys(data.tiles).length;
    const tileLabel = tileCount === 1 ? 'tile' : 'tiles';
    details.textContent = `${tileCount} ${tileLabel}, ${enemyCount} ${enemyLabel}`;

    card.append(preview, title, details);
    card.addEventListener('click', () => {
      this.close();
      this.options.onSelect(filename, data);
    });

    return card;
  }

  private createUnavailableCard(filename: string, error: string) {
    const card = document.createElement('div');
    card.className = 'map-gallery-card map-gallery-card-unavailable';

    const title = document.createElement('span');
    title.className = 'map-gallery-title';
    title.textContent = filename.slice(0, -'.json'.length);

    const message = document.createElement('span');
    message.className = 'map-gallery-error';
    message.textContent = `Preview unavailable: ${error}`;

    card.append(title, message);
    return card;
  }

  private handleBackdropClick = (event: MouseEvent) => {
    if (event.target === this.root) {
      this.close();
    }
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (this.root.hidden) {
      return;
    }

    if (event.key === 'Escape') {
      this.close();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const focusable = this.root.querySelectorAll<HTMLButtonElement>(
      'button:not(:disabled)'
    );
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
}
