# Вилла, 2-4

Только здание. Тот же дом, что на `public/assets/villa.png`: три этажа, двускатная крыша, разворот вправо. Правого забора и открытой террасы нет. Деревья, озеро, газон и дорога в лист не входят.

Подошва стоит на верхнем крае озера, крыша доходит до верха сцены. На опорном кадре 512×448 это небо 161 и ещё 36 пикселей до воды. Холст на пиксель короче этой полосы: 196. Ширина 220: на листе 128×80 дом без забора занимает левые 89 пикселей.

Оригинал аркады в генератор не кладётся. Референс — свой `public/assets/villa.png`. Инструмент — `create_image_pro`. Длинная сторона 220: один кадр, 10 генераций.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 220 / 196 |
| `no_background` | true |
| `reference_images` | один файл `public/assets/villa.png` |
| `usage` | `Same villa. Copy the house: cream walls, brown gable roof, dark windows, wooden door, three-quarter view turned to the right. Do not copy the open terrace, the stone fence, or the parapet on the right.` |
| `palette_name` | villa kit |
| `max_colors` | 10 |
| `palette` | `#1e3358`, `#5a3a1e`, `#863616`, `#8a5c32`, `#c65c2c`, `#e48c4a`, `#c2ae84`, `#9a9078`, `#e7d7b4`, `#f7edd6` |

`description`:

```text
One three-storey villa in a low three-quarter view, turned to the right. The front facade faces east: it is the wide wall and it angles away toward the right. A narrow part of the west side wall shows on the left, with its own small dark windows and the gable end of the roof. Cream plaster walls, a brown gable roof, the ridge running east to west, three rows of small dark windows on the east facade, a narrow wooden door on the east ground floor. The building ends at the east wall. No terrace, no fence, no parapet, no awning, and no open floor to the right of the walls. Flat pixel art, hard edges, only the given colors. The roof nearly touches the top edge, the west wall nearly touches the left edge, the east wall nearly touches the right edge, the walls sit on the bottom edge. Transparent background. No trees, no water, no road, no grass, no people, no furniture, no letters, no second building, no shadow on the ground.
```
