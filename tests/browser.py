"""Browser integration checks. Requires Python playwright and chromium.
Tries a real local HTTP server, with route interception fallback for sandbox restrictions.
"""
from pathlib import Path
import json,threading,http.server,functools,mimetypes,time,os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.environ.get('WIZARDCUBE_SCREENSHOTS',str(root.parent)));out.mkdir(parents=True,exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start(); url=f'http://127.0.0.1:{server.server_port}/index.html?test'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']); ctx=browser.new_context(viewport={'width':1440,'height':900},reduced_motion='reduce'); page=ctx.new_page();errors=[];requests=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
 try: page.goto(url,wait_until='domcontentloaded')
 except Exception:
  import re,base64
  # Inline the exact module source using import-map data URLs; fetch local JSON through an in-memory shim.
  # This tests UI logic, not real network navigation or PWA installation.
  page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  files={str(f.relative_to(root)):f.read_text() for f in (root/'data').glob('*.json')}
  modules={}
  for f in (root/'js').glob('*.js'):
   src=re.sub(r"(['\"])\./([\w-]+\.js)\1",lambda m: m[1]+'wc/'+m[2]+m[1],f.read_text())
   modules['wc/'+f.name]='data:text/javascript;base64,'+base64.b64encode(src.encode()).decode()
  sprite='data:image/jpeg;base64,'+base64.b64encode((root/'images/stickers.jpg').read_bytes()).decode()
  c=json.loads(files['data/cubes.json']);c['sprite']['src']=sprite;files['data/cubes.json']=json.dumps(c)
  html=(root/'index.html').read_text();css='\n'.join(f.read_text() for f in [root/'css'/'styles.css',root/'css'/'redesign.css']).replace('../images/stickers.jpg',sprite)
  html=re.sub(r'<link[^>]*rel="(?:stylesheet|manifest|icon)"[^>]*>','',html)
  html=html.replace('<script type="module" src="js/main.js"></script>', '')
  # about:blank cannot support localStorage, so simulate persistence across reloads in harness only.
  shim='<script>window.__requested=[];const FILES='+json.dumps(files)+';window.fetch=async p=>{window.__requested.push(p);return {ok:p in FILES,json:async()=>JSON.parse(FILES[p])}};const LS=new Map;Object.defineProperty(window,"localStorage",{value:{getItem:k=>LS.get(k)??null,setItem:(k,v)=>LS.set(k,v)}});</script>'
  html=html.replace('</head>','<style>'+css+'</style>'+shim+'<script type="importmap">'+json.dumps({'imports':modules})+'</script><script type="module">import "wc/main.js";</script></head>')
  # enable diagnostics without altering real application files
  html=html.replace('import "wc/main.js";', 'import "wc/main.js";')
  # test hook gate checks location.search; data document has no query, use a transformed main module for gate only
  src=base64.b64decode(modules['wc/main.js'].split(',')[1]).decode().replace("new URLSearchParams(location.search).has('test')",'true')
  old=modules['wc/main.js'];new='data:text/javascript;base64,'+base64.b64encode(src.encode()).decode();html=html.replace(old,new)
  page.set_content(html); harness=True
 else: harness=False
 page.wait_for_function('!!window.__wizardcube',timeout=10000)
 print('welcome ready');assert not any('puzzles-easy.json' in x or 'puzzles-expert.json' in x for x in (page.evaluate('window.__requested') if harness else requests))
 page.screenshot(path=str(out/'WizardCube_v2_welcome.png'));steps=json.loads((root/'data/steps.json').read_text())
 def go(id):
  page.evaluate('(id)=>location.hash=id',id);page.wait_for_function('(id)=>document.title.startsWith(id=== "welcome"?"Introduction": "") && window.__wizardcube.snapshot().step=== '+str(next(i for i,x in enumerate(steps) if x['id']==id)),arg=id,timeout=10000)
 # all lessons
 for i,s in enumerate(steps):
  go(s['id']); assert page.locator('.guide__body').inner_text()
 print('75 lessons navigated')
 go('uniform-big-first');assert page.evaluate('window.__wizardcube.sceneInfo().inspect')==False;assert page.locator('#piece-select').is_disabled();assert page.locator('[data-tool=explode]').is_disabled();page.locator('.viewer__canvas').click(position={'x':220,'y':220});assert not page.locator('.cube-card').is_visible();page.locator('[data-action="0"]').click();assert page.evaluate('window.__wizardcube.sceneInfo().mask')==[0,2];page.locator('[data-nav=hide-hints]').first.click();assert page.evaluate('window.__wizardcube.sceneInfo().mask')==[0];print('mask / progressive hints passed')
 go('uniform-S1-pair');page.locator('#camera-preset').select_option('top');assert page.evaluate('window.__wizardcube.snapshot().view.pitch')==90;page.locator('[data-tool=reset]').click();assert page.evaluate('window.__wizardcube.snapshot().view.yaw')==-33;page.locator('[data-tool=zoom-in]').click();assert page.evaluate('window.__wizardcube.snapshot().view.zoom')>1;page.locator('[data-tool=explode]').click();assert page.evaluate('window.__wizardcube.snapshot().explode');page.locator('[data-tool=explode]').click();page.locator('[data-tool=reset]').click();page.wait_for_timeout(200);f=page.evaluate('window.__wizardcube.frameCount()');page.wait_for_timeout(300);assert page.evaluate('window.__wizardcube.frameCount()')==f;print('camera / zoom / explode / idle redraw passed');page.screenshot(path=str(out/'WizardCube_v2_lesson.png'))
 page.locator('[data-nav=complete]').click();assert 'uniform-S1-pair' in page.evaluate('window.__wizardcube.snapshot().completed');go('uniform-picker');page.locator('[data-library=recommend]').click();assert page.evaluate('window.__wizardcube.snapshot().easy.i') is not None;page.locator('[data-clue="1"]').click();page.locator('[data-solved]').click();page.locator('select[name=status]').select_option('solved');assert page.locator('.tile').count()==1;page.locator('select[name=status]').select_option('all');page.screenshot(path=str(out/'WizardCube_v2_library.png'));go('sudoku-picker');page.locator('[data-library=random]').click();assert page.evaluate('window.__wizardcube.snapshot().expert.i') is not None;print('library selection and filters passed')
 go('checklist');assert page.locator('#achievement-summary').inner_text().find('1/900')>=0;
 if not harness:
  page.reload();page.wait_for_function('!!window.__wizardcube');assert 'uniform-S1-pair' in page.evaluate('window.__wizardcube.snapshot().completed');print('progress reload passed')
 else: print('reload persistence not tested in injected harness')
 go('welcome');page.locator('[data-jump=traits]').click();page.wait_for_function('window.__wizardcube.snapshot().step===1');
 if not harness:
  page.go_back();page.wait_for_function('window.__wizardcube.snapshot().step===0');print('browser history passed')
 else: print('browser history not tested in injected harness')
 for width in [320,390,768,900,1180,1440]:
  page.set_viewport_size({'width':width,'height':850});go('uniform-S1-pair');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
  if width==390:page.screenshot(path=str(out/'WizardCube_v2_mobile.png'))
 print('6 responsive widths passed');assert not errors,errors
 print('Browser errors:',errors);print('External requests:',[x for x in requests if not x.startswith(url.split('/index.html')[0])]);browser.close()
server.shutdown()
