"""Make the Chrome Web Store images: four 1280x800 screenshots and the 440x280 promo tile.

    python scripts/store-assets.py

Reads the still frames in docs/media/ and the icon in public/icons/, and writes PNGs to
release/store/. The stills are placed at their own size (no scaling), so they stay sharp.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "docs" / "media"
OUT = ROOT / "release" / "store"

NAVY = (27, 38, 66)
NAVY_DEEP = (19, 27, 49)
GOLD = (247, 196, 72)
INK = (240, 243, 250)
MUTED = (167, 178, 210)

FONT_DIRS = [Path("C:/Windows/Fonts"), Path("/Library/Fonts"), Path("/System/Library/Fonts"), Path("/usr/share/fonts/truetype/dejavu")]


def font(names, size):
    for d in FONT_DIRS:
        for n in names:
            p = d / n
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


BOLD = ["segoeuib.ttf", "SF-Pro-Display-Bold.otf", "DejaVuSans-Bold.ttf"]
SEMI = ["seguisb.ttf", "SF-Pro-Display-Semibold.otf", "DejaVuSans-Bold.ttf"]
REG = ["segoeui.ttf", "SF-Pro-Display-Regular.otf", "DejaVuSans.ttf"]


def background(w, h):
    """Navy with a soft vertical fade, so the frame doesn't look flat."""
    im = Image.new("RGB", (w, h), NAVY)
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(NAVY, NAVY_DEEP)))
    return im


def framed(shot, radius=14):
    """The screenshot with rounded corners and a soft shadow, on a transparent layer."""
    shot = shot.convert("RGBA")
    w, h = shot.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    pad = 40
    layer = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([pad, pad + 10, pad + w, pad + h + 10], radius=radius, fill=(0, 0, 0, 120))
    layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
    layer.paste(shot, (pad, pad), mask)
    return layer, pad


def mark(size):
    """The bolt from the icon, without its tile."""
    return Image.open(ROOT / "public" / "icons" / "icon-128.png").convert("RGBA").resize((size, size), Image.LANCZOS)


def wide_shot(still, title, out):
    """A 960x600 recording frame under a one-line caption."""
    W, H = 1280, 800
    im = background(W, H).convert("RGBA")
    d = ImageDraw.Draw(im)
    f = font(BOLD, 44)
    tw = d.textlength(title, font=f)
    d.text(((W - tw) / 2, 52), title, font=f, fill=INK)
    layer, pad = framed(Image.open(MEDIA / still))
    im.alpha_composite(layer, ((W - 960) // 2 - pad, 168 - pad))
    im.convert("RGB").save(OUT / out)


def panel_shot(out):
    """The side panel frame (400x720) beside a short list of what it does."""
    W, H = 1280, 800
    im = background(W, H).convert("RGBA")
    d = ImageDraw.Draw(im)
    layer, pad = framed(Image.open(MEDIA / "side-panel-still.webp"))
    im.alpha_composite(layer, (W - 400 - 150 - pad, 40 - pad))
    x = 150
    d.text((x, 190), "Every pin and todo,", font=font(BOLD, 50), fill=INK)
    d.text((x, 252), "in one side panel.", font=font(BOLD, 50), fill=INK)
    items = [
        "Grouped by chat, the open chat first",
        "Search whole answers and your notes",
        "Open a pin from any chat",
        "Back up and import everything",
    ]
    f = font(REG, 26)
    y = 360
    for it in items:
        d.ellipse([x, y + 12, x + 10, y + 22], fill=GOLD)
        d.text((x + 26, y), it, font=f, fill=MUTED)
        y += 52
    im.convert("RGB").save(OUT / out)


def promo_small(out):
    W, H = 440, 280
    im = background(W, H).convert("RGBA")
    d = ImageDraw.Draw(im)
    im.alpha_composite(mark(84), (36, 48))
    d.text((36, 150), "Supertools", font=font(BOLD, 46), fill=INK)
    d.text((38, 204), "for Claude", font=font(SEMI, 26), fill=GOLD)
    im.convert("RGB").save(OUT / out)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    wide_shot("pin-and-jump-still.webp", "Pin an answer. Jump back in one click.", "screenshot-1-pin.png")
    wide_shot("make-todos-still.webp", "Turn a plan into a todo list.", "screenshot-2-todos.png")
    wide_shot("collapse-still.webp", "Fold a long chat down to your questions.", "screenshot-3-fold.png")
    panel_shot("screenshot-4-panel.png")
    promo_small("promo-small.png")
    for p in sorted(OUT.iterdir()):
        print(p.relative_to(ROOT), Image.open(p).size)


if __name__ == "__main__":
    main()
