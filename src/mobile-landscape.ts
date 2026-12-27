import type Phaser from 'phaser';

/**
 * На узком стекле игра рассчитана на широкую сторону: портрет переворачиваем в
 * ландшафт.
 */

export function coarsePointer(): boolean {
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

/** CSS вращает #game по часовой стрелке. Поворот устройства учёл браузер. */
export function canvasShare(x: number, y: number, turned: boolean) {
  return turned ? { x: y, y: 1 - x } : { x, y };
}

export function cssTurned(): boolean {
  return document.documentElement.classList.contains('force-landscape');
}

/** До проверки кнопок возвращаем обе оси в систему холста. */
export function bindLandscapeInput(game: Phaser.Game): void {
  const transform = game.input.transformPointer.bind(game.input);
  game.input.transformPointer = (pointer, pageX, pageY, move) => {
    const box = game.scale.canvasBounds;
    if (cssTurned() && box.width && box.height) {
      const p = canvasShare(
        (pageX - box.x) / box.width,
        (pageY - box.y) / box.height,
        true,
      );
      pageX = box.x + p.x * box.width;
      pageY = box.y + p.y * box.height;
    }
    transform(pointer, pageX, pageY, move);
  };
}

/** При resize используем новый кадр до обновления матрицы камеры. */
export function mouseInFrame(
  event: MouseEvent,
  box: DOMRect,
  frame: { x: number; y: number; width: number; height: number },
) {
  const p = canvasShare(
    (event.clientX - box.left) / box.width,
    (event.clientY - box.top) / box.height,
    cssTurned(),
  );
  return { x: frame.x + p.x * frame.width, y: frame.y + p.y * frame.height };
}

function rawViewport(): { width: number; height: number } {
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  return { width, height };
}

/** Портрет на пальцевом экране: кадр считаем по длинной и короткой стороне. */
export function cssViewportSize(): { width: number; height: number } {
  const { width, height } = rawViewport();
  if (!coarsePointer() || width >= height) {
    return { width, height };
  }
  return { width: Math.max(width, height), height: Math.min(width, height) };
}

function portraitOnCoarse(): boolean {
  if (!coarsePointer()) {
    return false;
  }
  const { width, height } = rawViewport();
  return width < height;
}

function syncDom(): void {
  document.documentElement.classList.toggle(
    'force-landscape',
    portraitOnCoarse(),
  );
}

function tryLandscapeLock(): void {
  if (!coarsePointer()) {
    return;
  }
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (mode: string) => Promise<void>;
  };
  if (!orientation?.lock) {
    return;
  }
  orientation.lock('landscape').catch(() => {});
}

export function initMobileLandscape(): void {
  if (typeof document === 'undefined') {
    return;
  }

  syncDom();
  window.matchMedia?.('(pointer: coarse)').addEventListener('change', () => {
    window.dispatchEvent(new Event('resize'));
  });
  window.addEventListener('resize', syncDom);
  window.visualViewport?.addEventListener('resize', syncDom);
  window.addEventListener('orientationchange', () => {
    requestAnimationFrame(() => {
      syncDom();
      window.dispatchEvent(new Event('resize'));
    });
  });
  document.addEventListener('pointerdown', tryLandscapeLock, {
    once: true,
    passive: true,
  });
  tryLandscapeLock();
}
