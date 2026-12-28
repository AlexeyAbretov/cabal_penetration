"""Все крупности пехоты напрямую из исходников, по семь кадров на ряд.

У каждого ряда своя высота в пикселях буфера. Порядок и шаг строки совпадают
с infantryCell в src/infantrySheet.ts. Ось бега общая для четырёх кадров.
"""

from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "public" / "assets"
HEIGHTS = range(8, 46)
FRAMES = (
    "running/frame_000.png",
    "running/frame_001.png",
    "running/frame_002.png",
    "running/frame_003.png",
    "shooting/frame_000.png",
    "shooting/frame_002.png",
    "dead/frame_000.png",
)
# Высота ряда в исходных пикселях, ось бега, центр вспышки в кадре 5.
LOOKS = {
    "infantry": (33, 26, (22, 25)),
    "infantry2": (45, 35, (31, 33)),
}


def width(height: int) -> int:
    # Самый широкий кадр — лежащий боец 49×29 при росте 45.
    return (11 * height + 9) // 10


# Тёмный контур, холодный металл и тёплые ремни разделяются и на траве.
# Вспышка и прозрачность исходника сохраняются.
PALETTE = {
    "infantry": {
        0x2F2A32: 0x171524, 0x373138: 0x252335, 0x3C373E: 0x343248,
        0x433E45: 0x514F68, 0x4B464D: 0x73748B, 0x54525D: 0x85899E,
        0x554B48: 0x504344, 0x635A56: 0x897362, 0x4E3A3A: 0x462B30,
        0xF6B89A: 0xFFD6A0, 0xF5B799: 0xFFD6A0, 0xC5A076: 0xEDB86F,
        0xA68263: 0xB77948, 0xA27E5F: 0xB77948, 0xD8B184: 0xFFCF89,
    },
    "infantry2": {
        0x2A241C: 0x201923, 0x3A3834: 0x514858, 0xC4A878: 0xF1C577,
        0x6A5A38: 0x94633F, 0x8A8680: 0xAB927B, 0x4A4632: 0x716253,
        0x5C4630: 0x826045, 0x3E3424: 0x392937, 0x8A5A3C: 0xCE8656,
    },
}


def prepare(name: str, index: int) -> Image.Image:
    source = Image.open(ASSETS / "enemies" / name / FRAMES[index]).convert("RGBA")
    colors = PALETTE[name]
    for y in range(source.height):
        for x in range(source.width):
            r, g, b, alpha = source.getpixel((x, y))
            color = colors.get(r << 16 | g << 8 | b)
            if color is not None and alpha:
                source.putpixel((x, y), (color >> 16, (color >> 8) & 255, color & 255, alpha))
    if name == "infantry" and index < 6:
        # Слева на каске — две ступени света. В каждом кадре бега
        # отсчёт от макушки, поэтому блик двигается вместе с головой.
        top = source.getbbox()[1]
        cap = source.crop((0, top, source.width, top + 1)).getbbox()
        for dy, offset, length, color in (
            (1, 0, 4, 0x8B91AC), (2, -1, 3, 0xADB6C7),
            (3, -2, 3, 0x8289A6), (4, -2, 2, 0x737995),
        ):
            for x in range(cap[0] + offset, cap[0] + offset + length):
                if source.getpixel((x, top + dy))[:3] == (81, 79, 104):
                    source.putpixel((x, top + dy), (color >> 16, (color >> 8) & 255, color & 255, 255))
    return source


def pack(name: str) -> Image.Image:
    base, run_axis, flash = LOOKS[name]
    sources = [prepare(name, i) for i in range(len(FRAMES))]
    sheet = Image.new("RGBA", (width(max(HEIGHTS)) * len(FRAMES), sum(HEIGHTS)))
    row = 0
    for h in HEIGHTS:
        w = width(h)
        scale = h / base
        for index, source in enumerate(sources):
            left, top, right, bottom = source.getbbox()
            axis = run_axis if index < 4 else (left + right) / 2
            # Положение по X не зависит от размаха рук в этом шаге.
            x = round(w / 2 + (left - axis) * scale)
            dw = round((right - left) * scale)
            dh = round((bottom - top) * scale)
            if x < 0 or x + dw > w or dh > h:
                raise ValueError(f"{name} {index}, рост {h}: обрезка")
            ink = source.crop((left, top, right, bottom)).resize((dw, dh), Image.Resampling.NEAREST)
            # При уменьшении тонкая подошва может попасть между двумя пробами.
            bounds = ink.getbbox()
            if not bounds:
                raise ValueError(f"{name} {index}, рост {h}: пустой кадр")
            cell = Image.new("RGBA", (w, h))
            cell.paste(ink, (x, h - bounds[3]))
            if index == 5:
                # Центр вспышки сохраняется даже на дальней линии.
                fx = int(w / 2 + (flash[0] + 0.5 - axis) * scale)
                fy = int(h - (bottom - flash[1] - 0.5) * scale)
                cell.putpixel((fx, fy), source.getpixel(flash))
            sheet.paste(cell, (index * w, row))
        row += h
    return sheet


if __name__ == "__main__":
    for look in LOOKS:
        atlas = pack(look)
        atlas.save(ASSETS / f"{look}.png")
        print(look, atlas.size)
