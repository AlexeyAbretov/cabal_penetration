# Портальный доковый кран

Один и тот же кран, два листа. Стрела на обоих поднята вправо: поворот меняет только портал. Постановка влево — зеркало правого листа.

Портал: две передние ноги, ригель, ворота между ног, тележки на рельсовых опорах. Задние ноги с фронта закрыты передними. На ригеле машинное отделение и тёмное окно кабины. Решётчатая стрела уходит вверх вправо, тросы по стреле, пустой крюк под концом. Слева от отделения короткий противовес. Это не башенный кран и не контейнерный перегружатель: нет мачты, горизонтальной тележки и спредера.

Оригинал в генератор не кладётся. Инструмент — `create_image_pro_flash`. Фронт: длинная сторона 208 — 6 генераций. Поворот: длинная сторона 256 — 9 генераций. Два листа — 15.

Палитра одна на оба вызова. Цвета из палитры кадра: `line`, `steelDark`, `glass`, `steel`, `iron`, `steelLite`, `pebble`, `ironLite`, `glassLite`, `ink`. Холст ниже — у фронта. У поворота ширина своя.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 208 / 208 |
| `no_background` | true |
| `palette_name` | dock crane kit |
| `max_colors` | 10 |
| `palette` | `#1a140e`, `#1e3358`, `#243038`, `#3a5c9a`, `#6e6c66`, `#7aa4d4`, `#9a9078`, `#c8c4b4`, `#d5e6ec`, `#e7dcc4` |

## Фронт

Портал смотрит на зрителя и уже холста: он левее центра. Боковой ноги нет. Стрела крутая, около шестидесяти градусов, видна решёткой, не ребром. Кончик, тросы и крюк целиком в кадре, за ними остаётся пустая полоса.

`description`:

```text
One dock portal crane in a low frontal view, facing the viewer. A steel portal, narrower than the canvas and sitting left of center: two equal front legs and a crossbeam, an open gate between the legs, rail bogies at the feet. The rear legs are hidden directly behind the front legs. No side of the portal is visible. On the crossbeam, a compact machinery house with one small dark cabin window. A steep lattice jib, about sixty degrees, rises from the house toward the upper right, its lattice side facing the viewer, cables along the jib, an empty hook hanging under the tip. A short counterjib to the left of the house with a plain steel counterweight box. Matte blue-gray steel, darker joints, pale iron highlights. Flat pixel art, hard edges, only the given colors. The whole jib stays inside the frame. The counterweight nearly touches the left edge. The jib tip is the highest and rightmost point, and a few pixels of empty canvas remain past the tip, the cables and the hook, so none of them are cut off. The bogies sit on the bottom edge. Transparent background. No ground, no rails, no shadow, no load, no container, no ship, no people, no letters, no tower mast, no horizontal trolley, no spreader, no second crane.
```

## Чуть вправо

Тот же кран. Портал едва довернут на восток: широкие ворота уходят вправо, слева только узкая полоска западного бока. Это не вид сбоку.

Холст шире фронта: слева задняя нога, справа за кончиком стрелы остаётся пустая четверть кадра. Кран не растягивается на всю ширину. Остальные поля те же.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 256 / 208 |

`description`:

```text
One dock portal crane in a low three-quarter view, turned only slightly to the right, drawn smaller than this wide canvas. The portal face looks east: it is the wide gate and it angles away toward the right by a small amount. A narrow strip of the west side shows on the left: the rear-left leg and a thin depth of the crossbeam. This is not a side view. Two front legs and a crossbeam, an open gate between the legs, rail bogies at the feet. On the crossbeam, a compact machinery house with one small dark cabin window. A steep lattice jib, about sixty degrees, rises from the house toward the upper right, its lattice side facing the viewer, cables along the jib, an empty hook hanging under the tip. A short counterjib to the left of the house with a plain steel counterweight box. Matte blue-gray steel, darker joints, pale iron highlights. Flat pixel art, hard edges, only the given colors. The crane sits in the left and middle of the frame and does not grow to fill the width. Empty canvas remains past the rear-left leg. The whole jib, the cables and the hook stop well inside the frame: about a quarter of the canvas stays empty to the right of the tip and a clear band stays empty above it. Nothing is cut off. The bogies sit above the bottom edge. Transparent background. No ground, no rails, no shadow, no load, no container, no ship, no people, no letters, no tower mast, no horizontal trolley, no spreader, no second crane.
```
