import type Phaser from 'phaser';
import { difficulties } from '../difficulty';
import { fillHelpRows, fingerHints, rangeKeyHints } from '../helpHints';
import { readRangeSettings, writeRangeSettings } from '../rangeSettings';
import { gameRuntime } from '../runtime';
import { mountScreenScale } from './screenScale';
import { mountSoundSliders } from './soundSliders';

export type RangeDialog = {
  dialog: HTMLDivElement;
  card: HTMLDivElement;
  title: HTMLParagraphElement;
  note: HTMLParagraphElement | null;
  close: HTMLButtonElement;
  paint: () => void;
};

type PausePick = 'resume' | 'restart' | 'menu';

export function mountPauseMenu(
  root: HTMLElement,
  pick: (kind: PausePick) => void,
  showMainMenu: boolean,
): {
  menu: HTMLDivElement;
  title: HTMLParagraphElement;
  buttons: HTMLButtonElement[];
} {
  const menu = document.createElement('div');
  menu.className = 'pause-menu';
  const title = document.createElement('p');
  title.className = 'pause-title';
  title.textContent = 'ПАУЗА';
  menu.append(title);
  const rows: { label: string; kind: PausePick }[] = [
    { label: 'В бой', kind: 'resume' },
    { label: 'Новая игра', kind: 'restart' },
    { label: 'В главное меню', kind: 'menu' },
  ];
  const buttons = rows.map((row) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pause-action';
    button.textContent = row.label;
    if (row.kind === 'menu' && !showMainMenu) {
      button.style.display = 'none';
    }
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      button.blur();
      pick(row.kind);
    });
    menu.append(button);
    return button;
  });
  root.append(menu);
  return { menu, title, buttons };
}

type CompletePick = 'menu' | 'restart';

export function mountCompleteMenu(
  root: HTMLElement,
  pick: (kind: CompletePick) => void,
): {
  menu: HTMLDivElement;
  title: HTMLParagraphElement;
  buttons: HTMLButtonElement[];
} {
  const menu = document.createElement('div');
  menu.className = 'pause-menu';
  const title = document.createElement('p');
  title.className = 'pause-title';
  title.textContent = 'ВЫ ПРОШЛИ ИГРУ';
  title.style.whiteSpace = 'nowrap';
  menu.append(title);
  const rows: { label: string; kind: CompletePick }[] = [
    { label: 'В главное меню', kind: 'menu' },
    { label: 'Новая игра', kind: 'restart' },
  ];
  const buttons = rows.map((row) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pause-action';
    button.textContent = row.label;
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      button.blur();
      pick(row.kind);
    });
    menu.append(button);
    return button;
  });
  root.append(menu);
  return { menu, title, buttons };
}

export function mountContinueButton(
  root: HTMLElement,
  go: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pause-action continue-action';
  button.textContent = 'ДАЛЬШЕ';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
    }
  });
  button.addEventListener('click', (event) => {
    event.preventDefault();
    button.blur();
    go();
  });
  root.append(button);
  return button;
}

export function mountDifficultyMenu(
  root: HTMLElement,
  pick: (id: string) => void,
): {
  menu: HTMLDivElement;
  title: HTMLParagraphElement;
  buttons: HTMLButtonElement[];
} {
  const menu = document.createElement('div');
  menu.className = 'pause-menu';
  const title = document.createElement('p');
  title.className = 'pause-title';
  title.textContent = 'НОВАЯ ИГРА';
  menu.append(title);
  const buttons = difficulties.map((row) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pause-action';
    button.textContent = row.label;
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      button.blur();
      pick(row.id);
    });
    menu.append(button);
    return button;
  });
  root.append(menu);
  return { menu, title, buttons };
}

export function mountHelpDialog(
  root: HTMLElement,
  close: () => void,
  scrimReady: () => boolean,
): {
  dialog: HTMLDivElement;
  card: HTMLDivElement;
  title: HTMLParagraphElement;
  note: HTMLParagraphElement;
  list: HTMLDivElement;
  close: HTMLButtonElement;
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
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'help-x';
  button.textContent = '×';
  button.setAttribute('aria-label', 'Закрыть');
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
    }
  });
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.blur();
    close();
  });
  card.append(title, note, list, button);
  dialog.append(card);
  dialog.addEventListener('mousedown', (event) => event.preventDefault());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog || !scrimReady()) {
      return;
    }
    close();
  });
  root.append(dialog);
  return { dialog, card, title, note, list, close: button };
}

/** Подсказка. finger — жесты телефона, иначе клавиши и мышь. */
export function paintHelp(
  note: HTMLParagraphElement,
  list: HTMLDivElement,
  finger: boolean,
): void {
  note.textContent = finger ? 'Палец' : 'Клавиатура и мышь';
  fillHelpRows(
    list,
    finger ? fingerHints : rangeKeyHints(gameRuntime().isRange),
  );
}

export function mountRangeDialog(
  root: HTMLElement,
  close: () => void,
  scrimReady: () => boolean,
  onEnemies: (on: boolean) => void,
  onMix: () => void,
  game: Phaser.Game,
): RangeDialog {
  const dialog = document.createElement('div');
  dialog.className = 'help-dialog';
  const card = document.createElement('div');
  card.className = 'help-card';
  const title = document.createElement('p');
  title.className = 'pause-title';
  title.textContent = 'НАСТРОЙКИ';
  const sound = mountSoundSliders(onMix);
  const scale = mountScreenScale(game);
  const range = gameRuntime().isRange;
  const enemies = range ? rangeRow('Враги') : null;
  const immortal = range ? rangeRow('Бессмертие') : null;
  const note = range ? document.createElement('p') : null;
  if (note) {
    note.className = 'help-note';
    note.textContent = 'Смена врагов начинает картинку заново.';
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'help-x';
  button.textContent = '×';
  button.setAttribute('aria-label', 'Закрыть');
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
    }
  });
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.blur();
    close();
  });
  const paint = (): void => {
    sound.paint();
    scale.paint();
    if (!enemies || !immortal) {
      return;
    }
    const settings = readRangeSettings();
    setSwitch(
      enemies.button,
      settings.enemies,
      settings.enemies ? 'Есть' : 'Нет',
    );
    setSwitch(
      immortal.button,
      settings.immortal,
      settings.immortal ? 'Да' : 'Нет',
    );
  };
  if (enemies && immortal) {
    enemies.button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      enemies.button.blur();
      const current = readRangeSettings();
      const next = !current.enemies;
      writeRangeSettings({ enemies: next, immortal: current.immortal });
      paint();
      onEnemies(next);
    });
    immortal.button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      immortal.button.blur();
      const current = readRangeSettings();
      writeRangeSettings({
        enemies: current.enemies,
        immortal: !current.immortal,
      });
      paint();
    });
  }
  const nodes: Node[] = [title, sound.music.row, sound.effects.row, scale.row];
  if (enemies && immortal && note) {
    nodes.push(enemies.row, immortal.row, note);
  }
  nodes.push(button);
  card.append(...nodes);
  dialog.append(card);
  dialog.addEventListener('mousedown', (event) => {
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    event.preventDefault();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog || !scrimReady()) {
      return;
    }
    close();
  });
  root.append(dialog);
  paint();
  return { dialog, card, title, note, close: button, paint };
}

function rangeRow(label: string): {
  row: HTMLDivElement;
  button: HTMLButtonElement;
} {
  const row = document.createElement('div');
  row.className = 'range-row';
  const name = document.createElement('span');
  name.className = 'help-key';
  name.textContent = label;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'range-switch';
  button.setAttribute('aria-label', label);
  button.addEventListener('mousedown', (event) => event.preventDefault());
  row.append(name, button);
  return { row, button };
}

function setSwitch(
  button: HTMLButtonElement,
  on: boolean,
  label: string,
): void {
  button.textContent = label;
  button.classList.toggle('is-on', on);
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
}
