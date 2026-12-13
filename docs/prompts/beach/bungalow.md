# Бунгало

Одноэтажный каменный дом. Три листа одной камеры, чтобы ставить на сцену разные повороты: только фасад, разворот вправо, разворот влево. Это один и тот же дом. Дверь, два окна и крыльцо стоят на фасаде. На боковой стене одно окно и торец крыши.

Стены, крыша, пол крыльца, столбы и борт — тёсаный камень с тёмными швами. Дверь тёмная, без досок.

Лист целый. Трещины стадий и обрушение рисует код, как у ангаров: по непрозрачному фасаду, без дыр в картинке. Окна залиты тёмным, это не вырезы. Трещину код чертит `#1a140e` и `#7a4024`.

Оригинал в генератор не кладётся. Инструмент — `create_image_pro_flash`. Длинная сторона 128 — 6 генераций. Три листа — 18.

Холст и палитра одни на все три вызова.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 128 / 80 |
| `no_background` | true |
| `palette_name` | bungalow kit |
| `max_colors` | 10 |
| `palette` | `#1a140e`, `#243038`, `#2a241c`, `#564e44`, `#6f6556`, `#8a8072`, `#9a9078`, `#a89880`, `#b2a894`, `#d4c8b2` |

## Фасад

Широкая стена смотрит на зрителя. Боковой стены и торца крыши нет.

`description`:

```text
One single-storey stone bungalow in a low three-quarter view, front facade only. The front wall faces the viewer and fills the width. No side wall and no gable end are visible. Cut stone block walls with dark joints, a gable roof of the same stone with the ridge running left to right and the front slope coming toward the viewer, two small dark filled windows, a narrow dark door in the center. A shallow stone porch on the front: a stone deck at the door, two stone posts, a low stone rail, the roof eave covering the deck. Walls, roof and windows are solid, with no cracks and no holes. Flat pixel art, hard edges, only the given colors. The roof nearly touches the top edge, the walls nearly touch the left and right edges, the porch deck sits on the bottom edge. Transparent background. No ground, no shadow, no plants, no people, no letters, no wood, no second building.
```

## Вправо

Фасад повёрнут на восток: это широкая стена, она уходит вправо. Слева видна часть западной стены.

`description`:

```text
One single-storey stone bungalow in a low three-quarter view. The front facade faces east: it is the wide wall and it angles away toward the right. A narrow part of the west side wall shows on the left, with the gable end of the roof and one small dark filled window. Cut stone block walls with dark joints, a gable roof of the same stone, the ridge running east to west, two small dark filled windows and a narrow dark door on the east facade. A shallow stone porch on the east facade: a stone deck at the door, two stone posts, a low stone rail, the roof eave covering the deck. Walls, roof and windows are solid, with no cracks and no holes. Flat pixel art, hard edges, only the given colors. The roof nearly touches the top edge, the west wall nearly touches the left edge, the east porch nearly touches the right edge, the walls and the porch deck sit on the bottom edge. Transparent background. No ground, no shadow, no plants, no people, no letters, no wood, no second building.
```

## Влево

Фасад повёрнут на запад: это широкая стена, она уходит влево. Справа видна часть восточной стены. Дверь, окна и крыльцо те же, что у поворота вправо, только на другом боку.

`description`:

```text
One single-storey stone bungalow in a low three-quarter view. The front facade faces west: it is the wide wall and it angles away toward the left. A narrow part of the east side wall shows on the right, with the gable end of the roof and one small dark filled window. Cut stone block walls with dark joints, a gable roof of the same stone, the ridge running east to west, two small dark filled windows and a narrow dark door on the west facade. A shallow stone porch on the west facade: a stone deck at the door, two stone posts, a low stone rail, the roof eave covering the deck. Walls, roof and windows are solid, with no cracks and no holes. Flat pixel art, hard edges, only the given colors. The roof nearly touches the top edge, the east wall nearly touches the right edge, the west porch nearly touches the left edge, the walls and the porch deck sit on the bottom edge. Transparent background. No ground, no shadow, no plants, no people, no letters, no wood, no second building.
```
