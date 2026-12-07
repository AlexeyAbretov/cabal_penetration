# Ганшип-чинук, босс после 1-4

Отдельная картинка после площадки 1-4, со своей полоской. Длинный корпус с двумя винтами, кабина только у носа, рампа на хвосте закрыта. Хвостового винта нет.

Строгий борт, как у полевого вертолёта: нос у левого края, хвост у правого, крыша и оба диска сверху. Камера смотрит в борт. Юг — на зрителя, из стены борта. В дуло по-прежнему смотришь, отверстие чуть вытянуто по вертикали: ствол едва кивнул вниз и не повернулся к носу. Вдоль корпуса и под брюхо пушки не лежат. Три пушки дальнего борта за корпусом и в кадре не торчат. Между залпами очередь бьёт в корпус. Оранжевые снаряды — отдельный спрайт.

Оригинал в генератор не кладётся. Инструмент — `create_image_pro_flash`, тот же, что у самолётов 1-4. Длинная сторона 256 — 9 генераций.

Вправо игра зеркалит.

| Поле | Значение |
| --- | --- |
| `width` / `height` | 256 / 128 |
| `no_background` | true |
| `palette_name` | field kit |
| `max_colors` | 10 |
| `palette` | `#1a140e`, `#143d1e`, `#173f1c`, `#246428`, `#2e8f3c`, `#3d8a34`, `#6e6c66`, `#c8c4b4`, `#d5e6ec`, `#e7dcc4` |

`description`:

```text
One large tandem-rotor cargo helicopter in pure side profile, filling this canvas. It is a machine. The nose is the left edge, the tail is the right edge, the roof is the top, the belly is the bottom. On the middle of the near flank, three gun muzzles in a horizontal row. You still look into each bore: each barrel leaves the side wall and points at the viewer, not toward the nose and not toward the tail. Each opening is a slight vertical oval instead of a perfect circle, as if the muzzle nods down by only a few degrees while staying aimed at the viewer. Three more guns on the far side stay hidden behind the fuselage. Pale cockpit glass only at the front. A closed cargo ramp at the tail. Two blurred rotor discs seen edge-on above the roof, one over the nose and one over the tail. Short wheels on the bottom edge. Matte dark green hull, a darker belly, iron-gray muzzles. Flat pixel art, hard edges, only the given colors. The rotor discs nearly touch the top edge, the nose and the tail nearly touch the left and right edges, the wheels sit on the bottom edge. Transparent background. No person, no soldier, no human, no face, no ground, no shadow, no tail rotor, no wings, no bombs, no smoke, no letters, no second aircraft. No guns along the fuselage, no guns hanging under the belly.
```

## Винты

Целый кадр, если он получен картинкой, сначала кладётся в объект через `import_object`. Оба диска крутит `animate_object`. Холст остаётся 256×128, корпус и три дула не едут. `frame_count` 4 и `keep_first_frame: true` дают пять сохранённых кадров. Палитру в этот вызов не класть: у `v3` она не принимается, цвета уже на кадре.

| Поле | Значение |
| --- | --- |
| `mode` | `v3` |
| `frame_count` | 4 |
| `keep_first_frame` | true |
| `display_name` | rotor |

`animation_description`:

```text
The fuselage, cockpit, ramp, wheels and the three round muzzles stay pixel-locked. Only the two blurred rotor discs above the roof change shape, the front disc and the rear disc together. The last frame leads back into the first. Transparent background. Loop.
```
