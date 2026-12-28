"""CI browser regression checks at the actual project subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
import tempfile,shutil,threading,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def check_slow_search(browser,url,errors):
 page=browser.new_page(viewport={'width':360,'height':820})
 page.on('pageerror',lambda e:errors.append(str(e)))
 # Hold the index only. No sleeps or network timing assumptions.
 page.add_init_script("""
 const originalFetch=window.fetch.bind(window);
 window.fetch=async (resource, ...rest)=>{
   const file=new URL(resource,location.href).pathname;
   if(!window.releaseSearch && (file.includes('/data/search-')||file.includes('/data/numbers-'))){
     await new Promise(resolve=>{window.releaseSearch=resolve;});
   }
   return originalFetch(resource,...rest);
 };
 """)
 data=json.loads((ROOT/'dist/data/search.json').read_text())['records']
 item=next(r for r in data if r['id'].startswith('qc-trade-') and r['kind']=='Entrepreneur')
 licence=item['id'].removeprefix('qc-trade-')
 for query in (licence,''):
  page.goto(url+'?query=old&province=QC&kind=Entrepreneur#results',wait_until='domcontentloaded')
  page.wait_for_function('typeof window.releaseSearch==="function"')
  page.locator('#query').fill('typing')
  page.locator('#query').fill(query)
  page.evaluate('window.releaseSearch()')
  page.wait_for_selector('#loading',state='hidden',timeout=60000)
  page.wait_for_selector('#results[aria-busy="false"]')
  assert page.locator('#query').input_value()==query
  assert page.locator('#results .record').count()>0
  if query: assert licence in page.locator('#results .record').first.inner_text()
  params=parse_qs(urlsplit(page.url).query,keep_blank_values=True)
  assert params=={'query':[query],'province':['QC'],'kind':['Entrepreneur']},params
  assert urlsplit(page.url).fragment=='results'
  page.reload(wait_until='domcontentloaded')
  page.wait_for_function('typeof window.releaseSearch==="function"')
  assert page.locator('#query').input_value()==query
  page.evaluate('window.releaseSearch()')
  page.wait_for_selector('#results[aria-busy="false"]',timeout=60000)
  assert page.locator('#query').input_value()==query
 page.close()

def check_retry(browser,url,errors):
 page=browser.new_page(viewport={'width':390,'height':844})
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/data/search-*.json',lambda route:route.abort(),times=1)
 page.goto(url)
 page.locator('#more').click()
 page.get_by_role('button',name='Retry search').click()
 page.wait_for_selector('#results[aria-busy="false"] .record')
 assert page.locator('#results .record').count()>0
 page.close()

def check_work_filter(browser,url,errors):
 page=browser.new_page(viewport={'width':390,'height':844})
 page.on('pageerror',lambda e:errors.append(str(e)))
 def ready():
  page.wait_for_selector('#results[aria-busy="false"]',timeout=60000)
 def count():
  return ''.join(c for c in page.inner_text('#result-count') if c.isdigit())
 total=None
 for term,expected in [('Montr%C3%A9al','Montréal'),('Montr%c3%a9al','Montréal'),('Montréal','Montréal'),('Montreal','Montreal')]:
  page.goto(url+'?query='+term+'&province=QC')
  ready()
  assert page.input_value('#query')==expected and page.input_value('#province')=='QC'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if total is None: total=count()
  assert count()==total and int(total)>0
 page.click('#refine summary')
 button=page.locator('#codes button[value="16"]')
 expected=''.join(c for c in button.locator('strong').inner_text() if c.isdigit())
 button.click()
 ready()
 assert count()==expected and page.input_value('#tag')=='16'
 assert parse_qs(urlsplit(page.url).query)['tag']==['16']
 page.reload()
 ready()
 assert button.get_attribute('aria-pressed')=='true' and count()==expected
 assert 'Code 16' in page.inner_text('#active')
 page.click('#refine summary')
 page.locator('#view').click()
 assert page.locator('#result-count:focus').count()==1
 page.locator('#revise').click()
 assert page.locator('#query:focus').count()==1
 page.keyboard.press('Enter')
 assert page.locator('#result-count:focus').count()==1
 button.click()
 ready()
 assert count()==total and page.input_value('#tag')==''
 assert page.input_value('#query')=='Montreal'
 page.select_option('#tag','16')
 ready()
 assert button.get_attribute('aria-pressed')=='true' and count()==expected
 page.close()

def check_licence(browser,url,errors):
 # Select an example from this edition rather than depending on a particular business.
 rows=json.loads((ROOT/'dist/data/search.json').read_text())['records']
 example=next(r for r in rows if r['programs']==['16'] and len(r['name'])<45)
 number=example['id'].removeprefix('qc-trade-')
 for width,height in [(320,760),(390,844),(1366,768)]:
  page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
  page.on('pageerror',lambda e:errors.append(str(e)))
  requests=[]
  page.on('request',lambda r:requests.append(urlsplit(r.url).path))
  page.goto(url)
  page.wait_for_selector('#results[aria-busy="false"]')
  page.fill('#query',number)
  page.wait_for_selector('#results[aria-busy="false"] .record:only-child')
  answer=page.locator('.record .work-summary')
  assert answer.inner_text()=='16 · Electrical work'
  assert answer.bounding_box()['y']+answer.bounding_box()['height']<=height
  assert page.locator('.record h3').inner_text()==example['name']
  assert number in page.inner_text('.record .licence')
  assert 'Retrieved' in page.inner_text('.record .source-date')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && scrollY===0')
  if page.evaluate("Boolean(JSON.parse(document.querySelector('#first-page').textContent).numberFile)"):
   assert len([r for r in requests if '/data/numbers-' in r])==1
   assert not any('/data/search-' in r for r in requests)
  link=page.locator('.record a[href*="query="]').get_attribute('href')
  assert parse_qs(urlsplit(link).query)['query']==[number]
  page.goto(link)
  page.wait_for_selector('#results[aria-busy="false"] .record:only-child')
  assert answer.is_visible() and answer.bounding_box()['y']<height
  page.click('.licence-details summary')
  assert 'Annual payment date (not expiry)' in page.inner_text('.licence-details')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.goto(url+'communities/qc-montreal/')
  assert page.locator('.work-summary').first.is_visible()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.close()
 # If the optional number index fails, standard search must return the same result.
 page=browser.new_page()
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/data/numbers-*.json',lambda r:r.abort())
 page.goto(link)
 page.wait_for_selector('#results[aria-busy="false"] .record:only-child',timeout=60000)
 assert number in page.inner_text('.record .licence')
 page.close()

def main():
 cfg=json.loads((ROOT/'config.json').read_text());name=json.loads((ROOT/'tool.json').read_text())['id'];shots=ROOT/'browser-checks';shots.mkdir(exist_ok=True)
 with tempfile.TemporaryDirectory() as tmp:
  shutil.copytree(ROOT/'dist',Path(tmp)/name);server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
  try:
   with sync_playwright() as p:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}
    browser=p.chromium.launch(**kwargs);page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    requests=[]
    page.on('request',lambda request:requests.append(urlsplit(request.url).path))
    page.goto(f'http://127.0.0.1:{server.server_port}/{name}/');page.wait_for_selector('#loading',state='hidden',timeout=60000);page.wait_for_selector('#results[aria-busy="false"]');assert page.locator('#results .record').count()>0
    page.get_by_role('button',name='Add to shortlist').first.click();page.click('#manage summary');page.get_by_role('button',name='Compare shortlist').click();assert page.locator('#comparison table').count()==1
    assert not any('/data/' in path for path in requests),requests
    assert page.locator('#results .record').count()==cfg['page_size']
    page.click('#more')
    page.wait_for_selector('#results[aria-busy="false"]')
    assert page.locator('#results .record').count()==2*cfg['page_size']
    assert len([path for path in requests if '/data/search-' in path])==1
    assert not any(path.endswith(('/search.json','/latest.json','/records.csv','.gz')) for path in requests)
    postal=next(r['postal'] for r in json.loads((ROOT/'dist/data/search.json').read_text())['records'] if r['postal'])
    page.click('#refine summary')
    page.locator('#reset').click()
    for value in (postal, postal[:3]+' '+postal[3:].lower(),postal[:3]+'-'+postal[3:]):
     page.locator('#query').fill(value)
     page.wait_for_selector('#results[aria-busy="false"]')
     assert page.locator('#results .record').count()>0
     if value==postal: count=page.locator('#result-count').inner_text()
     else: assert page.locator('#result-count').inner_text()==count
    page.locator('#query').fill('no-match-zzzzzzzzz');page.wait_for_selector('#results[aria-busy="false"]');assert '0 matching' in page.locator('#result-count').inner_text()
    page.locator('#presets button').first.click();page.wait_for_selector('#results[aria-busy="false"]');assert page.locator('#results .record').count()>0
    with page.expect_download():page.locator('#export').click()
    page.locator('#query').fill('<img src=x onerror=alert(1)>');assert page.locator('#results img').count()==0
    page.locator('#presets button').first.click();page.wait_for_selector('#results[aria-busy="false"]');page.screenshot(path=str(shots/'desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844});page.locator('#comparison').evaluate('(e)=>e.hidden=true');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.screenshot(path=str(shots/'mobile.png'),full_page=True);check_slow_search(browser,f'http://127.0.0.1:{server.server_port}/{name}/',errors)
    check_retry(browser,f'http://127.0.0.1:{server.server_port}/{name}/',errors)
    check_work_filter(browser,f'http://127.0.0.1:{server.server_port}/{name}/',errors)
    check_licence(browser,f'http://127.0.0.1:{server.server_port}/{name}/',errors)
    assert not errors,errors;browser.close()
   print('Passed browser search, shortlist, comparison, CSV, safe rendering and mobile checks')
  finally:server.shutdown()
if __name__=='__main__':main()
