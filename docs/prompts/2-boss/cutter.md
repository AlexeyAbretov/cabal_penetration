# Военный катер, босс пляжа

Выходит на картинке 2-4, когда полоска `ENEMY` уже пуста. Строгий борт: нос влево, корма вправо, палуба сверху, днище снизу. Камера смотрит в борт. Катер короче холста. Целый нос и целая корма внутри кадра, слева и справа пустая полоса примерно в 16 пикселей. Края холста корпус не режут.

Пушка на баке, у носа. Две ракетные установки на ближнем борту: одна сразу за пушкой, другая за рубкой. В каждой ровно три шахты в один горизонтальный ряд. Дальний борт за корпусом не виден. Ракеты в лист не входят: шахты пустые, залп — отдельный спрайт.

Юг — на зрителя, из стены борта. В дуло и в каждую шахту смотришь, отверстие чуть вытянуто по вертикали: ствол едва кивнул вниз и не повернулся к носу. Вдоль палубы и в борта установки не смотрят. Рубка между установками.

Оригинал в генератор не кладётся. Инструмент — `create_image_pro_flash`. Длинная сторона 256 — 9 генераций.

Вправо игра зеркалит.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 256 / 112 |
| `no_background` | true |
| `palette_name` | olive kit |
| `max_colors` | 10 |
| `palette` | `#1a140e`, `#222818`, `#343c28`, `#4a5238`, `#62684c`, `#8a8468`, `#6e6c66`, `#c8c4b4`, `#d5e6ec`, `#e7dcc4` |

`description`:

```text
One military patrol boat in pure side profile, centered on this canvas. It is a machine. The bow points left, the stern points right, the deck is up, the keel is down. The hull is shorter than the canvas. The complete bow and the complete stern both sit inside the frame, with about 16 pixels of empty canvas to the left of the bow tip and about 16 pixels to the right of the stern. Neither end touches the frame, and neither end is cut off. On the foredeck near the bow, one gun. Its barrel leaves the mount and points at the viewer, not toward the bow and not toward the stern. You look into the bore. The opening is a slight vertical oval, as if the muzzle nods down by only a few degrees while staying aimed at the viewer. On the near flank, two rocket launchers. One sits just behind the gun. The other sits aft of the wheelhouse. Each launcher is a short iron box of exactly three open tubes in one horizontal row. All six tubes point at the viewer, not along the hull. You look into each tube. Each opening is a slight vertical oval. Seven openings in all: one gun bore and six rocket tubes. A small wheelhouse with pale glass sits between the two launchers. The far side stays hidden behind the hull. Matte olive drab hull, a darker lower hull, iron-gray gun and launchers. Flat pixel art, hard edges, only the given colors. The cabin stays below the top edge. The keel stays above the bottom edge. Transparent background. No person, no sailor, no water, no wake, no shore, no shadow, no flag, no letters, no radar, no second gun, no missile in a tube, no smoke, no second boat. No cropped bow, no cropped stern.
```
