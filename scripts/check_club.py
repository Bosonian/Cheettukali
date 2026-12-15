from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3000'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 def page():
  p=b.new_page(viewport={'width':844,'height':390})
  p.set_default_timeout(7000)
  p.on('pageerror',lambda e: print(e))
  return p
 p=page();q=page();p.goto(base)
 p.get_by_text('Saved Tables',exact=True).click()
 p.get_by_label('Table name').fill('Test table')
 p.locator('.saved-table-fields select').first.select_option('rummy')
 p.locator('.saved-table-fields select').nth(1).select_option('2')
 p.get_by_text('Create saved table',exact=True).click()
 p.get_by_text('Private table history',exact=False).click()
 p.get_by_text('Remember future results').click()
 invite=p.locator('.wifi-url-pill').first.inner_text()
 q.goto(base+'/#'+invite.split('#')[1])
 q.get_by_text('Join table',exact=True).click()
 p.get_by_text('Deal Cards & Start',exact=False).click()
 p.locator('.reaction-toggle').wait_for()
 q.locator('.reaction-toggle').wait_for()
 for v in [p,q]:
  if v.locator('button:has-text("Drop (")').count():
   v.locator('button:has-text("Drop (")').first.click()
   v.locator('.modal-card button:has-text("Drop (")').click()
   break
 p.locator('.modal-card').get_by_text('Lobby',exact=True).click()
 p.get_by_text('Private table history',exact=False).click()
 p.get_by_text('1 game · ranked',exact=False).wait_for()
 p.on('dialog',lambda dialog:dialog.accept())
 p.get_by_text('Clear history and stop').click()
 p.get_by_text('Remember future results').wait_for()
 p.get_by_text('and rotate link',exact=False).click()
 q.locator('.clean-game-grid').wait_for()
 print('saved table guest join, finish, history, deletion and removal passed')
