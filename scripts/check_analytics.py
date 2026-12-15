"""Simulate the production origin with local build files. Block all network traffic."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

origin = 'https://turup.app'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    p = browser.new_page(service_workers='block')
    p.add_init_script('window.WebSocket = class { static OPEN=1; close(){} }')
    p.set_default_timeout(5000)
    tags = []
    def local(route):
        url = urlparse(route.request.url)
        path = url.path
        if url.hostname == 'www.googletagmanager.com':
            tags.append(url)
            return route.fulfill(content_type='application/javascript', body='')
        if url.hostname != 'turup.app':
            return route.abort()
        if path.startswith('/api/'):
            return route.fulfill(json={'savedTables':True})
        file = Path('dist') / {'/':'index.html','/metrics':'metrics.html'}.get(path,path.lstrip('/'))
        if file.is_file() and '..' not in file.parts:
            return route.fulfill(path=file)
        route.abort()
    p.route('**/*',local)
    p.goto(origin+'/?room=SECRET&via=qr&name=PrivateName')
    p.get_by_text('Allow analytics').wait_for()
    assert not tags and len(p.frames)==1
    p.get_by_text('Allow analytics').click()
    p.locator('[data-game=bluff]').click()
    frame = p.frame(url=origin+'/metrics')
    frame.wait_for_function('dataLayer.some(e=>e[1]==="game_selected")')
    data = frame.evaluate('dataLayer.map(args=>Array.from(args))')
    assert all(value not in str(data) for value in ['SECRET','PrivateName','?room','via='])
    assert frame.evaluate("document.referrer")=='' and len(tags)==1
    events=[e[1] for e in data if e[0]=='event']
    assert events==['landing_viewed','invitation_opened','qr_invitation_opened','game_selected'], events
    p.get_by_text('🍪 Privacy & Cookies').click()
    p.get_by_text('Essential Only',exact=True).click()
    p.locator('iframe').wait_for(state='detached')
    p.evaluate("localStorage.setItem('turup_exclude','1')")
    p.reload()
    p.get_by_text('🍪 Privacy & Cookies').click()
    p.get_by_text('Allow analytics').click()
    p.locator('[data-game=ludo]').click()
    assert len(tags)==1 and len(p.frames)==1
    print('Opt-in, private QR entry, event payloads, opt-out and owner exclusion passed locally')
