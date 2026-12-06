"""
Renders the app icons from tools/icon.svg (headless Chromium via Playwright, then Pillow):
  - iOS:     iosApp/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png  (opaque, no alpha)
  - Android: androidApp/src/main/res/mipmap-*/ic_launcher_foreground.png          (adaptive foreground)
  - Play:    store/play-icon-512.png (opaque) and store/play-feature-1024x500.png
Run from mobile/: python3 tools/make_icons.py
"""
import io
import os

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.dirname(HERE)
SVG = open(os.path.join(HERE, "icon.svg"), encoding="utf-8").read()

# Android adaptive-icon foreground: 108 dp canvas per density; artwork kept inside the 66 dp safe zone.
ANDROID_DENSITIES = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


def render(page, html: str, width: int, height: int) -> Image.Image:
    """Screenshots `html` at width×height (transparent where the page has no background)."""
    page.set_viewport_size({"width": width, "height": height})
    page.set_content(f"<html><body style='margin:0;background:transparent'>{html}</body></html>")
    return Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert("RGBA")


def full_icon(size: int) -> str:
    """The whole icon (background + artwork) at size×size."""
    return SVG.replace('<svg ', f'<svg width="{size}" height="{size}" ', 1)


def foreground(size: int) -> str:
    """Artwork only (no sky, no hill), shrunk to the adaptive icon's safe zone and centred."""
    art = SVG.replace('<rect id="bg"', '<rect id="bg" visibility="hidden"').replace('<ellipse cx="512" cy="1010"', '<ellipse visibility="hidden" cx="512" cy="1010"')
    # Star + bubble span about x 200–835, y 155–725 (centre 518, 440). Scaled by 0.8 they fill ~50% of the
    # canvas, inside the 61% safe circle; the translate moves their centre to the canvas centre.
    scale, cx, cy = 0.8, 518, 440
    inner = art.split(">", 1)[1].rsplit("</svg>", 1)[0]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024">'
            f'<g transform="translate({512 - scale * cx} {512 - scale * cy}) scale({scale})">{inner}</g></svg>')


def opaque(img: Image.Image) -> Image.Image:
    """Flattens onto white and drops the alpha channel (App Store and Play reject transparent icons)."""
    base = Image.new("RGB", img.size, (255, 255, 255))
    base.paste(img, mask=img.split()[3])
    return base


def main() -> None:
    store = os.path.join(MOBILE, "store")
    os.makedirs(store, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()

        ios = os.path.join(MOBILE, "iosApp/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png")
        opaque(render(page, full_icon(1024), 1024, 1024)).save(ios)
        opaque(render(page, full_icon(512), 512, 512)).save(os.path.join(store, "play-icon-512.png"))

        for density, px in ANDROID_DENSITIES.items():
            folder = os.path.join(MOBILE, f"androidApp/src/main/res/mipmap-{density}")
            os.makedirs(folder, exist_ok=True)
            render(page, foreground(px), px, px).save(os.path.join(folder, "ic_launcher_foreground.png"))

        # Play feature graphic: sky banner with the icon art and the name.
        banner = f"""
          <div style="width:1024px;height:500px;background:linear-gradient(#9AD8EE,#5FB4DA);display:flex;align-items:center;gap:40px;padding-left:70px;box-sizing:border-box;font-family:Arial Rounded MT Bold,Arial,sans-serif">
            <div style="width:380px;height:380px;border-radius:84px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.18)">{full_icon(380)}</div>
            <div style="color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.12)"><div style="font-size:80px;font-weight:900;line-height:1">Teeny-tiny<br>Thinkers</div>
            <div style="font-size:34px;margin-top:18px;font-weight:700">Puzzles, letters &amp; colors<br>for ages 2–8</div></div>
          </div>"""
        opaque(render(page, banner, 1024, 500)).save(os.path.join(store, "play-feature-1024x500.png"))
        browser.close()
    print("icons written")


if __name__ == "__main__":
    main()
