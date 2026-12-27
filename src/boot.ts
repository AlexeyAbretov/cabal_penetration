import Phaser from 'phaser';
import { frame } from './constants';
import { palette } from './palette';
import { Boot } from './scenes/Boot';
import { MainMenu } from './scenes/MainMenu';
import { Preloader } from './scenes/Preloader';
import { Play } from './scenes/play';
import { bindAudioWake } from './audioWake';
import { readScreenPixel, setScreenPixel } from './screen';
import { bindScreenFit } from './screenFit';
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
      // Chrome может включить эмуляцию касаний уже после запуска игры.
      touch: true,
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
  bindScreenFit(game);
  return game;
}
