"""Проверки исходников и готовых листов без запуска Phaser."""

import unittest

from PIL import Image

import draw_infantry as troops
import pack_soldier as player


class SpriteSheets(unittest.TestCase):
    def test_all_edges(self):
        cell = Image.new("RGBA", (player.CELL_W, player.CELL_H), "white")
        player.place(cell, 0, 0)
        for x, y in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            with self.subTest(x=x, y=y), self.assertRaises(SystemExit):
                player.place(cell, y, x)

    def test_soldier(self):
        sheet = Image.open(troops.ASSETS / "soldier.png")
        self.assertEqual(sheet.size, (384, 448))
        for name, row, count, center in player.CLIPS:
            frames = player.load_frames(troops.ASSETS / "character" / name)
            self.assertEqual(len(frames), count)
            for i, source in enumerate(frames):
                with self.subTest(name=name, index=i):
                    x, y = i * 48, row * 56
                    cell = sheet.crop((x, y, x + 48, y + 56))
                    left, top, right, bottom = source.getbbox()
                    ink = source.crop(source.getbbox())
                    scaled = ink.resize((ink.width * 2, ink.height * 2), Image.Resampling.NEAREST)
                    start = 24 - ink.width if center else left * 2 - 24
                    self.assertEqual(cell.getbbox(), (
                        start, 56 - 2 * (bottom - top), start + 2 * (right - left), 56,
                    ))
                    # У прозрачного фона GIF и PNG могут быть разные RGB.
                    actual = cell.crop(cell.getbbox()).convert("RGBa")
                    self.assertEqual(actual.tobytes(), scaled.convert("RGBa").tobytes())

    def test_infantry(self):
        for name, (base, _, flash) in troops.LOOKS.items():
            sheet = Image.open(troops.ASSETS / f"{name}.png")
            self.assertEqual(sheet.size, (350, 1007))
            self.assertEqual(sheet.tobytes(), troops.pack(name).tobytes())
            fire = Image.open(troops.ASSETS / "enemies" / name / troops.FRAMES[5])
            row = 0
            for height in range(8, 46):
                width = troops.width(height)
                for frame in range(7):
                    x = frame * width
                    cell = sheet.crop((x, row, x + width, row + height))
                    with self.subTest(name=name, height=height, frame=frame):
                        self.assertEqual(cell.getbbox()[3], height)
                        if frame == 5:
                            dx, rise = (-2, 14.5) if name == "infantry" else (-0.5, 20.5)
                            px = int(width / 2 + dx * height / base)
                            py = int(height - rise * height / base)
                            self.assertEqual(cell.getpixel((px, py)), fire.getpixel(flash))
                row += height
            self.assertEqual(row, sheet.height)


if __name__ == "__main__":
    unittest.main()
