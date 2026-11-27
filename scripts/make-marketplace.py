"""Marketplace images: the 300 x 300 logo and five 1366 x 768 screenshots.

The screenshots show the packaged visual with the synthetic sample data from
sample/, drawn in the simulated host of make-harness.py (not Power BI
Desktop). Replace them with captures from the real sample report if wanted.
"""
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
import datetime, json, subprocess, sys

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'marketplace'; OUT.mkdir(exist_ok=True)
sys.path.insert(0, str(ROOT / 'scripts'))
import sample_data as SD

# ---- logo ------------------------------------------------------------------
MASK = ['..###..', '..###..', '#######', '#######', '#######', '..###..', '...#...']
S = 4                                   # draw large, then scale down for clean edges
size, cell, gap = 300 * S, 30 * S, 5 * S
logo = Image.new('RGB', (size, size), '#16324F')
draw = ImageDraw.Draw(logo)
span = 7 * cell + 6 * gap
ox, oy = (size - span) // 2, (size - span) // 2
special = {(3, 2): '#F2C811', (5, 3): '#E0475C'}
for r, line in enumerate(MASK):
    for c, ch in enumerate(line):
        if ch != '#': continue
        x, y = ox + c * (cell + gap), oy + r * (cell + gap)
        draw.rounded_rectangle([x, y, x + cell, y + cell], radius=4 * S, fill=special.get((c, r), '#3CCB7F'))
logo.resize((300, 300), Image.LANCZOS).save(OUT / 'logo-300.png', optimize=True)

# ---- screenshots -----------------------------------------------------------
BENCH = ROOT / '.tmp/bench.html'
if not BENCH.exists(): subprocess.run([sys.executable, str(ROOT / 'scripts/make-harness.py')], check=True, stdout=subprocess.DEVNULL)
SCENES = [
    ('screenshot-1-safety-cross', 'Safety cross', 'One box per day of the month, coloured by the worst status of the day. Free.',
     SD.js(SD.incidents(group=False)), 900, 560),
    ('screenshot-2-sqdc-board', 'SQDC board in one visual', 'A letter for every KPI, straight from the group name. SQDC Pro.',
     "T.set('layout','shape','auto');T.set('days','rest','satsun');" + SD.js(SD.sqdc()), 1286, 520),
    ('screenshot-3-year-view', 'The whole year at a glance', 'Every month in the data, side by side. SQDC Pro.',
     "T.set('layout','months','all');" + SD.js(SD.incidents(group=False)), 1286, 600),
    ('screenshot-4-sites', 'Sites or teams side by side', 'One cross per group. Click a day to filter the rest of the report. SQDC Pro.',
     SD.js(SD.incidents(group=True)), 1286, 520),
    ('screenshot-5-target', 'Any daily number against its target', 'On-time delivery against a 95% target, in a colour-blind-safe palette. Letter shape: SQDC Pro.',
     "T.set('layout','shape','D');T.set('rules','goal','high');T.set('rules','band',0.02);T.set('colours','palette','cvd');T.set('days','rest','sun');" + SD.js(SD.daily()), 900, 560),
]
FRAME = '''(a)=>{const [title,sub,w,h]=a;document.body.style.cssText='margin:0;background:#F3F2F1;width:1366px;height:768px;overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif;color:#201F1E';
  for(const old of document.querySelectorAll('.cap,.foot'))old.remove();
  const cap=document.createElement('div');cap.className='cap';cap.style.cssText='position:absolute;left:40px;top:26px;right:40px';
  const h1=document.createElement('div');h1.textContent=title;h1.style.cssText='font-size:30px;font-weight:600;line-height:38px';
  const p=document.createElement('div');p.textContent=sub;p.style.cssText='font-size:17px;line-height:26px;color:#484644';
  cap.appendChild(h1);cap.appendChild(p);document.body.appendChild(cap);
  const foot=document.createElement('div');foot.className='foot';foot.textContent='Safety Cross & SQDC for Power BI · sample data';foot.style.cssText='position:absolute;left:40px;bottom:18px;font-size:13px;color:#605E5C';document.body.appendChild(foot);
  const f=document.getElementById('visualFrame');const top=112,avail=768-top-52;
  f.width=w;f.height=h;f.style.cssText='position:absolute;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.18);border:14px solid #fff;border-radius:4px;left:'+Math.round((1366-w-28)/2)+'px;top:'+Math.round(top+(avail-h-28)/2)+'px';}'''
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--no-sandbox'])
    for name, title, sub, js, w, h in SCENES:
        page = browser.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=1, timezone_id='Europe/Amsterdam')
        page.clock.set_system_time(datetime.datetime(2026, 12, 5, 11, 0, tzinfo=datetime.timezone.utc))
        page.set_content(BENCH.read_text())
        frame = page.locator('#visualFrame').element_handle().content_frame()
        frame.wait_for_function('window.scxTest && window.scxTest.visual')
        page.evaluate(FRAME, [title, sub, w, h])
        frame.evaluate('(()=>{const T=window.scxTest;T.width=%d;T.height=%d;T.set("layout","fontSize",14);%s})()' % (w, h, js))
        page.wait_for_timeout(250)
        errors = frame.evaluate('window.scxTest.errors')
        if errors: raise SystemExit(f'{name}: {errors}')
        page.screenshot(path=str(OUT / f'{name}.png'), clip={'x': 0, 'y': 0, 'width': 1366, 'height': 768})
        page.close()
    browser.close()
for f in sorted(OUT.glob('*.png')):
    im = Image.open(f); print(f.name, im.size, f.stat().st_size // 1024, 'KB')
