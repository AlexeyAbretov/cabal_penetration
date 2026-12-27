import Phaser from 'phaser';
import { gameRuntime } from './runtime';
import { rangeDetail, windowFrame } from './world/window';
import { frame } from './constants';
import {
  bindLandscapeInput,
  cssTurned,
  cssViewportSize,
} from './mobile-landscape';
import { readScreenPixel, setScreenPixel } from './screen';

const bound = new WeakSet<Phaser.Game>();

/** Окно и смена настройки заново кладут холст под текущий множитель. */
export function bindScreenFit(game: Phaser.Game): void {
  if (bound.has(game)) {
    return;
  }
  bound.add(game);
  bindLandscapeInput(game);
  const fit = (): void => {
    refitScreen(game);
  };
  const kick = (): void => {
    refitScreen(game);
    requestAnimationFrame(() => refitScreen(game));
  };
  if (game.isBooted) {
    kick();
  } else {
    game.events.once(Phaser.Core.Events.READY, kick);
  }
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
}

/**
 * Буфер считается по видимому окну, холст — на весь этот прямоугольник.
 * Иначе широкий кадр остаётся 1:1 и правый край (пауза, печь) уходит за экран.
 */
export function refitScreen(game: Phaser.Game): void {
  const zoom = readScreenPixel();
  setScreenPixel(zoom);
  const box = cssViewportSize();
  if (box.width < 2 || box.height < 2) {
    return;
  }
  placeParent(game);
  const scale = game.scale;
  scale.scaleMode = Phaser.Scale.NONE;
  scale.autoCenter = Phaser.Scale.NO_CENTER;
  scale.zoom = 1;
  const buffer = gameRuntime().projectedVillage
    ? windowFrame(box.width, box.height, rangeDetail())
    : zoom > 1
      ? denseBuffer(box, zoom)
      : expandBuffer(box);
  const size = scale.gameSize;
  if (size.width !== buffer.width || size.height !== buffer.height) {
    scale.resize(buffer.width, buffer.height);
  } else {
    scale.refresh();
  }
}

/**
 * Масштаб 1: одна сторона равна опорному кадру, вторая добирает окно.
 * Весь этот буфер потом влезает в окно стилем холста, без обрезки справа.
 */
function expandBuffer(box: { width: number; height: number }): {
  width: number;
  height: number;
} {
  const scaleX = box.width / frame.width;
  const scaleY = box.height / frame.height;
  if (scaleX <= 0 || scaleY <= 0) {
    return { width: frame.width, height: frame.height };
  }
  if (scaleX < scaleY) {
    return {
      width: frame.width,
      height: Math.max(1, Math.round(box.height / scaleX)),
    };
  }
  return {
    width: Math.max(1, Math.round(box.width / scaleY)),
    height: frame.height,
  };
}

/** 1.2: буфер реже окна, стиль холста снова растягивает его на всё окно. */
function denseBuffer(
  box: { width: number; height: number },
  zoom: number,
): { width: number; height: number } {
  return {
    width: Math.max(1, Math.floor(box.width / zoom)),
    height: Math.max(1, Math.floor(box.height / zoom)),
  };
}

/**
 * Портрет на телефоне крутит #game стилем. В ландшафте фиксируем прямоугольник
 * видимого окна: 100vw на части браузеров шире экрана, и кадр снова уезжает.
 */
function placeParent(game: Phaser.Game): void {
  const parent = game.canvas.parentElement;
  if (!parent) {
    return;
  }
  const turned = cssTurned();
  parent.style.position = '';
  parent.style.left = '';
  parent.style.top = '';
  parent.style.right = '';
  parent.style.bottom = '';
  parent.style.width = '';
  parent.style.height = '';
  if (turned) {
    return;
  }
  const box = cssViewportSize();
  parent.style.position = 'fixed';
  parent.style.left = '0px';
  parent.style.top = '0px';
  parent.style.right = 'auto';
  parent.style.bottom = 'auto';
  parent.style.width = cssPx(box.width);
  parent.style.height = cssPx(box.height);
}

function cssPx(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return `${rounded}px`;
}
