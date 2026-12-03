"""Generates the side images of the Moti Setup welcome/finish pages (and the uninstaller's).

The image control on those pages grows with the Windows display scale, so Setup carries one image per width and picks
the closest one at run time (build/installer.nsh, motiFitSidebar). Every image has the same proportions; Setup scales
the chosen one to the control's width and the bottom, plain background, may be cut on a wide dialog.

    python build/installer-art/generate.py            (from front/, needs Pillow)

Changing RATIO or WIDTHS also needs the same change in build/installer.nsh.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

WIDTHS = (164, 194, 237, 290, 355, 434)  # 100 % (MS Shell Dlg) … about 225 % (Malgun Gothic 9 pt)
RATIO = 2.25  # height / width
SUPERSAMPLE = 4


def rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def side_image(icon, width):
    height = round(width * RATIO)
    w, h = width * SUPERSAMPLE, height * SUPERSAMPLE

    # Calm mint background, a little lighter at the top (the app's sidebar #f5faf7 → active #dcefe5).
    top, bottom = rgb('#F1F9F5'), rgb('#D5EEE1')
    column = Image.new('RGB', (1, h))
    for y in range(h):
        t = (y / (h - 1)) ** 1.15
        column.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    image = column.resize((w, h)).convert('RGBA')

    def glow(base, cx, cy, radius, color, alpha):
        layer = Image.new('RGBA', (w, h), color + (0,))
        mask = Image.new('L', (w, h), 0)
        ImageDraw.Draw(mask).ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=round(255 * alpha))
        layer.putalpha(mask.filter(ImageFilter.GaussianBlur(radius * 0.45)))
        return Image.alpha_composite(base, layer)

    # Soft light from the top left; faint traces of the icon's blue → green → lime gradient.
    image = glow(image, w * 0.15, h * 0.10, w * 0.95, (255, 255, 255), 0.75)
    image = glow(image, w * 1.05, h * 0.02, w * 0.55, rgb('#1CB0F6'), 0.10)
    image = glow(image, w * 0.00, h * 0.98, w * 0.75, rgb('#58CC02'), 0.10)

    # Quiet rings around the icon.
    icon_size = round(w * 0.40)
    cx, cy = w * 0.5, w * 0.86
    rings = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(rings)
    for index, scale in enumerate((0.36, 0.52, 0.72, 0.98, 1.32)):
        radius = w * scale
        draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius],
                     outline=(255, 255, 255, round(255 * (0.62 - index * 0.09))), width=max(1, round(w * 0.008)))
    image = Image.alpha_composite(image, rings)

    # App icon with a soft teal shadow.
    mark = icon.resize((icon_size, icon_size), Image.LANCZOS)
    x, y = round(cx - icon_size / 2), round(cy - icon_size / 2)
    shadow_mask = Image.new('L', (w, h), 0)
    shadow_mask.paste(mark.getchannel('A'), (x, y + round(w * 0.03)))
    shadow = Image.new('RGBA', (w, h), rgb('#087A73') + (0,))
    shadow.putalpha(shadow_mask.filter(ImageFilter.GaussianBlur(w * 0.035)).point(lambda v: round(v * 0.30)))
    image = Image.alpha_composite(image, shadow)
    image.alpha_composite(mark, (x, y))

    return image.convert('RGB').resize((width, height), Image.LANCZOS)


def main():
    front = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--icon', type=Path, default=front / 'public' / 'icon.png')
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    icon = Image.open(args.icon).convert('RGBA')
    for width in WIDTHS:
        path = args.out / f'sidebar-{width}.bmp'
        side_image(icon, width).save(path)  # 24-bit BMP: what LoadImage and the NSIS image controls read
        print(path)


if __name__ == '__main__':
    main()
