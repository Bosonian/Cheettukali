"""Playwright on local Wrangler. Host, guest and both displays have independent storage."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('TURUP_LOCAL_URL','http://127.0.0.1:3000')
def run(browser, name):
    failures=[]
    out=Path(os.getenv('TURUP_SHOTS','/workspace/shared/turup/tv'))
    out.mkdir(exist_ok=True,parents=True)
    def page(w=390,h=844):
        p=browser.new_page(viewport=dict(width=w,height=h),reduced_motion="reduce",has_touch=w<=430)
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
    host.add_init_script('''window.pulses=[];Object.defineProperty(navigator,'vibrate',{value:p=>{window.pulses.push(p);return true}});''')
    rolls=[]
    def record(ws):
        def sent(data):
            if json.loads(data).get('action',{}).get('type')=='roll':
                rolls.append(1)
        ws.on('framesent',sent)
    host.on('websocket',record)
    def lobby():
        host.get_by_label('Table menu').click()
        host.get_by_text('Return Everyone to Lobby').click()
    def flick():
        die=host.get_by_role('button',name='Roll dice')
        expect(die).to_be_enabled()
        rect=die.bounding_box()
        x,y=rect['x']+rect['width']/2, rect['y']+rect['height']/2
        if name=='chromium':
            client=host.context.new_cdp_session(host)
            for event,points in [('touchStart',[dict(x=x,y=y)]), ('touchMove',[dict(x=x+45,y=y-80)]), ('touchMove',[dict(x=x+65,y=y-155)]),('touchEnd',[])]:
                client.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=points))
            client.detach()
            return
        host.mouse.move(x,y)
        host.mouse.down()
        host.mouse.move(x+65,y-155,steps=6)
        host.mouse.up()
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
    expect(host.locator('.party-controls > small[role=status]')).to_contain_text('Four in a Row')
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
    for phone in host,guest:
        expect(phone.locator('.pocket-hand .pcard')).to_have_count(4)
        expect(phone.locator('.table-screen')).to_have_count(0)
    shot(host,'cards')
    # The initial dealer is seat zero, so the guest opens the auction.
    guest.get_by_label('Bid value').select_option('28')
    guest.get_by_role('button',name='Bid 28').click()
    guest.locator('.pocket-hand button').first.click()
    guest.get_by_role('button',name='Set trump').click()
    expect(guest.locator('.pocket-hand .pcard')).to_have_count(7)
    expect(host.locator('.pocket-hand .pcard')).to_have_count(8)
    expect(tv.locator('.tv-details')).not_to_contain_text('Trump')
    guest.locator('.pocket-hand button').first.click()
    shot(guest,'selected')
    guest.locator('.pocket-actions .btn-primary').click()
    expect(tv.locator('.tv-card').first).to_be_visible()
    guest.get_by_text('Show table',exact=True).click()
    guest.locator('.table-screen').wait_for()
    expect(host.locator('.pocket')).to_have_count(1)
    guest.get_by_label('Table menu').click()
    guest.get_by_text('Controller',exact=True).click()
    guest.locator('.pocket').wait_for()
    host.get_by_label('Table menu').click()
    host.get_by_text('Return Everyone to Lobby').click()
    host.get_by_label('Switch game').select_option('four-in-a-row')
    host.get_by_text('Start Four in a Row',exact=True).click()
    for i,c in enumerate([2,4,2,4,2,4,2]):
        (host,guest)[i%2].locator('.pocket-columns button').nth(c).click()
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
    lobby()
    host.get_by_label('Switch game').select_option('quick-ludo')
    host.get_by_text('Start Quick Ludo',exact=True).click()
    host.get_by_role('button',name='Roll dice').wait_for()
    shot(host,'dice')
    if name=='chromium':
        for w,h in [(320,640),(360,760),(412,900),(430,932),(844,390),(768,1024),(390,844)]:
            host.set_viewport_size(dict(width=w,height=h))
            assert host.locator('.pocket').evaluate('el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1'),(w,h)
        host.emulate_media(reduced_motion='no-preference')
    expect(guest.get_by_role('button',name='Roll dice')).to_be_disabled()
    flick()
    expect(host.locator('.piece-picker button').first).to_be_enabled()
    assert len(rolls)==1, rolls
    assert host.evaluate('pulses')==[10,[16,35,9]]
    value=host.locator('.pocket-roll-text strong').inner_text().split()[-1]
    expect(tv.locator('.tv-details')).to_contain_text('Last roll · '+value)
    shot(host,'pick')
    host.get_by_label('Move piece 2',exact=True).click()
    expect(tv.locator('.piece:not(.in-yard)')).to_have_count(1)
    shot(tv,'ludo')
    lobby()
    host.get_by_label('Switch game').select_option('snakes')
    host.get_by_text('Start Snakes',exact=False).first.click()
    host.get_by_role('button',name='Roll dice').click()
    expect(host.locator('.pocket-roll-text strong')).not_to_have_text('Rolling…')
    assert len(rolls)==2
    tv.locator('.race-token').first.wait_for()
    shot(tv,'snakes')
    lobby()
    host.get_by_label('Switch game').select_option('rummy')
    host.get_by_text('Start Rummy',exact=False).first.click()
    expect(tv.locator('.tv-card')).to_have_count(2)
    shot(tv,'rummy')
    expect(host.locator('.pocket-hand .pcard')).to_have_count(13)
    shot(host,'rummy-hand')
    guest.get_by_role('button',name='Draw closed').click()
    expect(guest.locator('.pocket-hand .pcard')).to_have_count(14)
    guest.locator('.pocket-hand button').first.click()
    expect(guest.locator('.pocket-hand button').first).to_have_attribute('aria-pressed','true')
    guest.locator('.pocket-hand button').first.click()
    expect(guest.locator('.pocket-hand .pcard')).to_have_count(13)
    if name=='chromium':
        for game,title in [('callbreak','Callbreak'),('twenty-nine','29'),('fifty-six','56'),('donkey','Donkey'),('bluff','Bluff'),('ludo','Ludo')]:
            lobby()
            host.get_by_label('Switch game').select_option(game)
            expect(tv.locator('.tv-scores h1')).to_have_text(title)
            host.locator('button.btn-primary',has_text='Start ').first.click()
            host.locator('.pocket').wait_for()
            guest.locator('.pocket').wait_for()
            if game=='callbreak':
                guest.get_by_role('button',name='Call 1').click()
                expect(guest.locator('.pocket-hand .pcard')).to_have_count(13)
            elif game in ('twenty-nine','fifty-six'):
                guest.get_by_role('button',name='Pass',exact=True).click()
                expect(guest.locator('.pocket-hand .pcard').first).to_be_visible()
            elif game=='donkey':
                guest.locator('.pocket-hand .pcard').first.wait_for()
            elif game=='bluff':
                host.locator('.bluff-hand button').first.click()
                host.locator('.claims button').first.click()
                guest.get_by_role('button',name='Call Bluff!').click()
            else:
                host.get_by_role('button',name='Roll dice').press('Enter')
                tv.locator('.tv-details').get_by_text('Last roll',exact=False).wait_for()
            assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth'),game
            print(name,game,'controller passed')
        lobby()
        host.get_by_label('Switch game').select_option('rummy')
        host.get_by_text('Start Rummy',exact=False).first.click()
        host.locator('.pocket').wait_for()
    # Losing a display must not hide the controller while another TV is still present.
    other.get_by_role('button',name='Disconnect',exact=True).click()
    other.get_by_test_id('tv-code').wait_for()
    expect(host.locator('.pocket')).to_be_visible()
    tv.goto('about:blank')
    host.locator('.table-screen').wait_for()
    tv.goto(base+'/tv/')
    host.locator('.pocket').wait_for()
    host.get_by_label('Table menu').click()
    host.once('dialog',lambda dialog:dialog.accept())
    host.get_by_label('Disconnect all screens',exact=True).click()
    host.locator('.table-screen').wait_for()
    expect(guest.locator('.pocket')).to_have_count(0)
    for screen in (tv,):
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
