/** Строки окна помощи: компьютер и палец. */

export const keyHints: { key: string; act: string }[] = [
  { key: 'Мышь', act: 'Прицел' },
  { key: 'ЛКМ или пробел', act: 'Удерживайте для очереди' },
  { key: 'Правая, G', act: 'Граната' },
  { key: 'A, D, стрелки', act: 'Шаг' },
  { key: 'Shift и направление', act: 'Бег' },
  { key: 'S, стрелка вниз', act: 'Колено' },
  { key: 'Ctrl и направление', act: 'Перекат' },
  { key: 'Esc', act: 'Пауза' },
  { key: 'Наступить', act: 'Подбор' },
];

export const fingerHints: { key: string; act: string }[] = [
  { key: 'Ведите пальцем справа', act: 'Двигать прицел' },
  { key: 'Удерживайте справа', act: 'Огонь с места' },
  { key: 'Стик вбок', act: 'Шаг' },
  { key: 'Стик к краю', act: 'Бег' },
  { key: 'Стик вниз', act: 'Колено' },
  { key: 'Дважды в сторону', act: 'Перекат' },
  { key: 'Дважды вверх', act: 'Граната' },
  { key: 'Кнопка в углу', act: 'Пауза' },
  { key: 'Наступить', act: 'Подбор' },
];

/** На полигоне к обычным клавишам добавляются босс и победа. */
export function rangeKeyHints(
  range: boolean,
): readonly { key: string; act: string }[] {
  if (!range) {
    return keyHints;
  }
  return [
    ...keyHints,
    { key: 'B', act: 'Сразу к боссу' },
    { key: 'N', act: 'Сразу победа' },
  ];
}

export function fillHelpRows(
  list: HTMLElement,
  rows: readonly { key: string; act: string }[],
): void {
  list.replaceChildren();
  for (const row of rows) {
    const line = document.createElement('div');
    line.className = 'help-row';
    const key = document.createElement('span');
    key.className = 'help-key';
    key.textContent = row.key;
    const act = document.createElement('span');
    act.className = 'help-act';
    act.textContent = row.act;
    line.append(key, act);
    list.append(line);
  }
}
