from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3000'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 def page():
  p=b.new_page(viewport={'width':844,'height':390})
  p.set_default_timeout(5000)
  p.on('pageerror',lambda e: print(e))
  return p
 p=page();q=page();p.goto(base+'/?game=rummy')
 p.locator('#player-name-input').fill('അമ്മ')
 p.locator('.clean-cta-host').click()
 p.get_by_text('2P',exact=True).click()
 code=p.locator('.room-code-badge').first.inner_text()
 q.goto(base+'/?room='+code)
 q.locator('#player-name-input').fill('ചേച്ചി')
 q.get_by_text('Join Now').click()
 q.locator('.seat-card').first.wait_for()
 p.get_by_text('Deal Cards & Start',exact=False).click()
 p.locator('.reaction-toggle').click()
 p.locator('.reaction-tray select').select_option('ml')
 p.get_by_text('കൊള്ളാം!',exact=True).click()
 q.get_by_text('കൊള്ളാം!',exact=True).wait_for()
 q.screenshot(path='/workspace/shared/turup/reaction.png')
 print('reaction passed')
 for v in [p,q]:
  if v.locator('button:has-text("Drop (")').count():
   v.locator('button:has-text("Drop (")').first.click()
   v.locator('.modal-card button:has-text("Drop (")').click()
   break
 q.get_by_text('Share result',exact=True).click()
 for size in [1080,1920]:
  if size==1920:q.get_by_text('Story',exact=True).click()
  q.locator('.result-dialog button:has-text("Download PNG"):enabled').wait_for()
  assert q.locator('canvas').evaluate('(c)=>c.height')==size
  label=q.locator('canvas').get_attribute('aria-label')
  assert all(t not in label for t in [code,'ചേച്ചി','അമ്മ'])
  assert 'Penalty points in seat order' in label and '20' in label
  with q.expect_download() as dl:q.get_by_text('Download PNG').click()
  dl.value.save_as('/workspace/shared/turup/result-'+str(size)+'.png')
 q.get_by_text('Include names',exact=True).click()
 q.locator('.result-dialog button:has-text("Download PNG"):enabled').wait_for()
 assert any(t in q.locator('canvas').get_attribute('aria-label') for t in ['ചേച്ചി','അമ്മ'])
 assert q.evaluate("document.fonts.check('48px TurupMalayalam')")
 print('png passed')
 q.get_by_text('Close',exact=True).last.click()
 q.get_by_text('Rematch').click()
 p.get_by_text('Rematch').wait_for(state='hidden')
 print('rematch passed')
