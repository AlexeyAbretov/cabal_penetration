"""Лист солдата из роликов public/assets/character.

Двойной пиксель исходника даёт стойку 32×54 в кадре 48×56.
Опора во всех позах — середина нижней границы клетки. В шаге и беге
сохраняем ось холста, в перекате центрируем движущийся контур.

Ряды веера и длинного кувырка пустые. Игра их не крутит.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image

CELL_W = 48
CELL_H = 56
COLS = 8
ROWS = 8
SRC = 48
SCALE = 2

# Файл, ряд листа, сколько кадров, центрировать ли перекат.
CLIPS = (
    ("idle.gif", 0, 4, False),
    ("knee_idle.gif", 1, 4, False),
    ("walking.gif", 2, 8, False),
    ("running.gif", 3, 8, False),
    ("rolling.gif", 4, 6, True),
)


def load_frames(path: Path) -> list[Image.Image]:
    frames: list[Image.Image] = []
    with Image.open(path) as image:
        for index in range(image.n_frames):
            image.seek(index)
            frames.append(image.convert("RGBA"))
    return frames


def bounds(frame: Image.Image) -> tuple[int, int, int, int]:
    box = frame.getbbox()
    if box is None:
        raise SystemExit("пустой кадр")
    return box


def place(frame: Image.Image, shift: int, x0: int) -> Image.Image:
    left, top, right, bottom = bounds(frame)
    if left - x0 < 0 or right - x0 > CELL_W:
        raise SystemExit(f"обрезка по X: {left - x0}…{right - x0}")
    if top + shift < 0 or bottom + shift > CELL_H:
        raise SystemExit(f"обрезка по Y: {top + shift}…{bottom + shift}")
    cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    cell.paste(frame, (-x0, shift), frame)
    return cell


def pack(root: Path) -> Image.Image:
    folder = root / "public" / "assets" / "character"
    sheet = Image.new("RGBA", (CELL_W * COLS, CELL_H * ROWS), (0, 0, 0, 0))
    for name, row, count, center in CLIPS:
        frames = load_frames(folder / name)
        if len(frames) != count:
            raise SystemExit(f"{name}: кадров {len(frames)}, в листе {count}")
        for index, source in enumerate(frames):
            if source.size != (SRC, SRC):
                raise SystemExit(f"{name}: холст {source.size}, нужен {SRC}×{SRC}")
            frame = source.resize((SRC * SCALE, SRC * SCALE), Image.Resampling.NEAREST)
            left, _, right, bottom = bounds(frame)
            axis = (left + right) // 2 if center else frame.width // 2
            try:
                cell = place(frame, CELL_H - bottom, axis - CELL_W // 2)
            except SystemExit as error:
                raise SystemExit(f"{name} {index}: {error}") from error
            sheet.paste(cell, (index * CELL_W, row * CELL_H))
    return sheet


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    sheet = pack(root)
    out = root / "public" / "assets" / "soldier.png"
    sheet.save(out)
    print(f"{sheet.size[0]}x{sheet.size[1]} -> {out}")


if __name__ == "__main__":
    main()
