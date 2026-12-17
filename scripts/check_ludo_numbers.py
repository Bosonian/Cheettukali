"""Check both boards on the local Worker. Only the local pass-and-play die is scripted."""
import os

from playwright.sync_api import expect, sync_playwright


def roll(page, die):
    # The offline engine samples a byte. Restore Web Crypto after this single test roll.
    page.evaluate("""die => {
        const original = crypto.getRandomValues;
        crypto.getRandomValues = function(array) {
            if (array instanceof Uint8Array && array.length === 1) {
                this.getRandomValues = original;
                return array.fill(die - 1);
            }
            return original.call(this, array);
        };
    }""", die)
    page.get_by_text("Roll dice", exact=True).click()
    page.locator(".piece.movable").first.wait_for()


def check(browser, game, pieces):
    page = browser.new_page(viewport={"width": 320, "height": 640}, reduced_motion="reduce")
    page.set_default_timeout(10000)
    page.goto("http://127.0.0.1:3000/?game=" + game)
    page.locator(".clean-pass-toggle").click()
    page.locator(".clean-pass-drawer button").click()
    reveal = page.locator(".privacy-curtain button")
    reveal.click()
    board = page.locator(".board")
    expect(board.locator(".piece")).to_have_count(4 * pieces)
    assert board.locator(".piece").all_text_contents() == [str(i + 1) for i in range(pieces)] * 4
    assert sorted(map(int, board.locator(".ludo-step").all_text_contents())) == list(range(5, 56, 5))
    expect(board.locator(".milestone span")).to_have_count(2)
    for step in range(5, 56, 5):
        for seat in range(4):
            if seat or step > 5:
                reveal.click()
            if step == 5:
                roll(page, 6)
                buttons = page.locator(".dice-panel button")
                assert len(set(buttons.evaluate_all("els => els.map(el => el.offsetTop)"))) == 1
                board.get_by_role("button", name=f"Player {seat + 1} piece 2", exact=True).click()
            roll(page, 4 if step == 5 else 5)
            move = page.get_by_role("button", name=f"#2 → {step}", exact=True)
            move.focus()
            # Compare the engine's preview against the printed marker after every rotation.
            page.wait_for_function("""step => {
                const printed = [...document.querySelectorAll('.ludo-step')]
                    .find(el => Number(el.textContent) === step).parentElement;
                const target = document.querySelector('.destination');
                return target && printed.style.left === target.style.left &&
                       printed.style.top === target.style.top;
            }""", arg=step)
            move.click()
    page.close()
    print(game, "all 11 markers matched for all four seats")


if __name__ == "__main__":
    with sync_playwright() as pw:
        for name in os.getenv("BROWSERS", "chromium firefox webkit").split():
            print(name)
            options = dict(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) if name == "chromium" else {}
            browser = getattr(pw, name).launch(**options)
            check(browser, "quick-ludo", 2)
            check(browser, "ludo", 4)
            browser.close()
