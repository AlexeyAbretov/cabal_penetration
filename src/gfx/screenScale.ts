import type Phaser from 'phaser';
import { refitScreen } from '../screenFit';
import { screenScale, screenScaleOffered, setScreenScale } from '../screen';

/**
 * Кнопка масштаба в настройках. На плотном узком стекле, иначе ряд скрыт.
 * Значения — 1 и 1.2.
 */
export function mountScreenScale(game: Phaser.Game): {
  row: HTMLDivElement;
  paint: () => void;
} {
  const row = document.createElement('div');
  row.className = 'range-row';
  const name = document.createElement('span');
  name.className = 'help-key';
  name.textContent = 'Масштаб';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'range-switch';
  button.setAttribute('aria-label', 'Масштаб');
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.blur();
    setScreenScale(screenScale() === 1 ? 1.2 : 1);
    paint();
    refitScreen(game);
  });
  row.append(name, button);
  const paint = (): void => {
    const offered = screenScaleOffered();
    row.style.display = offered ? '' : 'none';
    if (!offered) {
      return;
    }
    const value = screenScale();
    const larger = value !== 1;
    button.textContent = larger ? '1.2' : '1';
    button.classList.toggle('is-on', larger);
    button.setAttribute('aria-pressed', larger ? 'true' : 'false');
  };
  paint();
  return { row, paint };
}
