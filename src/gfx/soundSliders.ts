/**
 * Два бегунка громкости. Заставка, бой и полигон рисуют одни и те же.
 * Число пишет текущий режим: у заставки и боя оно общее.
 */

import {
  effectsLevel,
  musicLevel,
  setEffectsLevel,
  setMusicLevel,
} from '../soundVolume';

export type SoundSlider = {
  row: HTMLDivElement;
  input: HTMLInputElement;
  value: HTMLSpanElement;
};

export function mountSoundSliders(onMix: () => void): {
  music: SoundSlider;
  effects: SoundSlider;
  paint: () => void;
} {
  const music = soundRow('Музыка');
  const effects = soundRow('Эффекты');
  const paint = (): void => {
    paintSlider(music, musicLevel());
    paintSlider(effects, effectsLevel());
  };
  bindSlider(music, setMusicLevel, onMix);
  bindSlider(effects, setEffectsLevel, onMix);
  paint();
  return { music, effects, paint };
}

function soundRow(label: string): SoundSlider {
  const row = document.createElement('div');
  row.className = 'range-row sound-row';
  const name = document.createElement('span');
  name.className = 'help-key';
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'sound-slider';
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.setAttribute('aria-label', label);
  const value = document.createElement('span');
  value.className = 'sound-value';
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
    }
  });
  row.append(name, input, value);
  return { row, input, value };
}

function bindSlider(
  slider: SoundSlider,
  write: (level: number) => void,
  onMix: () => void,
): void {
  slider.input.addEventListener('input', () => {
    write(Number(slider.input.value));
    slider.value.textContent = percent(Number(slider.input.value));
    onMix();
  });
}

function paintSlider(slider: SoundSlider, level: number): void {
  slider.input.value = String(level);
  slider.value.textContent = percent(level);
}

function percent(level: number): string {
  return `${Math.round(level * 100)}%`;
}
