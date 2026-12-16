"""Simulate legacy, fresh, deferred and manual release notes in each browser."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3000'
shots=Path('/workspace/shared/turup')
shots.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 for name in os.getenv('BROWSERS','chromium firefox webkit').split():
    browser=getattr(pw,name).launch(**({'executable_path':'/usr/bin/chromium','args':['--no-sandbox']} if name=='chromium' else {}))
    p=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_default_timeout(7000)
    note=p.locator('dialog.release-note')
    def home(suffix=''):
        p.goto(base+'/'+suffix)
        p.locator('.clean-game-grid').wait_for()
    greeting=p.locator('.lobby-greeting')
    def check_layout():
        assert note.evaluate('el=>el.scrollWidth<=el.clientWidth')
        assert note.locator('.release-body').evaluate('el=>el.scrollWidth<=el.clientWidth')
        for control in ['.sheet-close','.btn-primary']:
            assert note.locator(control).evaluate('''el=>{
                const r=el.getBoundingClientRect()
                return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
            }''')
    home()
    assert note.count()==0 and greeting.count()==0
    home()
    assert note.count()==0 and greeting.count()==0
    p.locator('#player-name-input').fill('Nila')
    assert greeting.count()==0
    p.evaluate("localStorage.removeItem('turup_last_update')")
    home('?room=ABCDEF')
    assert note.count()==0 and greeting.count()==0
    home('?game=ludo')
    assert note.count()==0 and greeting.count()==0
    home()
    note.wait_for()
    copy=note.inner_text()
    assert 'an Indian living away from home' in copy and 'Thank you for every game' in copy
    assert 'Tap the mic to talk' in copy
    assert 'Malayalam reactions' in copy and 'Nila' not in copy and note.locator('a').count()==0
    assert 'Welcome back, Nila!' in greeting.inner_text()
    check_layout()
    if name=='chromium':p.screenshot(path=str(shots/'welcome.png'))
    p.keyboard.press('Escape')
    note.wait_for(state='detached')
    if name=='chromium':p.screenshot(path=str(shots/'welcome-lobby.png'))
    home()
    assert note.count()==0 and greeting.count()==0
    p.get_by_role('button',name='What’s new',exact=True).click()
    note.get_by_text('Let’s play!').click()
    note.wait_for(state='detached')
    p.locator('.locale-select').select_option('ml')
    p.locator('#player-name-input').fill('നില')
    p.evaluate("localStorage.setItem('turup_last_update','game-night-welcome-2');sessionStorage.removeItem('turup_greeted')")
    p.set_viewport_size({'width':320,'height':640})
    home()
    note.wait_for()
    assert note.get_attribute('lang')=='ml'
    assert 'ഒരേ മുറിയിലാണെങ്കിൽ' in note.inner_text() and note.locator('section').count()==1
    assert 'ഇന്ത്യക്കാരൻ' in note.inner_text() and 'നന്ദി' in note.inner_text()
    assert 'വീണ്ടും സ്വാഗതം, നില!' in greeting.inner_text()
    check_layout()
    if name=='chromium':p.screenshot(path=str(shots/'welcome-ml.png'))
    p.set_viewport_size({'width':844,'height':390})
    check_layout()
    note.locator('.btn-primary').click()
    note.wait_for(state='detached')
    p.locator('#player-name-input').fill('Other')
    assert greeting.count()==0
    home()
    assert note.count()==0 and greeting.count()==0 and not errors,errors
    print(name,'fresh visit, legacy update, deep links, dismiss, manual reopen, English/Malayalam greetings, mobile layout passed')
    browser.close()
