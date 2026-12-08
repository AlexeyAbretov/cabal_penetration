import Phaser from 'phaser';
import { frame } from './constants';
import { palette } from './palette';
import { Boot } from './scenes/Boot';
import { MainMenu } from './scenes/MainMenu';
import { Preloader } from './scenes/Preloader';
import { Play } from './scenes/play';
import { bindAudioWake } from './audioWake';
import { cssViewportSize } from './mobile-landscape';
import { readScreenPixel, screenPixel, setScreenPixel } from './screen';
import { reviveTheme } from './stageTheme';

export function bootGame(): Phaser.Game {
  const pixel = readScreenPixel();
  setScreenPixel(pixel);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: frame.width,
    height: frame.height,
    backgroundColor: palette.black,
    pixelArt: true,
    parent: 'game',
    input: {
      /** Стик, крест, граната и пауза могут быть зажаты вместе. */
      activePointers: 4,
    },
    scale: {
      mode: pixel > 1 ? Phaser.Scale.NONE : Phaser.Scale.EXPAND,
      autoCenter: pixel > 1 ? Phaser.Scale.NO_CENTER : Phaser.Scale.CENTER_BOTH,
      autoRound: true,
      zoom: pixel,
    },
    scene: [Boot, Preloader, MainMenu, Play],
  });
  bindAudioWake(game, reviveTheme);

  if (pixel > 1) {
    fitDenseScreen(game);
  }
  return game;
}

/**
 * EXPAND на узком стекле уменьшает игровой пиксель ниже CSS.
 * Здесь буфер реже родителя в 1.2 раза, а стиль холста снова на всё окно:
 * один игровой пиксель занимает 1.2 CSS, на 20% крупнее, без чёрной кромки.
 */
function fitDenseScreen(game: Phaser.Game): void {
  const fit = (): void => {
    const parent = game.scale.parentSize;
    const viewport = cssViewportSize();
    const cssW = parent.width || viewport.width;
    const cssH = parent.height || viewport.height;
    if (cssW < 2 || cssH < 2) {
      return;
    }
    const zoom = screenPixel();
    const width = Math.max(1, Math.floor(cssW / zoom));
    const height = Math.max(1, Math.floor(cssH / zoom));
    const size = game.scale.gameSize;
    if (size.width !== width || size.height !== height) {
      game.scale.resize(width, height);
    }
    const canvas = game.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  };

  const kick = (): void => {
    fit();
    requestAnimationFrame(fit);
  };
  if (game.isBooted) {
    kick();
  } else {
    game.events.once(Phaser.Core.Events.READY, kick);
  }
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
}
