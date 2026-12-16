"""Run with Playwright Python against local wrangler dev on port 3000."""
import os, re, collections
from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:3000"
games = ['twenty-eight','twenty-nine','callbreak','rummy','donkey','fifty-six','bluff','ludo','quick-ludo','snakes','four-in-a-row']
def run(browser, name):
    failures=[]
    def page():
        p=browser.new_context(viewport={'width':390,'height':844},has_touch=True).new_page()
        p.set_default_timeout(7000)
        p.on('pageerror',lambda e: failures.append(str(e)))
        return p
    p=page()
    calls=collections.Counter()
    p.on('request',lambda r:calls.update([r.url.replace(base,'').split('?')[0]]))
    p.goto(base)
    p.locator('.clean-cta-host:enabled').wait_for()
    if name=='chromium':
        p.wait_for_timeout(11100)
        print(calls,p.evaluate('performance.getEntriesByType("paint").map(e=>[e.name,e.startTime])'))
        assert calls['/api/network-info']==1 and calls['/api/rooms']==0
    for width,height in [(320,640),(360,760),(390,844),(412,900),(430,932),(768,1024),(1280,800),(844,390)]:
        p.set_viewport_size(dict(width=width,height=height))
        for lang in ['ml','hi','bn','ta','te','kn','en']:
            p.locator('.locale-select').select_option(lang)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width,lang)
        if width in (390,1280) and name=='chromium':
            p.screenshot(path=f'/workspace/shared/turup/lobby-{width}.png')
    print(name,'widths passed')
    p.set_viewport_size(dict(width=390,height=844))
    p.locator('[data-game=rummy]').click()
    p.locator('.star-game').click()
    p.reload()
    p.get_by_text('★ Favourites').click()
    assert p.locator('[data-game=rummy]').count()==1
    p.locator('.clean-text-link').click()
    p.locator('.modal-card h2',has_text='Rummy').wait_for()
    p.goto(base)
    p.locator('#player-name-input').fill('Host')
    p.locator('.clean-cta-host').click()
    code=p.locator('.room-code-badge').first.inner_text()
    p.locator('.qr-box svg').wait_for()
    q=page()
    q.goto(base+'/?via=qr&room='+code)
    q.get_by_text('Join Now').click()
    q.locator('.seat-card').first.wait_for()
    p.get_by_text('Start 28',exact=False).first.click()
    q.locator('.table-screen').wait_for()
    q.reload()
    q.locator('.table-screen').wait_for()
    if name=='chromium':
        duplicate=q.context.new_page()
        duplicate.set_default_timeout(7000)
        duplicate.goto(base)
        duplicate.locator('.table-screen').wait_for()
        q.locator('.clean-game-grid').wait_for()
        q.reload()
        q.locator('.clean-cta-host:enabled').wait_for()
        q.wait_for_timeout(500)
        assert duplicate.locator('.table-screen').count()==1
        duplicate.close()
        print('duplicate tab seat transfer passed')
    print(name,'join and refresh passed')
    p.close()
    q.close()
    p=page()
    # Open each deep link directly. Loading a throwaway homepage first cancelled
    # its two in-flight lookups when WebKit immediately navigated away.
    for game in games:
        with p.expect_response(base+'/api/geo') as geo, p.expect_response(base+'/api/network-info') as info:
            p.goto(base+'/?game='+game)
        assert geo.value.ok and info.value.ok, (name,game,geo.value.status,info.value.status)
        p.locator('.clean-cta-btn:not(.clean-cta-host)').click()
        p.locator('.table-screen,.social-table').wait_for()
        assert p.evaluate('localStorage.turup_recent')==game,game
    print(name,'all solo starts passed')
    if name=='chromium':
        p.goto(base)
        p.get_by_text('Save games offline').click()
        p.get_by_text('Games saved on this device').wait_for()
        p.context.set_offline(True)
        p.reload()
        p.locator('[data-game=rummy]').click()
        p.locator('.clean-cta-btn:not(.clean-cta-host)').click()
        p.locator('.table-screen').wait_for()
        for game, board in [('snakes','.snake-map'), ('four-in-a-row','.four-grid')]:
            p.reload()
            p.locator(f'[data-game={game}]').click()
            p.locator('.clean-cta-btn:not(.clean-cta-host)').click()
            p.locator(board).wait_for()
        print('offline passed')
    assert not failures,failures
    browser.close()
if __name__=='__main__':
    with sync_playwright() as pw:
        for name in os.getenv('BROWSERS','chromium firefox webkit').split():
            print(name)
            run(getattr(pw,name).launch(**({'executable_path':'/usr/bin/chromium','args':['--no-sandbox']} if name=='chromium' else {})),name)
