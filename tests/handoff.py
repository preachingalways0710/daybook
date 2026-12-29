"""Run with tests/handoff.sh against an isolated PHP/MariaDB copy."""
from playwright.sync_api import sync_playwright
import json
import sys
tokens=json.load(sys.stdin)
base='http://127.0.0.1:8000/'
with sync_playwright() as pw:
 browser=pw.webkit.launch()
 def phone(i):
  c=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
  p=c.new_page()
  p.set_default_timeout(3500)
  p.on('pageerror',lambda e:print('JS',e))
  p.on('response',lambda r:print('error',r.url,r.status) if r.status>=400 else None)
  p.goto(base+'js/config.js')
  p.evaluate("""async ([id,token])=>{
   localStorage.setItem('daybook.prefs',JSON.stringify({features:{journal:true,leftovers:true}}))
   localStorage.setItem('daybook-session',JSON.stringify({token,user:{id,email:id+'@example.test'}}))
   const S=await import('/js/store.js');await S.init();S.removeSamples();await S.setMeta('syncUser',id)
  }""",[i,tokens[i]])
  p.goto(base+'#/today')
  p.wait_for_url('**/#/inbox')
  return p
 def sync(p):
  return p.evaluate("async()=>{let Y=await import('/js/sync.js');await Y.syncNow();return Y.getStatus()}")
 def go(p,r):
  p.evaluate("r=>location.hash='#/'+r",r)
  p.wait_for_timeout(250)
 a,b,c=map(phone,'abc')
 print('launch',sync(a))
 for x,y,email,title in [(a,b,'b','First'),(b,a,'a','Second')]:
  go(x,'inbox')
  x.locator('.fab').tap()
  x.locator('#sheet [data-f=title]').fill(title)
  x.locator('#sheet [data-f=notes]').fill('PRIVATE')
  x.locator('#sheet [data-p=people]').tap()
  x.locator('#direct-email').fill(email+'@example.test')
  x.locator('#sheet [data-act=direct]:not([data-email])').tap()
  x.locator('.qa-save').tap()
  go(x,'waiting')
  x.locator('.task',has_text=title).wait_for()
  print(title,sync(x),sync(y))
  go(y,'mine')
  row=y.locator('.task',has_text=title)
  row.wait_for()
  tid=row.get_attribute('data-id')
  def get(p):return p.evaluate("async id=>(await import('/js/store.js')).get(id)",tid)
  assert not get(y)['notes'] and get(c) is None
  row.locator('.t-body').tap()
  y.locator('#sheet .sh-title').fill(title+' edited')
  y.locator('#sheet .btn-done').tap()
  sync(y);sync(x)
  assert get(x)['title']==title+' edited'
  y.context.set_offline(True)
  row.locator('.cb').tap()
  y.wait_for_timeout(650)
  assert get(y)['_dirty'] and get(y)['status']=='done'
  assert get(x)['status']=='open'
  y.context.set_offline(False)
  print('reconnect',sync(y),sync(x))
  go(x,'logbook')
  x.locator('.task',has_text=title).wait_for()
  assert get(x)['notes']=='PRIVATE' and get(x)['completedAt']==get(y)['completedAt']
  print(title,'Logbook OK')
 sync(c)
 assert not get(c)
 y.context.set_offline(True)
 y.evaluate("async id=>(await import('/js/store.js')).update(id,{title:'Stale edit'})",tid)
 x.evaluate("async id=>(await import('/js/store.js')).update(id,{directTo:'c@example.test',assignee:'c@example.test'})",tid)
 sync(x)
 y.context.set_offline(False)
 sync(y);sync(c);sync(x)
 assert not get(y) and get(c)['title']=='Second edited' and get(x)['title']=='Second edited'
 print('revoked and stale edit denied')
 go(c,'today')
 c.evaluate("""async()=>{const S=await import('/js/store.js')
 S.create('entry',{date:S.today(),body:'## 5 goals for the day\\n- [ ] Read today\\n## Notes\\n- [ ] Hidden'})
 S.create('entry',{date:S.today(),body:'## Goals\\n- [x] Walk'})
 S.create('task',{title:'Earlier',when:'2020-01-01'})
 S.create('task',{title:'Past due',deadline:'2020-02-01'})
 S.create('task',{title:'Both',when:'2020-01-01',deadline:'2020-02-01'})
 }""")
 c.wait_for_timeout(300)
 for title in ['Earlier','Past due','Both']:
  assert c.locator('.task',has_text=title).count()==1,title
 assert c.locator('[data-act=review-earlier]').count()==1
 assert c.evaluate("""async()=>{const S=await import('/js/store.js');return S.list('task',t=>t.title==='Both')[0].deadline==='2020-02-01' && S.list('task',t=>t.title==='Both')[0].when==='2020-01-01'}""")
 goals=c.locator('.day-goal')
 assert goals.count()==2 and c.locator('.nx-card').count()==0
 assert goals.first.bounding_box()['y'] < c.locator('.task').first.bounding_box()['y']
 c.locator('.day-goal',has_text='Read today').tap()
 c.wait_for_timeout(200)
 assert c.evaluate("""async()=>{const S=await import('/js/store.js');return S.list('entry',e=>e.body.includes('[x] Read today')).length===1 && !S.list('task',t=>t.title==='Read today').length}""")
 print('Today goals and journal checkboxes OK')
 def resume(p):
  p.evaluate("""()=>{let now=Date.now; Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Date.now=()=>now()+1800000;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));Date.now=now}""")
  p.wait_for_timeout(250)
 resume(c)
 assert c.url.endswith('/inbox'),c.url
 go(c,'add?t=Shortcut')
 c.locator('.task',has_text='Shortcut').wait_for()
 go(c,'add')
 c.locator('.qa-save').wait_for()
 resume(c)
 assert c.locator('.qa-save').is_visible()
 c.locator('.qa-x').tap()
 print('resume and quick-add OK')
 c.goto(base+'index.html#/open/late-alert')
 c.wait_for_timeout(6500)
 x.evaluate("""async()=>{const S=await import('/js/store.js');S.create('task',{id:'late-alert',title:'Incoming',directTo:'c@example.test',assignee:'c@example.test'})}""")
 sync(x);sync(c)
 c.locator('#sheet .sh-title').wait_for()
 assert c.locator('#sheet .sh-title').input_value()=='Incoming'
 print('alert OK')
 private=x.evaluate("""async()=>{const S=await import('/js/store.js');return [S.create('task',{title:'Legacy',waitingOn:{email:'c@example.test',who:'C'}}),S.create('task',{title:'External',waitingOn:{who:'Someone'}}),S.create('note',{title:'Secret',taskId:'late-alert'}),S.create('attachment',{name:'secret.txt',taskId:'late-alert'})].map(t=>t.id)}""")
 sync(x);sync(c)
 assert not c.evaluate("async ids=>{const S=await import('/js/store.js');return ids.some(id=>S.get(id))}",private)
 print('legacy, free text, notes and attachment private')
 bad=x.evaluate("""async()=>{const S=await import('/js/store.js');return S.create('task',{title:'Bad',directTo:'missing@example.test',assignee:'missing@example.test'}).id}""")
 assert sync(x)['state']=='error'
 assert x.evaluate("async id=>(await import('/js/store.js')).get(id)._dirty",bad)
 print('invalid recipient remains dirty')
 browser.close()

