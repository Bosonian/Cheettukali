"""Playwright on local Wrangler. Host, guest and both displays have independent storage."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('TURUP_LOCAL_URL','http://127.0.0.1:3000')
def run(browser, name):
    failures=[]
    out=Path(os.getenv('TURUP_SHOTS','/workspace/shared/turup/tv'))
    out.mkdir(exist_ok=True,parents=True)
    def page(w=390,h=844):
        p=browser.new_page(viewport=dict(width=w,height=h),reduced_motion="reduce")
        p.set_default_timeout(12000)
        p.on("pageerror",lambda e: failures.append(str(e)))
        return p
    def shot(p,file):
        if name=='chromium':
            p.wait_for_timeout(200)
            p.screenshot(path=str(out/(file+'.png')))
    tv=page(1280,720)
    tv.goto(base+'/tv/')
    tv.locator('.qr-box svg').wait_for()
    code=tv.get_by_test_id('tv-code').inner_text().replace(' ','')
    shot(tv,'pair')
    host=page()
    host.goto(base+'/#screen='+code)
    host.get_by_text('TV code ready.',exact=False).wait_for()
    assert '#screen' not in host.url
    host.locator('#player-name-input').fill('Nila')
    host.locator('.clean-cta-host').click()
    expect(host.get_by_label('TV code',exact=True)).to_have_value(code)
    host.get_by_label('Show the player join QR',exact=False).check()
    shot(host,'phone')
    host.get_by_text('Pair TV',exact=True).click()
    join=host.locator('.room-code-badge').first.inner_text()
    expect(tv.locator('.tv-ticket strong')).to_have_text(join)
    tv.locator('.qr-box svg').wait_for()
    print(name,'paired')
    guest=page(320,640)
    guest.goto(base+'/?via=qr&room='+join)
    guest.locator('#player-name-input').fill('Arun')
    guest.get_by_text('Join Now').click()
    guest.get_by_text('Vote for a game',exact=False).click()
    guest.locator('.party-ballot button',has_text='Four in a Row').click()
    expect(tv.locator('.tv-roster')).to_contain_text('Four in a Row')
    expect(host.locator('.party-controls small')).to_contain_text('Four in a Row')
    assert not guest.get_by_text('Pair TV',exact=True).count()
    shot(tv,'lobby')
    assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth')
    other=page(960,600)
    other.goto(base+'/tv')
    pin=other.get_by_test_id('tv-code').inner_text()
    if not host.get_by_label('TV code',exact=True).is_visible():
        host.get_by_text('TV connected',exact=False).click()
    host.get_by_label('TV code',exact=True).fill(pin)
    host.get_by_text('Pair TV',exact=True).click()
    other.locator('.tv-roster').wait_for()
    assert not other.locator('.tv-ticket').count()
    host.get_by_text('Start 28',exact=False).first.click()
    tv.locator('.tv-felt').wait_for()
    expect(tv.locator('.tv-ticket')).to_have_count(0)
    shot(tv,'tricks')
    host.get_by_label('Table menu').click()
    host.get_by_text('Return Everyone to Lobby').click()
    host.get_by_label('Switch game').select_option('four-in-a-row')
    host.get_by_text('Start Four in a Row',exact=True).click()
    for i,c in enumerate([2,4,2,4,2,4,2]):
        (host,guest)[i%2].locator('.four-grid button').nth(c).click()
        if i==3:
            tv.reload()
        for screen in [tv,other]:
            expect(screen.locator('.four-hole b')).to_have_count(i+1)
        if i==5: shot(tv,'match')
    expect(tv.locator('.tv-scores')).to_contain_text('Nila wins')
    expect(tv.locator('.four-grid button:enabled')).to_have_count(0)
    shot(tv,'winner')
    host.get_by_text('Rematch',exact=True).click()
    expect(tv.locator('.four-hole b')).to_have_count(0)
    host.get_by_text('Lobby',exact=True).click()
    host.get_by_label('Switch game').select_option('quick-ludo')
    host.get_by_text('Start Quick Ludo',exact=True).click()
    host.get_by_text('Roll dice').click()
    host.locator('.piece.movable').first.click()
    expect(tv.locator('.piece:not(.in-yard)')).to_have_count(1)
    shot(tv,'ludo')
    host.get_by_text('Lobby',exact=True).click()
    host.get_by_label('Switch game').select_option('snakes')
    host.get_by_text('Start Snakes',exact=False).first.click()
    host.get_by_text('Roll dice').click()
    tv.locator('.race-token').first.wait_for()
    shot(tv,'snakes')
    host.get_by_text('Lobby',exact=True).click()
    host.get_by_label('Switch game').select_option('rummy')
    host.get_by_text('Start Rummy',exact=False).first.click()
    expect(tv.locator('.tv-card')).to_have_count(2)
    shot(tv,'rummy')
    host.get_by_text('⋯ Menu',exact=True).click()
    host.once('dialog',lambda dialog:dialog.accept())
    host.get_by_label('Disconnect all screens',exact=True).click()
    host.get_by_text('Rummy Table Menu').wait_for()
    for screen in (tv,other):
        screen.get_by_text('Screen disconnected').wait_for()
        assert not screen.locator('.tv-roster').count()
    assert not failures,failures
    print(name,'vote, second TV, 28, switch, Four, win, refresh, rematch, Ludo, Snakes, Rummy, revoke passed')

if __name__=='__main__':
    with sync_playwright() as pw:
        for name in os.getenv('BROWSERS','chromium firefox webkit').split():
            options=dict(executable_path='/usr/bin/chromium', args=['--no-sandbox']) if name=='chromium' else {}
            browser=getattr(pw,name).launch(**options)
            run(browser,name)
            browser.close()
