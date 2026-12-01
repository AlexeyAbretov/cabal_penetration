# Ящик стены, 1-4

Передняя стена аэродрома. Один и тот же ящик стоит встык, дыра посередине остаётся пустой. Высота кадра 48, как у листа передней стены. Надпись `HIGH EXPLOSIVE`, если буквы развалятся, дописывает код.

Оригинал в генератор не кладётся. Инструмент целого кадра и куч — `create_image_pro_flash`.

## Целый

| Поле | Значение |
| --- | --- |
| `width` / `height` | 64 / 48 |
| `no_background` | true |
| `palette_name` | field kit |
| `max_colors` | 6 |
| `palette` | `#1a140e`, `#5a3a1e`, `#8a6234`, `#8a5c32`, `#c4a36a`, `#c49860` |

`description`:

```text
One wooden ammo crate standing upright, front face toward the viewer, a thin lid edge visible on top. Khaki planks, darker corner posts, two dark horizontal bands. Block letters HIGH EXPLOSIVE in dark ink across the front, split on two lines. A few chipped edges and nail heads. Flat pixel art, hard edges, only the given colors. The crate fills the canvas and its base sits on the bottom edge. Transparent background. No ground, no shadow, no second crate, no soldier.
```

## Ролик слома

Целый кадр, если он получен картинкой, сначала кладётся в объект через `import_object`. Разрушение делает `animate_object`. Холст остаётся 64×48, низ не прыгает.

`keep_first_frame: true` при восьми кадрах движения даёт девять сохранённых: нулевой — целый ящик, восьмой — куча.

| Поле | Значение |
| --- | --- |
| `mode` | `v3` |
| `frame_count` | 8 |
| `keep_first_frame` | true |
| `palette_name` | field kit |
| `max_colors` | 6 |
| `palette` | `#1a140e`, `#5a3a1e`, `#8a6234`, `#8a5c32`, `#c4a36a`, `#c49860` |

`animation_description`:

```text
The object shatters into pieces without changing its position. It cracks completely—frame and all—and then the fragments fly upward and outward as small, solid pieces of the same material. In the center, a small orange "star" flashes for two frames. There is no smoke or trail of fire. The final frame shows nothing but empty space, save for two or three fragments near the bottom edge. Transparent background. Play once.
```
