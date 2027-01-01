"""Run from the repository root with Python Playwright and Chromium."""
import os, threading, re, subprocess
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

current = re.search(r"daybook-([0-9.]+)", Path('sw.js').read_text())[1]
major, minor, patch = map(int,current.split('.'))
first = f'{major}.{minor+1}.0'
second = f'{major}.{minor+2}.0'
release = current
class Server(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        path = self.path.split('?')[0]
        if release == 'legacy' and path in ('/','/index.html','/js/app.js','/sw.js','/css/app.css','/js/settings.js'):
            data = subprocess.check_output(['git','show','1ed1d3e34e8f12705d450f9e7618311ad7651bb7:'+(path.strip('/') or 'index.html')])
            self.send_response(200)
            self.send_header('Content-Type',self.guess_type(path if path!='/' else 'index.html'))
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(data)
            return
        if path not in ('/sw.js','/js/app.js','/index.html','/'):
            return super().do_GET()
        if release == 'error' and '?check=' in self.path:
            return self.send_error(503)
        data = Path(path.strip('/') or 'index.html').read_text().replace(current,release if '?check=' in self.path or release==second else current).encode()
        self.send_response(200)
        self.send_header('Content-Type','text/javascript' if path.endswith('.js') else 'text/html')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

server = ThreadingHTTPServer(('127.0.0.1',0), Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
base = 'http://127.0.0.1:%s/' % server.server_port
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('PLANNER_BROWSER'))
    release = 'legacy'
    old = browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    old.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
    old.goto(base+'#/inbox')
    old.tap('[data-wl=skip]')
    old.evaluate('async()=>{await navigator.serviceWorker.ready}')
    assert old.locator('.ver').first.text_content()=='v1.79.0'
    old.context.set_offline(True)
    old.reload()
    old.wait_for_selector('.ver',state='attached')
    old.evaluate("localStorage.setItem('guest-marker','retained')")
    release = current
    old.context.set_offline(False)
    old.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    old.get_by_text('Update now',exact=True).wait_for(timeout=5000)
    with old.expect_navigation(timeout=10000):
        old.tap('[data-act=do-update]')
    old.wait_for_function("v=>document.querySelector('.ver')?.textContent==='v'+v",arg=current,timeout=8000)
    assert old.evaluate("localStorage.getItem('guest-marker')==='retained'")
    release = first
    old.evaluate("window.dispatchEvent(new Event('online'))")
    old.wait_for_selector('.v-head + #update-bar',timeout=5000)
    old.close()
    print('Legacy cache and reconnect passed')
    for width in [390,1200]:
        release = current
        p=browser.new_page(viewport={'width':width,'height':844},has_touch=True)
        p.set_default_timeout(4000)
        p.on('pageerror',lambda e:print('Error',e))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        p.goto(base+'#/inbox')
        p.tap('[data-wl=skip]')
        p.evaluate('async()=>{await navigator.serviceWorker.ready}')
        bar=p.locator('#update-bar')
        def check(version):
            global release
            release=version
            p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            p.wait_for_timeout(300)
        assert not bar.count()
        for v in ['1.9.9','error','invalid']:
            check(v)
            assert not bar.count()
        check(first)
        assert p.locator('.v-head + #update-bar').count()==1
        assert bar.bounding_box()['width']<=width
        p.tap('[data-act=dismiss-update]')
        p.reload()
        p.wait_for_timeout(450)
        assert not bar.count()
        p.evaluate("location.hash='#/settings'")
        p.tap('[data-act=check-update]')
        bar.wait_for()
        p.tap('[data-act=dismiss-update]')
        check(second)
        assert second in bar.inner_text()
        p.evaluate("location.hash='#/inbox'")
        p.tap('.fab')
        p.fill('#sheet [data-f=title]', 'Unsaved synthetic edit')
        p.evaluate("document.querySelector('[data-act=do-update]').click()")
        p.wait_for_timeout(350)
        assert p.input_value('#sheet [data-f=title]')=='Unsaved synthetic edit'
        p.tap('.qa-x')
        p.evaluate("location.hash='#/settings'")
        p.wait_for_selector('[data-act=check-update]')
        p.context.set_offline(True)
        p.tap('[data-act=do-update]')
        p.wait_for_timeout(400)
        assert bar.count()
        p.context.set_offline(False)
        p.evaluate("localStorage.setItem('synthetic','preserved')")
        with p.expect_navigation(timeout=10000):
            p.tap('[data-act=do-update]')
        p.locator('.set-summary').get_by_text(f'Daybook v{second}',exact=False).wait_for()
        assert p.evaluate("localStorage.synthetic==='preserved'") and not bar.count()
        print(width,'passed')
        p.close()
server.shutdown()
