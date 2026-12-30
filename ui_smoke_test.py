"""
End-to-end browser test for dist/index.html (headless Chromium via Playwright).

What it checks:
  0. First visit asks the child's age group (2–3, 4–5, 6–8).
  1. Dashboard: course tabs; only the first island of each course is open.
  2. Early skills: plays a full Colours lesson, checks stars, unlocking and the sticker shelf.
  3. Grown-ups corner opens (keyboard path) and shows the stats.
  4. With every island unlocked: plays Letters and Numbers, then full lessons of every
     Picture Logic topic (14 topics) on Easy, Medium and Hard, picked in the Grown-ups corner,
     checking the number of cards and the level badge each time.
  5. Automatic levels: an island moves up to Medium after 3 lessons and says so.
  6. Early skills: all 10 games on Easy, Medium and Hard (cards per level, level badge).
  7. Coloring book: gallery pages, fill, undo, crayon drawing, start-again, finish (star), saving.
  8. Brain teasers: all 10 games for every age group (cards per level, level badge).
  9. Games: a full Memory game and a full 9×9 Sudoku (hints, Check, Solution, Reveal); Early skills hidden for 6–8.
 10. Learn: topics per age group; flashcards, a finished topic earns a star; nursery rhymes for 2–3.
 11. The show/hide words button, and no sideways scrolling on a 360px phone.

Run:  node build.js && python3 ui_smoke_test.py
"""
import pathlib
import sys

try:
    from playwright.sync_api import sync_playwright
except ModuleNotFoundError:
    sys.exit("Playwright is not installed. Run:\n  pip install playwright\n  python3 -m playwright install chromium")

PAGE = pathlib.Path(__file__).parent / "dist" / "index.html"
SHOTS = pathlib.Path(__file__).parent / "screenshots"
PICTURE_TOPICS = ["mama", "food", "outline", "bigsmall", "sameshape", "feelings", "where", "hiding", "same", "more", "howmany",
                  "shadow", "oddone", "next"]
LEVEL_NAMES = {1: "Easy", 2: "Medium", 3: "Hard"}


def expected_cards(topic: str, level: int) -> int:
    """Same rule as bank.test.js: 2/3/4 cards, except Odd one out (3/4/4) and More or fewer (2/2/3)."""
    if topic == "oddone":
        return 3 if level == 1 else 4
    if topic == "more":
        return 3 if level == 3 else 2
    return level + 1


AGE_FOR_LEVEL = {1: "2-3", 2: "4-5", 3: "6-8"}


def set_level(page, value: str, grow: bool = False) -> None:
    """Picks the age group for a level (1/2/3) in the Grown-ups corner and returns to the map."""
    page.focus("#parentBtn")
    page.keyboard.press("Enter")
    page.select_option("#ageSel", AGE_FOR_LEVEL[int(value)])
    if page.is_checked("#growTog") != grow:
        page.click("#growTog")
    page.click("#parBack")


def tap_right_card(page) -> None:
    """Taps the correct card of the current round (found through the page's read-only test hook)."""
    page.wait_for_selector(".opt")
    answer = page.evaluate("window.__ttRound().answer")
    page.click(f".opt[data-o='{answer}']")
    page.wait_for_timeout(1100)  # the app waits 1s before the next question


def play_lesson(page, game_id: str, shot: str = "", level: int = 0) -> None:
    """Opens an island, answers all five questions correctly, checks the cheer screen, returns to the map.
    With `level`, also checks the level badge and the number of cards in every round."""
    page.click(f".isle[data-g={game_id}]")
    page.wait_for_selector(".opt")
    if level:
        assert LEVEL_NAMES[level] in page.inner_text("#lvl"), page.inner_text("#lvl")
    if shot:
        page.screenshot(path=str(SHOTS / f"{shot}.png"))
    for _ in range(5):
        if level:
            page.wait_for_selector(".opt")
            n = page.locator(".opt").count()
            assert n == expected_cards(game_id, level), f"{game_id} L{level}: {n} cards"
        tap_right_card(page)
    page.wait_for_selector(".cheer")
    page.click("[data-act=home]")


def open_book_page_with(page, pid: str) -> None:
    """Goes to the coloring-book page that holds picture `pid` (pages are ordered simple → detailed)."""
    n = page.evaluate(f"Math.floor(TTColor.PAGES.findIndex(p => p.id === '{pid}') / 20)")
    page.click(f".pdot[data-goto='{n}']")
    page.wait_for_selector(f".pg[data-p='{pid}']")


def switch_course(page, course: str) -> None:
    page.click(f"#tabs [data-c={course}]")
    page.wait_for_selector(f"#tabs [data-c={course}][aria-selected=true]")


def check_new_games(p, errors: list) -> None:
    """Plays a full Math round, a word game and a Spelling bee game, unlocks a section and opens About & contact."""
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    ctx.add_init_script("localStorage.setItem('tt-prefs-v1', JSON.stringify({voice:false,text:true,course:'learn',age:'6-8',grow:false}))")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(PAGE.as_uri())
    # Learn (6-8) has the Math tile instead of Numbers 1-20.
    page.wait_for_selector("#learnHub [data-open-game=math]")
    assert "Numbers 1" not in page.inner_text("#learnHub")
    page.click("#learnHub [data-open-game=math]")
    page.click("[data-xl='easy']"); page.click("[data-xo='mix']")
    for _ in range(10):
        # Read the worksheet column: numbers top to bottom, sign beside the last one.
        nums = [int(x.replace(",", "")) for x in page.evaluate("[...document.querySelectorAll('#xQ .vrow span:last-child')].map(s=>s.textContent)")]
        sign = page.evaluate("[...document.querySelectorAll('#xQ .vsign')].pop().textContent")
        # Lambdas, so only the right operation is worked out (5 − 0 must not try 5 ÷ 0).
        ans = {"+": lambda: sum(nums), "−": lambda: nums[0] - sum(nums[1:]), "×": lambda: nums[0] * nums[1], "÷": lambda: nums[0] // nums[1]}[sign]()
        for d in str(ans):
            page.click(f"#xPad [data-xk='{d}']")
        page.click("#xPad [data-xk='ok']"); page.wait_for_timeout(950)
    assert not page.locator("#xEnd").is_hidden() and page.locator("#xPad").is_hidden(), "math round ends with a summary"
    assert "10 of 10" in page.inner_text("#xEnd")
    page.click("#xClose")
    # Words: a meaning hint, then guess the whole alphabet; the game must end either way.
    page.click("#tabs [data-c=games]"); page.click("[data-game=words]")
    page.click("#wMean")
    assert not page.locator("#wMeanTxt").is_hidden() and len(page.inner_text("#wMeanTxt")) > 10
    for c in "etaoinshrdlucmfwypvbgkjqxz":
        if not page.locator("#wEnd").is_hidden():
            break
        k = page.locator(f"[data-wk='{c}']")
        if k.is_enabled():
            k.click()
    assert not page.locator("#wEnd").is_hidden(), "word game ends"
    page.click("#wClose")
    # Spelling bee (v1.2): spell five words from their mixed-up letters on Easy; the game ends with stars.
    page.click("#tabs [data-c=games]"); page.click("[data-game=spell]")
    page.click("[data-sbl='easy']")
    for _ in range(5):
        st = page.evaluate("window.__ttSpell()")
        assert st["status"] == "playing" and sorted(st["tray"]) == sorted(st["word"]), st
        used = set()
        for ch in st["word"]:
            k = next(i for i, t in enumerate(st["tray"]) if t == ch and i not in used)
            used.add(k)
            page.click(f"#sbTray [data-sbt='{k}']")
        page.wait_for_timeout(2700)
    assert not page.locator("#sbEnd").is_hidden() and "Hooray" in page.inner_text("#sbEnd"), "spelling game ends"
    page.click("#sbClose")
    # Word search: tap the first and last letter of every word on Medium; the game ends with stars.
    page.click("#tabs [data-c=games]"); page.click("[data-game=wsearch]")
    page.click("[data-wsl='medium']")
    g = page.evaluate("window.__ttWS()")
    assert len(g["grid"]) == 8 and len(g["words"]) == 6, "medium is 8 x 8 with 6 words"
    page.screenshot(path=str(SHOTS / "word_search.png"))
    for w in g["words"]:
        (r0, c0), (r1, c1) = w["cells"][0], w["cells"][-1]
        page.click(f"#wsGrid [data-wr='{r0}'][data-wc='{c0}']")
        page.click(f"#wsGrid [data-wr='{r1}'][data-wc='{c1}']")
    page.wait_for_timeout(1500)
    assert "found them all" in page.inner_text("#wsEnd"), "word search ends"
    page.click("#wsClose")
    # Grown-ups: unlock a section; About shows the privacy note.
    page.focus("#parentBtn"); page.keyboard.press("Enter")
    page.click("[data-unlock=brain]")
    brain = page.locator("#unlocks .unl").nth(1).inner_text()
    assert "10 of 10 islands open" in brain and "unlocked by a grown-up" in brain, brain
    assert "does not collect" in page.inner_text(".about")
    browser.close()


def check_reading(p, errors: list) -> None:
    """Reading path (v1.3): globe, level scene, GREEN → BLUE → YELLOW → BLUE → GREEN, and a finished unit."""
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    ctx.add_init_script("localStorage.setItem('tt-prefs-v1', JSON.stringify({voice:false,text:true,course:'read',age:'2-3',grow:false}))")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(PAGE.as_uri())
    page.wait_for_selector("#readHub .pin")
    assert page.locator("#readHub .pin").count() == 21
    page.screenshot(path=str(SHOTS / "reading_globe.png"))
    page.click("#readHub [data-rl='1']")
    assert page.locator("#rlScene .medal").count() == 5
    page.screenshot(path=str(SHOTS / "reading_level1.png"))
    page.click("#rlScene [data-ra='0']")

    def tap(right: bool) -> None:
        """Taps the right or a wrong choice for the question on screen."""
        rid = page.evaluate("window.__ttRead.RG.unit.items[window.__ttRead.RG.s.index].correctOptionId")
        sel = f"#rgStage [data-ro='{rid}']" if right else f"#rgStage .ropt:not([data-ro='{rid}'])"
        page.locator(sel).first.click()
        page.wait_for_timeout(2100)

    tap(False); tap(False)
    assert page.locator("#rgStage .ropt").count() == 2, "BLUE shows 2 choices"
    page.screenshot(path=str(SHOTS / "reading_blue.png"))
    tap(False); tap(False)
    assert page.locator("#rgStage .chalk").count() == 1, "YELLOW lesson"
    page.screenshot(path=str(SHOTS / "reading_yellow.png"))
    for _ in range(3):
        page.click("#rgNext")
    tap(True); tap(True); tap(True)
    assert page.locator("#rgStage .ropt").count() == 4, "back to GREEN"
    page.click("#rgClose")
    page.evaluate("window.__ttRead.startReadUnit('L01_A02_U01', true)")
    for _ in range(10):
        tap(True)
    assert "Unit done" in page.inner_text("#rgEnd")
    page.screenshot(path=str(SHOTS / "reading_done.png"))
    browser.close()


def check_narrator(p, errors: list) -> None:
    """Serves dist/ on a local port: the voice pack loads, lines are found, and speaking plays recordings."""
    import functools
    import http.server
    import threading
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):  # keep the test output clean
            pass
    handler = functools.partial(Quiet, directory=str(PAGE.parent))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = browser.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{httpd.server_address[1]}/index.html")
        page.click(".age[data-age='2-3']")
        page.wait_for_function("window.__ttNarr.ready", timeout=30000)
        assert page.evaluate("__ttNarr.canSay('Hooray! You got 3 stars!')"), "recorded praise"
        assert page.evaluate("__ttNarr.canSay(TT.makeLesson('colors', TT.makeRng(7), [], 1)[0].prompt)"), "recorded prompt"
        assert not page.evaluate("__ttNarr.canSay('Something the narrator never recorded.')"), "unknown lines fall back"
        # Playing a line decodes its clips and calls back when done.
        done = page.evaluate("""() => new Promise((ok) => {
            const t = setTimeout(() => ok('timeout'), 8000);
            __ttNarr.say('Yes! Great job!', () => { clearTimeout(t); ok('done'); });
        })""")
        assert done == "done", done
        browser.close()
    finally:
        httpd.shutdown()


def main() -> int:
    SHOTS.mkdir(exist_ok=True)
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1100, "height": 860})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(PAGE.as_uri())

        # 0. First visit: the age picker; choose 2–3.
        page.wait_for_selector("#ageModal:not([hidden])")
        assert page.locator(".age").count() == 3
        page.screenshot(path=str(SHOTS / "age_picker.png"))
        page.click(".age[data-age='2-3']")
        assert page.is_hidden("#ageModal")
        assert "Age 2–3" in page.inner_text("#ageBtn")

        # 1. Picture Logic is the default course: 11 islands, only the first open.
        assert page.locator(".isle").count() == 14
        assert page.locator(".isle.locked").count() == 13
        page.screenshot(path=str(SHOTS / "home_picture.png"))

        # 2. Early skills: 10 islands; play Colours by reading the colour from the prompt.
        switch_course(page, "early")
        assert page.locator(".isle").count() == 10
        assert page.locator(".isle.locked").count() == 9
        page.click(".isle[data-g=colors]")
        for _ in range(5):
            page.wait_for_selector(".opt")
            name = page.inner_text(".prompt h2").split("the ")[1].split(" one")[0]
            hexv = page.evaluate(f"TT.COLORS.find(c => c.name === '{name}').hex")
            page.locator(f".opt:has(g[fill='{hexv}'])").first.click()
            page.wait_for_timeout(1100)
        page.wait_for_selector(".cheer")
        assert page.inner_text("#starCount") == "5", page.inner_text("#starCount")
        page.click("[data-act=home]")
        assert page.locator(".isle.locked").count() == 8, "Shapes should now be open"
        assert page.locator(".stk:not(.off)").count() == 1, "5 stars = first sticker"

        # 3. Grown-ups corner via keyboard (pointer path is press-and-hold).
        page.focus("#parentBtn")
        page.keyboard.press("Enter")
        assert page.is_visible("#parents")
        assert "100%" in page.inner_text("#kpis")
        assert "Picture logic" in page.inner_text("#bars")
        page.click("#parBack")

        # 4. Unlock everything through a saved game, then play every world type.
        page.evaluate("""localStorage.setItem('tt-state-v1', JSON.stringify(
            Object.assign(TT.initialState(), {lessons: Object.fromEntries(TT.GAMES.map(g => [g.id, 1]))})))""")
        page.reload()
        assert page.locator(".isle.locked").count() == 0  # early tab is remembered
        play_lesson(page, "letters", shot="letters")
        play_lesson(page, "numbers")
        switch_course(page, "picture")
        assert page.locator(".isle.locked").count() == 0
        # Each island has had 1 lesson, so "auto" still means Easy. Play the three new topics on Easy…
        for topic in ["shadow", "oddone", "next"]:
            play_lesson(page, topic, shot=f"{topic}_L1", level=1)
        # …then every topic on Medium and on Hard, chosen in the Grown-ups corner.
        for level in (2, 3):
            set_level(page, str(level))
            for topic in PICTURE_TOPICS:
                play_lesson(page, topic, shot=f"{topic}_L{level}", level=level)
        assert page.locator(".isle[data-g=mama] .lv3 svg:not(.off)").count() == 3, "map shows 3 stars on Hard"

        # Played questions are remembered, so the next lesson starts with new ones.
        seen = page.evaluate("JSON.parse(localStorage.getItem('tt-state-v1')).seen.mama.length")
        assert seen == 10, seen

        # 6. Early skills (ages 2–3 and 4–5 only): every game shows the right cards and level badge.
        set_level(page, "3")
        assert page.locator("#tabs [data-c=early]").count() == 0, "Early skills is hidden for 6–8"
        set_level(page, "1")
        switch_course(page, "early")
        early = page.evaluate("TT.courseGames('early').map(g => g.id)")
        assert len(early) >= 10, early
        for level in (1, 2):
            set_level(page, str(level))
            for gid in early:
                page.click(f".isle[data-g={gid}]")
                page.wait_for_selector(".opt")
                assert LEVEL_NAMES[level] in page.inner_text("#lvl"), (gid, level)
                want = page.evaluate(f"TT.CARDS['{gid}'][{level}]")
                assert page.locator(".opt").count() == want, (gid, level, page.locator(".opt").count())
                if level == 3 and gid in ("letters", "colormatch", "sounds"):
                    page.screenshot(path=str(SHOTS / f"early_{gid}_L3.png"))
                tap_right_card(page)
                page.click("#backBtn")
        switch_course(page, "picture")

        # 5. Automatic levels: with 2 lessons done, the 3rd Easy lesson promotes the island to Medium.
        set_level(page, "1", grow=True)
        page.evaluate("""(() => { const s = JSON.parse(localStorage.getItem('tt-state-v1')); s.lessons.feelings = 2;
            localStorage.setItem('tt-state-v1', JSON.stringify(s)); })()""")
        page.reload()
        page.click(".isle[data-g=feelings]")
        page.wait_for_selector(".opt")
        assert "Easy" in page.inner_text("#lvl")
        for _ in range(5):
            tap_right_card(page)
        page.wait_for_selector(".cheer")
        assert "Level up" in page.inner_text(".cheer"), page.inner_text(".cheer")
        page.click("[data-act=home]")
        assert page.locator(".isle[data-g=feelings] .lv3 svg:not(.off)").count() == 2

        # 8. Brain teasers: every game for every age group.
        switch_course(page, "brain")
        brain = page.evaluate("TT.courseGames('brain').map(g => g.id)")
        assert len(brain) == 10, brain
        for level in (1, 2, 3):
            set_level(page, str(level))
            for gid in brain:
                page.click(f".isle[data-g={gid}]")
                page.wait_for_selector(".opt")
                assert LEVEL_NAMES[level] in page.inner_text("#lvl"), (gid, level)
                qid = page.evaluate("window.__ttRound().qid")
                want = page.evaluate(f"TTBank.QUESTIONS.find(q => q.id === '{qid}').options.length")
                assert page.locator(".opt").count() == want, (gid, level)
                assert page.evaluate(f"TTBank.QUESTIONS.find(q => q.id === '{qid}').level") == level
                if level in (1, 3):
                    page.screenshot(path=str(SHOTS / f"brain_{gid}_L{level}.png"))
                tap_right_card(page)
                page.click("#backBtn")
        # The age button reopens the picker; choosing 6–8 updates the map.
        page.click("#ageBtn")
        page.click(".age[data-age='6-8']")
        assert "Age 6–8" in page.inner_text("#mapAge")
        assert page.locator(".isle[data-g=piece] .lv3 svg:not(.off)").count() == 3
        switch_course(page, "picture")

        # 7. Coloring book.
        stars_before = int(page.inner_text("#starCount"))
        switch_course(page, "color")
        assert page.is_visible("#book") and page.is_hidden("#isles")
        assert page.locator(".pg").count() == 20
        total_pages = page.evaluate("Math.ceil(TTColor.PAGES.length / 20)")
        assert f"Page 1 of {total_pages}" in page.inner_text(".bhead") and "Very easy" in page.inner_text(".bhead")
        assert page.locator(".pg.st-new").count() == 20, "nothing coloured yet: all blue"
        page.screenshot(path=str(SHOTS / "book.png"))
        page.click("[data-nav='1']")
        assert f"Page 2 of {total_pages}" in page.inner_text(".bhead")
        page.click(f".pdot[data-goto='{total_pages - 1}']")
        assert "Very detailed" in page.inner_text(".bhead")
        page.click("[data-nav='-1']")
        open_book_page_with(page, "a-penguin")
        page.click(".pg[data-p='a-penguin']")
        page.wait_for_selector("#pic")
        assert page.inner_text("#cTitle") == "Penguin"
        assert page.locator(".sw").count() == 56

        def filled(color: str) -> int:
            return page.locator(f"#pic [fill='{color}'], #pic [data-m='s'][stroke='{color}']").count()

        # Fill two parts in two colours, then undo the second.
        page.click(".sw[data-c='#2f7de1']")
        page.locator("#pic [data-k]").nth(0).click(force=True)
        assert filled("#2f7de1") >= 1
        page.click(".sw[data-c='#ffd60a']")
        page.locator("#pic [data-k]").last.click(force=True)
        assert filled("#ffd60a") >= 1
        page.click("#cUndo")
        assert filled("#ffd60a") == 0 and filled("#2f7de1") >= 1
        # Crayon: drag across the paper.
        page.click(".tool[data-tool='thick']")
        box = page.locator("#pic").bounding_box()
        page.mouse.move(box["x"] + box["width"] * 0.2, box["y"] + box["height"] * 0.2)
        page.mouse.down()
        for i in range(10):
            page.mouse.move(box["x"] + box["width"] * (0.2 + i * 0.05), box["y"] + box["height"] * 0.3)
        page.mouse.up()
        assert page.locator("#pic .ink path").count() == 1
        page.click(".tool[data-tool='fill']")
        page.screenshot(path=str(SHOTS / "coloring.png"))
        # Finish: one star, back to the book, thumbnail shows the colour and a tick.
        page.click("#cDone")
        page.wait_for_selector("#book:not([hidden])")
        assert int(page.inner_text("#starCount")) == stars_before + 1
        thumb = page.locator(".pg[data-p='a-penguin']")
        assert "st-done" in thumb.get_attribute("class"), "finished pictures turn soft green"
        assert thumb.locator("[fill='#2f7de1']").count() >= 1 and thumb.locator(".ink path").count() == 1
        # A picture with colour but not finished shows blue.
        open_book_page_with(page, "o-ball")
        page.click(".pg[data-p='o-ball']")
        page.wait_for_selector("#pic")
        # Tap right on the ball's stripe (a line, not a part): the ball underneath must still fill.
        box = page.locator("#pic").bounding_box()
        page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.56)
        assert page.locator("#pic [data-k][fill]:not([fill='#fff'])").count() >= 1, "tap on a line fills the part below"
        page.click("#cClose")
        assert "st-progress" in page.locator(".pg[data-p='o-ball']").get_attribute("class"), "in progress shows yellow"
        # Saved across a reload; finishing again earns no extra star; start-again needs two taps.
        page.reload()
        open_book_page_with(page, "a-penguin")
        page.click(".pg[data-p='a-penguin']")
        page.wait_for_selector("#pic")
        assert filled("#2f7de1") >= 1
        page.click("#cClear")
        assert filled("#2f7de1") >= 1, "one tap must not clear"
        page.click("#cClear")
        assert filled("#2f7de1") == 0 and page.locator("#pic .ink path").count() == 0
        page.click("#cUndo")
        assert filled("#2f7de1") >= 1, "start-again can be undone"
        page.click("#cDone")
        page.wait_for_selector("#book:not([hidden])")
        assert int(page.inner_text("#starCount")) == stars_before + 1
        page.set_viewport_size({"width": 360, "height": 780})
        open_book_page_with(page, "b-dog")
        page.click(".pg[data-p='b-dog']")
        page.wait_for_selector("#pic")
        page.screenshot(path=str(SHOTS / "coloring_mobile.png"), full_page=True)
        assert not page.evaluate("document.documentElement.scrollWidth > innerWidth"), "sideways scroll in coloring"
        page.click("#cClose")
        page.screenshot(path=str(SHOTS / "book_mobile.png"), full_page=True)
        assert not page.evaluate("document.documentElement.scrollWidth > innerWidth"), "sideways scroll in book"
        page.set_viewport_size({"width": 1100, "height": 860})
        switch_course(page, "picture")

        # 9. Games: Memory (perfect game via the page's read-only hook) and Sudoku.
        set_level(page, "2")
        switch_course(page, "games")
        page.click("[data-game=memory]")
        page.click("#mLevels [data-ml='p3']")
        # Preview first (like Mahjong): every card face up, flips are ignored, then "I'm ready!" turns them over.
        assert page.locator(".mc.up").count() == 6 and page.is_visible("#mReady")
        page.screenshot(path=str(SHOTS / "memory_preview.png"))
        page.click(".mc[data-i='0']")
        assert page.evaluate("window.__ttMemory().peeking")
        page.click("#mReady")
        assert page.locator(".mc.up").count() == 0 and page.is_hidden("#mReady")
        # One extra peek: all up again, +2 moves, then gone.
        page.click("#mPeek")
        assert page.locator(".mc.up").count() == 6 and page.evaluate("window.__ttMemory().moves") == 2
        page.click("#mReady")
        assert page.is_disabled("#mPeek")
        cards = page.evaluate("window.__ttMemory().cards")
        stars0 = int(page.inner_text("#starCount"))
        # A wrong pair turns back down.
        other = next(k for k, c in enumerate(cards) if c["face"] != cards[0]["face"])
        page.click(".mc[data-i='0']"); page.click(f".mc[data-i='{other}']")
        page.wait_for_timeout(1100)
        assert page.locator(".mc.up").count() == 0, "non-matching cards turn back"
        done = set()
        for i, c in enumerate(cards):
            if i in done:
                continue
            j = next(k for k, d in enumerate(cards) if k != i and d["face"] == c["face"])
            page.click(f".mc[data-i='{i}']"); page.click(f".mc[data-i='{j}']")
            done |= {i, j}
        assert page.evaluate("window.__ttMemory().done")
        assert page.locator(".mc.matched").count() == 6
        assert int(page.inner_text("#starCount")) > stars0
        page.screenshot(path=str(SHOTS / "memory.png"))
        page.click("#mNew")
        page.wait_for_timeout(int(page.evaluate("TTMemory.peekMs(3)")) + 400)
        assert page.locator(".mc.up").count() == 0, "the preview ends by itself"
        page.click("#mClose")
        page.click("[data-game=sudoku]")
        page.click("#sLevels [data-sl='beginner']")
        sol = page.evaluate("window.__ttSudoku()")
        blanks = [i for i, d in enumerate(sol["puzzle"]) if not d]
        assert len(blanks) == 81 - 50
        # Hints: one, two, all.
        page.click(f".sc[data-c='{blanks[0]}']")
        page.click("#sHints [data-h=row]")
        assert page.locator(".sc.hl").count() == 9
        page.click("#sHints [data-h=col]")
        assert page.locator(".sc.hl").count() == 17
        page.click("#sHints [data-h=all]")
        assert page.locator(".sc.hl").count() == 21
        page.click("#sHints [data-h=all]")
        assert page.locator(".sc.hl").count() == 0
        # A wrong number is flagged by Check; the solution can be shown and hidden.
        page.keyboard.press(str(sol["solution"][blanks[0]] % 9 + 1))
        page.click("#sCheck")
        assert page.locator(".sc.bad").count() == 1 and "not right" in page.inner_text("#sMsg")
        # A right answer turns green; checked numbers are black.
        page.click(f".sc[data-c='{blanks[1]}']"); page.keyboard.press(str(sol["solution"][blanks[1]]))
        page.click("#sCheck")
        assert page.locator(".sc.ok").count() == 1 and page.locator(".sc.bad").count() == 1
        colors = page.evaluate("[...document.querySelectorAll('.sc.ok,.sc.bad')].map(e => getComputedStyle(e).color)")
        assert all(c == "rgb(17, 17, 17)" for c in colors), colors
        bgs = page.evaluate("[getComputedStyle(document.querySelector('.sc.ok')).backgroundColor, getComputedStyle(document.querySelector('.sc.bad')).backgroundColor]")
        assert bgs == ["rgb(201, 242, 214)", "rgb(255, 201, 201)"], bgs
        page.click(f".sc[data-c='{blanks[0]}']")
        page.click("#sSolution")
        assert page.locator(".sc .sol").count() == len(blanks) - 2
        page.click("#sSolution")
        page.click("#sReveal")
        assert page.evaluate(f"document.querySelector(\".sc[data-c='{blanks[0]}']\").textContent") == str(sol["solution"][blanks[0]])
        page.screenshot(path=str(SHOTS / "sudoku.png"))
        for i in blanks[1:]:
            page.click(f".sc[data-c='{i}']"); page.keyboard.press(str(sol["solution"][i]))
        assert page.inner_text("#sInfo") == "Solved!"
        page.click("#sClose")
        # Every level generates a puzzle with the right number of givens.
        page.click("[data-game=sudoku]")
        for lv, givens in (("easy", 40), ("medium", 33), ("hard", 28), ("expert", 25)):
            page.click(f"#sLevels [data-sl='{lv}']")
            g = page.evaluate("window.__ttSudoku().puzzle.filter(Boolean).length")
            assert givens <= g <= givens + 4, (lv, g)
        page.click("#sClose")

        # 10. Learn: topics for 4–5; finish a short topic for a star.
        switch_course(page, "learn")
        assert page.locator("#learnHub .hcard").count() == 5
        page.click("[data-lt=phonics]")
        assert "Aa" in page.inner_text("#lCard") and "Move:" in page.inner_text("#lCard")
        assert page.locator("#lCard a").count() == 0, "no outside links on Learn cards"
        # Letter cards play the recorded voice clip (A, then B after "next").
        page.wait_for_timeout(600)
        c = page.evaluate("window.__ttClip()")
        assert c and c["src"].startswith("data:audio/mpeg") and not c["paused"] and c["time"] > 0, c
        page.click("#lNext"); page.wait_for_timeout(400)
        assert page.evaluate("window.__ttClip()")["time"] < 1.5, "a new clip starts for the next letter"
        page.click("#lPrev")
        page.screenshot(path=str(SHOTS / "learn_phonics.png"))
        page.click("#lClose")
        stars0 = int(page.inner_text("#starCount"))
        page.click("[data-lt=opposites]")
        for _ in range(5):
            page.click("#lNext")
        assert "6 / 6" in page.inner_text("#lCount")
        assert int(page.inner_text("#starCount")) == stars0 + 1, "finishing a topic earns a star"
        page.click("#lClose")
        # Nursery rhymes (v1.2) are a Learn topic for 2–3: each card shows the verse line by line.
        set_level(page, "1")
        switch_course(page, "learn")
        page.click("[data-lt=rhymes]")
        verse = page.locator("#lCard .lrhyme p")
        assert verse.count() >= 4 and verse.first.inner_text().startswith("Twinkle"), "rhyme verse shows"
        assert "1 / 16" in page.inner_text("#lCount")
        page.screenshot(path=str(SHOTS / "learn_rhymes.png"))
        page.click("#lClose")
        set_level(page, "3")
        switch_course(page, "learn")
        assert page.locator("[data-lt=teams]").count() == 1 and page.locator("[data-lt=abc]").count() == 0
        switch_course(page, "picture")

        # 11. Words can be hidden (speech still reads them) and shown again.
        page.click(".isle[data-g=where]")
        page.wait_for_selector(".opt")
        page.click("#textBtn")
        assert page.locator("#stage .prompt").is_hidden()
        page.click("#textBtn")
        assert page.locator("#stage .prompt").is_visible()
        page.set_viewport_size({"width": 360, "height": 780})
        page.screenshot(path=str(SHOTS / "where_mobile.png"))
        assert not page.evaluate("document.documentElement.scrollWidth > innerWidth"), "sideways scroll in play"
        page.click("#backBtn")
        page.screenshot(path=str(SHOTS / "home_mobile.png"), full_page=True)
        assert not page.evaluate("document.documentElement.scrollWidth > innerWidth"), "sideways scroll on map"
        browser.close()

        # 12. The recorded narrator, served over HTTP like the published page and the apps.
        if (PAGE.parent / "voice" / "index.json").exists():
            check_narrator(p, errors)

        # 13. Math, Words, section unlocks and About (ages 6-8, phone size).
        check_new_games(p, errors)
        check_reading(p, errors)

    assert not errors, errors
    print("UI smoke test passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
