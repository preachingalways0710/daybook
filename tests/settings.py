"""Run from the repo root with a local static server on port 8123."""
from playwright.sync_api import sync_playwright
import os,json
base='http://127.0.0.1:8123/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('PLANNER_BROWSER'))
    for width in (1280,900,390):
        p=b.new_page(viewport={'width':width,'height':820},has_touch=width<1000)
        p.set_default_timeout(3500)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        def mock(route):
            if route.request.url.startswith(base):return route.continue_()
            data={'records':[],'direct':[],'seq':1,'kids':[],'projects':{},'allowed':[],'tokens':[]}
            if 'a=kids' in route.request.url:data.update(on=True,login='synthetic')
            route.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'})
        p.route('**/*',mock)
        p.goto(base+'#/inbox')
        p.click('[data-wl=skip]')
        if width>760:
            before=p.locator('#main').bounding_box()['width']
            p.focus('#sidebar-toggle')
            p.keyboard.press('Enter')
            assert p.locator('#main').bounding_box()['width']>before
            p.reload()
            p.wait_for_selector('#sidebar-toggle[aria-expanded=false]')
            p.click('#sidebar-toggle')
        else:
            assert not p.is_visible('#sidebar-toggle')
            p.click('.back:visible')
        p.click('a[href="#/settings"]:visible')
        p.fill('[data-act=sync-auth] [name=email]','guest@example.test')
        for key,control in [('general','[data-act=theme]'),('navigation','[data-k=planner]'),('tasks','[data-k=estimates]'),('account','[data-sec=sync]'),('integrations','[data-k=ai]'),('data','h2'),('about','[data-sec=install]')]:
            p.click('[data-category='+key+']')
            p.wait_for_selector('[data-panel='+key+'] '+control)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert 0==p.evaluate("()=>{let el=document.querySelector('[data-panel]:not([hidden])');return el.scrollWidth-el.clientWidth}")
            if width<=760:p.click('.set-back')
        assert p.input_value('[data-act=sync-auth] [name=email]')=='guest@example.test'
        p.evaluate("location.hash='#/settings/navigation'")
        p.click('[data-k=planner]')
        p.evaluate("location.hash='#/settings/account'")
        p.wait_for_selector('[data-act=sync-auth] [name=email]')
        assert p.input_value('[data-act=sync-auth] [name=email]')=='guest@example.test'
        p.goto(base+'index.html#/join/fixture')
        p.wait_for_selector('.join-card')
        p.evaluate("""async()=>{localStorage.removeItem('daybook-invite')
          localStorage.setItem('daybook-session',JSON.stringify({token:'example',user:{id:'fixture',email:'fixture@example.test'}}))
          const S=await import('./js/store.js');await S.setMeta('syncUser','fixture')}""")
        p.goto(base+'#/settings/account')
        p.click('[data-sec=kids] summary')
        link=p.locator('[data-sec=kids] input[readonly]')
        link.wait_for()
        assert link.input_value()=='https://todo.brazilministry.com/kids'
        assert p.get_attribute('[data-sec=kids] [data-act=copy]','data-text')==link.input_value()
        p.context.grant_permissions(['clipboard-read','clipboard-write'])
        p.click('[data-sec=kids] [data-act=copy]')
        assert p.evaluate('navigator.clipboard.readText()')==link.input_value()
        assert not errors,errors
        print(width,'passed')
        p.close()
