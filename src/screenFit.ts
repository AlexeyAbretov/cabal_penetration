import Phaser from 'phaser';
import { cssViewportSize } from './mobile-landscape';
import { readScreenPixel, setScreenPixel } from './screen';

const bound = new WeakSet<Phaser.Game>();

/** Окно и смена настройки заново кладут холст под текущий множитель. */
export function bindScreenFit(game: Phaser.Game): void {
  if (bound.has(game)) {
    return;
  }
  bound.add(game);
  const fit = (): void => {
    const next = readScreenPixel();
    const expand = game.scale.scaleMode === Phaser.Scale.EXPAND;
    if (next > 1 || !expand) {
      refitScreen(game);
    }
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

/** 1 — кадр как на компьютере. 1.2 — буфер реже, холст на всё окно. */
export function refitScreen(game: Phaser.Game): void {
  const next = readScreenPixel();
  setScreenPixel(next);
  if (next > 1) {
    fitDense(game, next);
    return;
  }
  fitExpand(game);
}

function fitExpand(game: Phaser.Game): void {
  const scale = game.scale;
  scale.scaleMode = Phaser.Scale.EXPAND;
  scale.autoCenter = Phaser.Scale.CENTER_BOTH;
  scale.zoom = 1;
  // После 1.2 стиль холста 100%. Родителя мерить заново, как на старте:
  // иначе буфер остаётся редким и жерди не перекладываются до F5.
  scale.getParentBounds();
  if (scale.parentSize.width > 0 && scale.parentSize.height > 0) {
    scale.displaySize.setParent(scale.parentSize);
  }
  scale.refresh();
}

/**
 * Буфер реже родителя в выбранный множитель, стиль холста снова на всё окно.
 * Один игровой пиксель занимает 1.2 CSS, без чёрной кромки.
 */
function fitDense(game: Phaser.Game, zoom: number): void {
  const scale = game.scale;
  const parent = scale.parentSize;
  const viewport = cssViewportSize();
  const cssW = parent.width || viewport.width;
  const cssH = parent.height || viewport.height;
  if (cssW < 2 || cssH < 2) {
    return;
  }
  scale.scaleMode = Phaser.Scale.NONE;
  scale.autoCenter = Phaser.Scale.NO_CENTER;
  scale.zoom = zoom;
  const width = Math.max(1, Math.floor(cssW / zoom));
  const height = Math.max(1, Math.floor(cssH / zoom));
  const size = scale.gameSize;
  if (size.width !== width || size.height !== height) {
    scale.resize(width, height);
  }
  game.canvas.style.width = '100%';
  game.canvas.style.height = '100%';
}
