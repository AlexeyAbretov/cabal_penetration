import type Phaser from 'phaser';
import { gameRuntime } from '../runtime';
import { cycleDetail, rangeDetail } from '../world/window';
import { refitScreen } from '../screenFit';
import { screenScale, screenScaleOffered, setScreenScale } from '../screen';

/**
 * На пробной 1-1 меняется плотность буфера на любом устройстве.
 * В старой раскладке доступен масштаб на плотном стекле.
 */
export function mountScreenScale(game: Phaser.Game): {
  row: HTMLDivElement;
  paint: () => void;
} {
  const detail = gameRuntime().projectedVillage;
  const label = detail ? 'Детализация' : 'Масштаб';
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
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.blur();
    if (detail) {
      cycleDetail();
    } else {
      setScreenScale(screenScale() === 1 ? 1.2 : 1);
    }
    paint();
    refitScreen(game);
  });
  row.append(name, button);
  const paint = (): void => {
    if (detail) {
      button.textContent = '×' + String(rangeDetail()).replace('.', ',');
      return;
    }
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
