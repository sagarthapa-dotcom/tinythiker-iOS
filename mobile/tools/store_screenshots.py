"""
Store screenshots of the real game at every size the App Store and Google Play ask for.

Each device size gets the same eight screens: the island map, a Picture Logic puzzle, the coloring book,
a colouring picture in progress, a Learn letter card, sudoku, math and the word game. Pictures are saved under
store/screenshots/<device>/NN-<screen>.png.

Sizes (portrait):
  ios-6.9      1320×2868  iPhone 6.9" (required)
  ipad-13      2064×2752  iPad 13" (required for iPad apps)
  play-phone   1080×1920  Android phone
  play-7in     1200×1920  Android 7" tablet
  play-10in    1600×2560  Android 10" tablet

Run from mobile/ after `node build.js` in the repo root: python3 tools/store_screenshots.py
"""
import os
import pathlib

from playwright.sync_api import sync_playwright

MOBILE = pathlib.Path(__file__).resolve().parent.parent
PAGE = MOBILE.parent / "dist" / "index.html"
OUT = MOBILE / "store" / "screenshots"

# name: (css width, css height, device pixel ratio)
DEVICES = {
    "ios-6.9": (440, 956, 3),
    "ipad-13": (1032, 1376, 2),
    "play-phone": (360, 640, 3),
    "play-7in": (600, 960, 2),
    "play-10in": (800, 1280, 2),
}

# Settings for the shots: every section unlocked (a lived-in map), age 6–8 (every game shows), voice off (headless browser), no age picker.
SEED = """
localStorage.setItem('tt-state-v1', JSON.stringify({unlocked: ["picture", "brain", "early"]}));
localStorage.setItem('tt-prefs-v1', JSON.stringify({voice:false, text:true, course:'picture', age:'6-8', grow:false}));
"""


def shoot(page, path: pathlib.Path) -> None:
    """Lets animations settle, then saves a screenshot of the viewport."""
    page.wait_for_timeout(500)
    page.screenshot(path=str(path))


def capture(browser, name: str, width: int, height: int, dpr: int) -> None:
    """Captures the six screens for one device size."""
    folder = OUT / name
    folder.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=dpr, has_touch=True)
    ctx.add_init_script(SEED)
    page = ctx.new_page()
    page.goto(PAGE.as_uri())
    page.wait_for_selector(".isle")
    shoot(page, folder / "01-map.png")

    # A Picture Logic puzzle.
    page.click(".isle:not(.locked)")
    page.wait_for_selector(".opt")
    shoot(page, folder / "02-puzzle.png")
    page.click("#backBtn")

    # Coloring book gallery, then a picture being coloured.
    page.click("#tabs [data-c=color]")
    page.wait_for_selector(".pg")
    shoot(page, folder / "03-coloring-book.png")
    page.locator(".pg").nth(6).click()  # a picture on the first (simplest) page
    page.wait_for_selector("#pic")
    parts = page.locator("#pic [data-k]")
    for i, color in enumerate(("#2f7de1", "#ffd60a", "#f38a24", "#3bb273")):
        if i < parts.count():
            page.click(f".sw[data-c='{color}']")
            parts.nth(i).click(force=True)
    shoot(page, folder / "04-coloring.png")
    page.click("#cClose")

    # Learn: a letter card.
    page.click("#tabs [data-c=learn]")
    page.click("[data-lt^=phonics]")  # phonics (4–5) or phonics68 (6–8)
    page.wait_for_selector("#lNext")
    shoot(page, folder / "05-learn-letters.png")
    page.click("#lClose")
    page.click("#tabs [data-c=games]")

    # Sudoku.
    page.click("[data-game=sudoku]")
    page.click("#sLevels [data-sl='easy']")
    page.wait_for_selector(".sc")
    shoot(page, folder / "06-sudoku.png")
    page.click("#sClose")

    # Math, worksheet style, with an answer being typed.
    page.click("[data-game=math]")
    page.click("[data-xl='hard']"); page.click("[data-xo='add']")
    page.wait_for_selector(".vcard")
    nums = [int(x.replace(",", "")) for x in page.evaluate("[...document.querySelectorAll('#xQ .vrow span:last-child')].map(s=>s.textContent)")]
    for d in str(sum(nums))[:-1]:
        page.click(f"#xPad [data-xk='{d}']")
    shoot(page, folder / "07-math.png")
    page.click("#xClose")

    # Words, with the meaning hint open and a couple of letters found.
    page.click("[data-game=words]")
    page.click("[data-wl='medium']")
    page.click("#wMean")
    for c in "ea":
        page.click(f"[data-wk='{c}']")
    shoot(page, folder / "08-words.png")
    ctx.close()


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, (w, h, dpr) in DEVICES.items():
            capture(browser, name, w, h, dpr)
            print(f"{name}: {w * dpr}×{h * dpr}")
        browser.close()


if __name__ == "__main__":
    main()
