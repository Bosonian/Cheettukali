"""Run against local Wrangler on port 3000 with Playwright for Python."""
import os
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3000/"
SIZES = [(320,640),(360,740),(390,844),(412,890),(430,932),(844,390),(768,1024),(1280,800)]


def check_widths(page):
    for w, h in SIZES:
        page.set_viewport_size(dict(width=w, height=h))
        assert page.locator('.family-table').evaluate('el => el.scrollWidth <= el.clientWidth'), w
    page.set_viewport_size(dict(width=390, height=844))


def run(browser):
    errors = []
    host, guest = [browser.new_context(viewport=dict(width=390,height=844), has_touch=True).new_page()
                   for _ in range(2)]
    for page in [host, guest]:
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: errors.append(str(e)))
    host.goto(BASE+'?game=four-in-a-row')
    host.locator('#player-name-input').fill('Nila')
    host.locator('.clean-cta-host').click()
    code = host.locator('.room-code-badge').first.inner_text()
    guest.goto(BASE+'?room='+code)
    guest.get_by_text('Join Now').click()
    guest.locator('.seat-card').first.wait_for()
    host.get_by_text('Start Four in a Row', exact=True).click()
    host.locator('.four-grid').wait_for()
    check_widths(host)
    for i, col in enumerate([0,1,0,1,0,1,0]):
        page = [host,guest][i%2]
        if i == 3:
            page.reload()
            expect(page.locator('.four-hole b')).to_have_count(3)
        page.locator('.four-grid button').nth(col).click()
        for other in (host,guest):
            expect(other.locator('.four-hole b')).to_have_count(i+1)
    for page in [host, guest]:
        expect(page.locator('.four-hole.line')).to_have_count(4)
        expect(page.locator('.family-finish')).to_contain_text('Nila wins')
    check_widths(host)
    guest.get_by_text('Share result',exact=True).click()
    canvas = guest.locator('.result-dialog canvas')
    expect(canvas).to_be_visible(timeout=9000)
    assert 'Nila' not in canvas.get_attribute('aria-label')
    guest.locator('.result-dialog').get_by_text('Close').click()
    host.get_by_text('Rematch',exact=True).click()
    guest.locator('.four-grid button').nth(3).click()
    expect(host.locator('.four-hole b')).to_have_count(1)
    print('Four in a Row, refresh, result preview and rematch passed')
    host.get_by_text('Lobby',exact=True).click()
    host.get_by_label('Switch game').select_option('snakes')
    host.get_by_text('Start Snakes & Ladders',exact=True).click()
    for page in [host, guest]:
        page.locator('.snake-map').wait_for()
        expect(page.locator('.social-seats > span')).to_have_count(2)
    check_widths(host)
    host.get_by_text('Roll dice').click()
    for page in [host, guest]:
        expect(page.locator('.race-token')).to_have_count(1)
    report = host.locator('.dice-panel p').inner_text()
    guest.reload()
    expect(guest.locator('.dice-panel p')).to_have_text(report)
    mover = host if host.get_by_text('Roll dice').is_enabled() else guest
    mover.get_by_text('Roll dice').click()
    for page in [host,guest]:
        expect(page.locator('.dice-panel p')).not_to_have_text(report)
    assert guest.locator('.dice-panel p').inner_text() == host.locator('.dice-panel p').inner_text()
    print('Switching games, shared rolls and board recovery passed')
    for game in ['snakes', 'four-in-a-row']:
        page=browser.new_page(viewport=dict(width=320,height=640))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE+'?game='+game)
        page.locator('.clean-pass-toggle').click()
        page.locator('.clean-pass-drawer button').click()
        page.locator('.family-table').wait_for()
        if game == 'snakes':
            for _ in range(3):
                page.get_by_text('Roll dice').click()
        else:
            for column in [3,3,4]:
                page.locator('.four-grid button').nth(column).click()
            expect(page.locator('.four-hole b')).to_have_count(3)
        expect(page.locator('.privacy-curtain')).to_have_count(0)
        page.close()
    assert not errors, errors
    print('Pass-and-play and widths passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        for name in os.getenv('BROWSERS','chromium firefox webkit').split():
            print(name)
            options = dict(executable_path='/usr/bin/chromium', args=['--no-sandbox']) if name=='chromium' else {}
            browser = getattr(pw,name).launch(**options)
            run(browser)
            browser.close()
