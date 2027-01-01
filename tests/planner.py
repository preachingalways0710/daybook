"""Serve the repo on localhost:8123. Run with Python Playwright Chromium."""
import os
from playwright.sync_api import sync_playwright
base = 'http://127.0.0.1:8123/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('PLANNER_BROWSER'))
    for width in (1200, 390):
        p = browser.new_page(viewport=dict(width=width,height=850),has_touch=True,
                             timezone_id='America/Porto_Velho')
        p.set_default_timeout(3000)
        p.on('pageerror',lambda e:print('Error', e))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        p.goto(base+'js/config.js')
        p.evaluate("""async()=>{
          localStorage.setItem('daybook.prefs',JSON.stringify({features:{planner:true,journal:true,matrix:true}}))
          const S=await import('/js/store.js');await S.init();S.removeSamples()
          S.create('task',{title:'Test plan',estimate:35})
          S.create('task',{title:'Deadline',deadline:'2020-01-01'})
          S.create('task',{title:'Carry',when:'2020-01-01'})
          S.create('entry',{body:'Preserved',date:S.today()})
          await new Promise(resolve=>setTimeout(resolve,0))
          const db=await new Promise(resolve=>{const r=indexedDB.open('daybook');r.onsuccess=()=>resolve(r.result)})
          await new Promise(resolve=>{db.transaction('records','readwrite').oncomplete=resolve})
          db.close()
        }""")
        p.goto(base)
        p.wait_for_url('**/#/inbox')
        if width < 760:
            p.evaluate("location.hash='#/'")
        p.locator('a[href="#/planner"]:visible').first.click()
        p.fill('#pl-search','Test plan')
        p.click('[data-op=add]')
        p.wait_for_timeout(250)
        assert p.locator('.pl-row',has_text='Test plan').count()==1
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.click('a[href="#/planner/1"]')
        p.locator('.pl-row',has_text='Test plan').locator('button').click()
        p.reload()
        p.get_by_text('✓ Main outcome').wait_for()
        assert p.evaluate("""async()=>{const {dayKey}=await import('/js/planner.js')
          return dayKey('a','2027-01-01')!==dayKey('b','2027-01-01') &&
          dayKey('a','2027-01-01')!==dayKey('a','2027-01-02')}""")
        p.click('a[href="#/planner/2"]')
        p.locator('.pl-row',has_text='Carry').locator('[data-op=tomorrow]').click()
        p.locator('.pl-row',has_text='Test plan').locator('[data-op=backlog]').click()
        due = p.locator('.pl-row',has_text='Deadline')
        due.locator('[data-op=keep]').click()
        due.locator('[data-op=backlog]').click()
        assert due.count()==1
        p.click('a[href="#/planner/3"]')
        p.fill('#pl-note','Reflection')
        p.click('[data-op=save]')
        assert p.evaluate("""async()=>{const S=await import('/js/store.js')
          return S.list('entry',e=>['Preserved','Reflection'].includes(e.body)).length===2 &&
          S.list('task',t=>t.title==='Carry')[0].when===S.addDays(S.today(),1) &&
          S.list('task',t=>t.title==='Test plan' && !t.when).length===1 &&
          S.iso(new Date('2027-01-01T03:59Z'))==='2026-12-31'}""")
        assert p.evaluate("""async()=>{await navigator.serviceWorker.ready
          return (await caches.keys()).includes('daybook-1.80.0') && !!(await caches.match('js/planner.js'))}""")
        p.context.set_offline(True)
        p.reload()
        p.locator('#pl-note').wait_for()
        print(width,'passed')
        p.close()
