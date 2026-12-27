import Phaser from 'phaser';
import { openMarch } from '../campaign/march';
import { cssColor } from '../constants';
import { clearKeep } from '../keep';
import { launchResume, readResume, storeLevelResume } from '../resume';
import { palette } from '../palette';
import { difficulties, difficultyById } from '../difficulty';
import { fillHelpRows, fingerHints, keyHints } from '../helpHints';
import { coarsePointer } from '../mobile-landscape';
import { hideBootScreen } from '../bootScreen';
import { mountScreenScale } from '../gfx/screenScale';
import { mountSoundSliders } from '../gfx/soundSliders';
import { menuSplash } from '../menuSplash';
import { retuneSounds } from '../soundVolume';
import { gameVersion } from '../version';

type Panel = 'home' | 'difficulty' | 'help' | 'settings';

/**
 * Заставка до боя. Играть ведёт в выбор сложности, затем в Game.
 */
export class MainMenu extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Image;
  private root!: HTMLDivElement;
  private homeMenu!: HTMLDivElement;
  private difficultyMenu!: HTMLDivElement;
  private helpDialog!: HTMLDivElement;
  private helpCard!: HTMLDivElement;
  private helpTitle!: HTMLParagraphElement;
  private helpList!: HTMLDivElement;
  private settingsDialog!: HTMLDivElement;
  private settingsCard!: HTMLDivElement;
  private settingsTitle!: HTMLParagraphElement;
  private paintSettings!: () => void;
  private panel: Panel = 'home';

  constructor() {
    super('MainMenu');
  }

  create(): void {
    hideBootScreen();
    this.cameras.main.setBackgroundColor(palette.black);
    this.textures
      .get(menuSplash.key)
      .setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.backdrop = this.add
      .image(0, 0, menuSplash.key)
      .setOrigin(0, 0)
      .setDepth(-1000);
    this.root = document.createElement('div');
    this.root.className = 'menu-shell';
    const parent = this.game.canvas.parentElement;
    parent?.querySelector('.menu-shell')?.remove();
    parent?.append(this.root);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.root.remove());

    this.homeMenu = this.mountHome();
    this.difficultyMenu = this.mountDifficulty();
    const help = this.mountHelp();
    this.helpDialog = help.dialog;
    this.helpCard = help.card;
    this.helpTitle = help.title;
    this.helpList = help.list;
    const settings = this.mountSettings();
    this.settingsDialog = settings.dialog;
    this.settingsCard = settings.card;
    this.settingsTitle = settings.title;
    this.paintSettings = settings.paint;

    const version = document.createElement('span');
    version.className = 'menu-version';
    version.textContent = `v${gameVersion}`;
    this.root.append(version);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.layout();
    this.input.keyboard?.on('keydown-ESC', this.onEsc, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ESC', this.onEsc, this);
    });
  }

  private mountHome(): HTMLDivElement {
    const menu = document.createElement('div');
    menu.className = 'pause-menu main-menu is-open';
    const title = document.createElement('p');
    title.className = 'pause-title menu-title';
    title.textContent = 'CABAL PENETRATION';
    menu.append(title);
    const rows: { label: string; go: () => void }[] = [];
    if (readResume()) {
      rows.push({ label: 'Продолжить', go: () => this.continueGame() });
    }
    rows.push(
      { label: 'Играть', go: () => this.openPanel('difficulty') },
      { label: 'Настройки', go: () => this.openPanel('settings') },
      { label: 'Помощь', go: () => this.openPanel('help') },
    );
    for (const row of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pause-action';
      button.textContent = row.label;
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', (event) => {
        event.preventDefault();
        button.blur();
        row.go();
      });
      menu.append(button);
    }
    this.root.append(menu);
    return menu;
  }

  private mountDifficulty(): HTMLDivElement {
    const menu = document.createElement('div');
    menu.className = 'pause-menu main-menu';
    const title = document.createElement('p');
    title.className = 'pause-title';
    title.textContent = 'СЛОЖНОСТЬ';
    menu.append(title);
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'pause-action';
    back.textContent = 'Назад';
    back.addEventListener('click', (event) => {
      event.preventDefault();
      back.blur();
      this.openPanel('home');
    });
    menu.append(back);
    for (const row of difficulties) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pause-action';
      button.textContent = row.label;
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', (event) => {
        event.preventDefault();
        button.blur();
        if (!difficultyById(row.id)) {
          return;
        }
        const march = openMarch(row.id);
        storeLevelResume(march);
        this.scene.start('Game', march);
      });
      menu.append(button);
    }
    this.root.append(menu);
    return menu;
  }

  private mountHelp(): {
    dialog: HTMLDivElement;
    card: HTMLDivElement;
    title: HTMLParagraphElement;
    list: HTMLDivElement;
  } {
    const dialog = document.createElement('div');
    dialog.className = 'help-dialog';
    const card = document.createElement('div');
    card.className = 'help-card';
    const title = document.createElement('p');
    title.className = 'pause-title';
    title.textContent = 'УПРАВЛЕНИЕ';
    const note = document.createElement('p');
    note.className = 'help-note';
    const list = document.createElement('div');
    list.className = 'help-list';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'help-x';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Закрыть');
    close.addEventListener('click', (event) => {
      event.preventDefault();
      close.blur();
      this.openPanel('home');
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        this.openPanel('home');
      }
    });
    card.append(title, note, list, close);
    dialog.append(card);
    this.root.append(dialog);
    return { dialog, card, title, list };
  }

  /** Те же бегунки, что в бою. Поля полигона здесь не нужны. */
  private mountSettings(): {
    dialog: HTMLDivElement;
    card: HTMLDivElement;
    title: HTMLParagraphElement;
    paint: () => void;
  } {
    const dialog = document.createElement('div');
    dialog.className = 'help-dialog';
    const card = document.createElement('div');
    card.className = 'help-card';
    const title = document.createElement('p');
    title.className = 'pause-title';
    title.textContent = 'НАСТРОЙКИ';
    const sound = mountSoundSliders(() => retuneSounds(this));
    const scale = mountScreenScale(this.game);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'help-x';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Закрыть');
    close.addEventListener('click', (event) => {
      event.preventDefault();
      close.blur();
      this.openPanel('home');
    });
    dialog.addEventListener('mousedown', (event) => {
      if (event.target instanceof HTMLInputElement) {
        return;
      }
      event.preventDefault();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        this.openPanel('home');
      }
    });
    card.append(title, sound.music.row, sound.effects.row, scale.row, close);
    dialog.append(card);
    this.root.append(dialog);
    return {
      dialog,
      card,
      title,
      paint: () => {
        sound.paint();
        scale.paint();
      },
    };
  }

  /** Незавершённый уровень. Снимок вкладки не читается. */
  private continueGame(): void {
    const slot = readResume();
    if (!slot) {
      return;
    }
    clearKeep();
    this.scene.start('Game', launchResume(slot));
  }

  private openPanel(panel: Panel): void {
    this.panel = panel;
    this.homeMenu.classList.toggle('is-open', panel === 'home');
    this.difficultyMenu.classList.toggle('is-open', panel === 'difficulty');
    this.helpDialog.classList.toggle('is-open', panel === 'help');
    this.settingsDialog.classList.toggle('is-open', panel === 'settings');
    if (panel === 'help') {
      fillHelpRows(this.helpList, coarsePointer() ? fingerHints : keyHints);
    }
    if (panel === 'settings') {
      this.paintSettings();
    }
    this.layout();
  }

  private onEsc(): void {
    if (this.panel === 'home') {
      return;
    }
    this.openPanel('home');
  }

  /** Как band-sky в бою: весь кадр, NEAREST, без cover и обрезки. */
  private layoutBackdrop(): void {
    const viewW = Math.floor(this.scale.width);
    const viewH = Math.floor(this.scale.height);
    this.backdrop.setScale(1);
    this.backdrop.setDisplaySize(viewW, viewH);
    this.backdrop.setPosition(0, 0);
  }

  private layout(): void {
    this.layoutBackdrop();
    const canvas = this.game.canvas;
    const scaleX = canvas.clientWidth / canvas.width;
    const scaleY = canvas.clientHeight / canvas.height;
    const cx = canvas.offsetLeft + canvas.clientWidth / 2;
    const cy = canvas.offsetTop + canvas.clientHeight / 2;
    const padY = Math.max(8, Math.round(10 * scaleY));
    const homeTitlePx = Math.max(14, Math.round(17 * scaleY));
    const titlePx = Math.max(18, Math.round(22 * scaleY));
    const actionPx = Math.max(14, Math.round(16 * scaleY));
    const gap = Math.max(6, Math.round(8 * scaleY));
    for (const menu of [this.homeMenu, this.difficultyMenu]) {
      menu.style.left = `${cx}px`;
      menu.style.top = `${cy}px`;
      menu.style.gap = `${gap}px`;
      menu.style.padding = `${padY}px`;
      const isMain = menu.classList.contains('main-menu');
      const title = menu.querySelector('.pause-title');
      if (title instanceof HTMLElement) {
        const px = isMain && menu === this.homeMenu ? homeTitlePx : titlePx;
        title.style.fontSize = `${px}px`;
        title.style.marginBottom = `${gap}px`;
      }
      for (const button of menu.querySelectorAll('.pause-action')) {
        if (button instanceof HTMLElement) {
          button.style.fontSize = `${actionPx}px`;
          button.style.padding = `${Math.round(6 * scaleY)}px ${Math.round(
            12 * scaleX,
          )}px`;
          if (!isMain) {
            button.style.borderWidth = `${Math.max(1, Math.round(scaleY))}px`;
          }
        }
      }
    }
    const version = this.root.querySelector('.menu-version');
    if (version instanceof HTMLElement) {
      version.style.left = `${canvas.offsetLeft + 6 * scaleX}px`;
      version.style.bottom = `${Math.max(
        4,
        canvas.parentElement!.clientHeight -
          canvas.offsetTop -
          canvas.clientHeight +
          4,
      )}px`;
      version.style.fontSize = `${Math.max(10, Math.round(12 * scaleY))}px`;
      version.style.color = cssColor(palette.ink);
    }
    if (this.helpDialog.classList.contains('is-open')) {
      this.placeHelp();
    }
    if (this.settingsDialog.classList.contains('is-open')) {
      this.paintSettings();
      this.placeSettings();
    }
  }

  /** Карточка по центру холста, как в паузе боя. */
  private placeHelp(): void {
    const canvas = this.game.canvas;
    if (canvas.width === 0 || canvas.height === 0) {
      return;
    }
    const scaleX = canvas.clientWidth / canvas.width;
    const scaleY = canvas.clientHeight / canvas.height;
    const short = canvas.clientHeight < 520;
    this.helpList.classList.toggle('is-grid', short);
    this.helpDialog.style.left = '';
    this.helpDialog.style.top = '';
    this.helpDialog.style.width = '';
    this.helpDialog.style.height = '';
    const card = this.helpCard;
    card.style.left = `${canvas.offsetLeft + (canvas.width / 2) * scaleX}px`;
    card.style.top = `${canvas.offsetTop + (canvas.height / 2) * scaleY}px`;
    card.style.width = `${Math.min(canvas.clientWidth * 0.92, 460 * scaleX)}px`;
    const cross = Math.max(28, Math.round(32 * scaleY));
    card.style.gap = `${10 * scaleY}px`;
    card.style.padding = `${cross}px ${16 * scaleX}px ${14 * scaleY}px`;
    card.style.borderWidth = `${Math.max(2, Math.round(2 * scaleY))}px`;
    this.helpTitle.style.fontSize = `${28 * scaleY}px`;
    const rowPx = `${(short ? 15 : 18) * scaleY}px`;
    const rowGap = `${(short ? 8 : 14) * scaleX}px`;
    for (const row of this.helpList.querySelectorAll<HTMLElement>(
      '.help-row',
    )) {
      row.style.fontSize = rowPx;
      row.style.gap = short ? `${2 * scaleY}px` : rowGap;
    }
    this.helpList.style.gap = `${8 * scaleY}px`;
    const close = this.helpCard.querySelector<HTMLButtonElement>('.help-x');
    if (close) {
      close.style.width = `${cross}px`;
      close.style.height = `${cross}px`;
      close.style.fontSize = `${Math.round(cross * 0.72)}px`;
    }
  }

  /** Карточка громкости по центру холста, как в бою. */
  private placeSettings(): void {
    const canvas = this.game.canvas;
    if (canvas.width === 0 || canvas.height === 0) {
      return;
    }
    const scaleX = canvas.clientWidth / canvas.width;
    const scaleY = canvas.clientHeight / canvas.height;
    const card = this.settingsCard;
    card.style.left = `${canvas.offsetLeft + (canvas.width / 2) * scaleX}px`;
    card.style.top = `${canvas.offsetTop + (canvas.height / 2) * scaleY}px`;
    const width = Math.min(canvas.clientWidth * 0.92, 420 * scaleX);
    card.style.width = `${width}px`;
    const cross = Math.max(28, Math.round(32 * scaleY));
    card.style.gap = `${12 * scaleY}px`;
    card.style.padding = `${cross}px ${16 * scaleX}px ${14 * scaleY}px`;
    card.style.borderWidth = `${Math.max(2, Math.round(2 * scaleY))}px`;
    this.settingsTitle.style.fontSize = `${28 * scaleY}px`;
    const rowPx = `${18 * scaleY}px`;
    for (const row of card.querySelectorAll<HTMLElement>('.range-row')) {
      row.style.fontSize = rowPx;
      row.style.gap = `${12 * scaleX}px`;
    }
    for (const button of card.querySelectorAll<HTMLButtonElement>(
      '.range-switch',
    )) {
      button.style.fontSize = rowPx;
      button.style.padding = `${6 * scaleY}px ${12 * scaleX}px`;
      button.style.borderWidth = `${Math.max(2, Math.round(2 * scaleY))}px`;
    }
    const close = card.querySelector<HTMLButtonElement>('.help-x');
    if (close) {
      close.style.width = `${cross}px`;
      close.style.height = `${cross}px`;
      close.style.fontSize = `${Math.round(cross * 0.72)}px`;
    }
  }
}
