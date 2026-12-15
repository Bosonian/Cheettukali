from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3000'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':360,'height':800})
 p.set_default_timeout(5000)
 p.goto(base+'/learn/28/')
 p.get_by_text('Hint',exact=True).click()
 p.locator('.study section div button').first.click()
 p.get_by_text('Undo & retry',exact=True).click()
 p.get_by_text('മലയാളം',exact=True).click()
 p.locator('.study section div button').last.click()
 p.screenshot(path='/workspace/shared/turup/lesson.png')
 p.reload()
 assert p.locator('.study section h2').inner_text().startswith('2.')
 p.goto(base+'/daily/')
 for i in range(5):
  p.locator('.study section div button').first.click()
  if i<4:p.get_by_text('Next →',exact=True).click()
 p.get_by_text('Copy result').wait_for()
 p.reload()
 p.get_by_text('Copy result').wait_for()
 print('tutorial, retry, Malayalam, saved progress, daily finish and reload passed')
