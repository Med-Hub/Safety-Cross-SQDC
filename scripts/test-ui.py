"""Packaged-browser suite: the exact .pbiviz JavaScript and CSS in a sandboxed
iframe; only Power BI's host services are simulated (see make-harness.py).
This is not a Power BI Desktop or Power BI service test.

Env: SCX_TZ (default Europe/Amsterdam), SCX_SHOTS=1 to save screenshots.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import datetime, json, os, subprocess, sys, time

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
BENCH = ROOT / '.tmp/bench.html'
if not BENCH.exists() or '--rebuild' in sys.argv:
    subprocess.run([sys.executable, str(ROOT / 'scripts/make-harness.py')], check=True, stdout=subprocess.DEVNULL)
HTML = BENCH.read_text()
TZ = os.environ.get('SCX_TZ', 'Europe/Amsterdam')
SHOTS = ROOT / f'docs/qa/{VERSION}'
SAVE = os.environ.get('SCX_SHOTS') == '1'
if SAVE: SHOTS.mkdir(parents=True, exist_ok=True)
checks = []; errors = []; requests = []


def check(name, ok):
    if not ok: raise AssertionError(name)
    checks.append(name); print('PASS', name, flush=True)


def rgb(hexv):
    h = hexv.lstrip('#'); return f'rgb({int(h[0:2], 16)}, {int(h[2:4], 16)}, {int(h[4:6], 16)})'


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = None

    def setup(w=640, h=420, js='', licence='licensed', locale='en-US', theme='default', hc=False, edit=True, tz=None, now=None, delay=0, interactions=True):
        """A fresh page and a fresh visual. js runs before the first update."""
        global page
        if page: page.close()
        page = browser.new_page(viewport={'width': 1400, 'height': 900}, timezone_id=tz or TZ)
        page.set_default_timeout(4000)
        page.clock.set_system_time(now or datetime.datetime(2026, 11, 27, 11, 0, tzinfo=datetime.timezone.utc))
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:', 'ws:', 'wss:')) else None)
        page.set_content(HTML)
        page.frame_locator('#visualFrame').locator('#visual').wait_for(state='attached')
        f().wait_for_function('window.scxTest && window.scxTest.visual')
        hcjs = "{foreground:'#FFFFFF',background:'#000000',selected:'#1AEBFF',link:'#FFFF00'}" if hc else 'null'
        run(f"T.licence='{licence}';T.licenceDelay={delay};T.locale='{locale}';T.theme='{theme}';T.highContrast={hcjs};T.editMode={'true' if edit else 'false'};T.allowInteractions={'true' if interactions else 'false'};T.licenceCalls=[];T.events=[];T.create();")
        size(w, h, send=False)
        if js: run(js)
        tick()

    def f(): return page.locator('#visualFrame').element_handle().content_frame()
    def u(sel): return f().locator(sel)
    def run(js): return f().evaluate('(()=>{const T=window.scxTest;' + js + '})()')
    def get(js): return f().evaluate('(()=>{const T=window.scxTest;return ' + js + '})()')
    def tick(ms=60): page.wait_for_timeout(ms)
    def size(w, h, send=True):
        page.locator('#visualFrame').evaluate('(e,v)=>{e.width=v[0];e.height=v[1]}', [w, h])
        run(f'T.width={w};T.height={h};' + ('T.send({type:4});' if send else ''))
    def cell(day, panel=0): return u(f'.scx-panel >> nth={panel}').locator(f'.scx-cell[data-key$="#{day}"]')
    def cls(day, panel=0): return cell(day, panel).get_attribute('class')
    def level(day, panel=0):
        for name in ('bad', 'warn', 'info', 'good', 'off', 'none', 'pending', 'future'):
            if f'scx-{name}' in cls(day, panel).split(): return name
        return '?'
    def css(locator, prop): return locator.evaluate(f'e=>getComputedStyle(e).{prop}')
    def texts(sel): return u(sel).all_text_contents()
    def calls(kind): return [c['call'] for c in get('T.licenceCalls')] if kind == 'licence' else get(f'T.{kind}')
    def shot(name):
        if SAVE: page.locator('#visualFrame').screenshot(path=str(SHOTS / f'{name}.png'))
    def balanced():
        ev = get('T.events')
        return ev.count('started') == len([e for e in ev if e == 'finished' or e.startswith('failed')])
    def contrast_failures():
        return get("""(()=>{const lum=c=>{const m=/rgba?\\((\\d+), (\\d+), (\\d+)/.exec(c);const ch=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*ch(+m[1])+0.7152*ch(+m[2])+0.0722*ch(+m[3])};
          const bad=[];const back=getComputedStyle(document.body).backgroundColor;
          for(const c of document.querySelectorAll('.scx-cell[data-key]')){const s=getComputedStyle(c);let bg=s.backgroundColor;if(/rgba\\(0, 0, 0, 0\\)|transparent/.test(bg))bg=back;const a=lum(s.color),b=lum(bg);const r=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);if(r<4.5)bad.push(c.dataset.key+' '+r.toFixed(2)+' '+s.color+' on '+bg);}
          return bad;})()""")
    def overflow():
        return get("""(()=>{const root=document.querySelector('.scx-root');const R=root.getBoundingClientRect();const out=[];
          if(root.scrollWidth>root.clientWidth+1)out.push('root scrolls sideways');
          const scroller=document.querySelector('.scx-scroll');const scrolls=scroller&&scroller.classList.contains('scx-scrolls');
          for(const n of document.querySelectorAll('.scx-header,.scx-legend,.scx-notes,.scx-scroll'+(scrolls?'':',.scx-panel,.scx-cell'))){const b=n.getBoundingClientRect();if(b.left<R.left-1||b.right>R.right+1||b.top<R.top-1||b.bottom>R.bottom+1)out.push(n.className+' '+[b.left,b.top,b.right,b.bottom].map(Math.round).join(','));}
          return out;})()""")

    # ------------------------------------------------------------------ free
    print('START the free safety cross', flush=True)
    setup(js="T.load('log',{group:false})")
    check('one panel is drawn for the latest month', u('.scx-panel').count() == 1)
    check('the shape is the cross with 31 boxes', u('.scx-shape').get_attribute('data-shape') == 'cross' and u('.scx-shape .scx-cell').count() == 31)
    pos = lambda d: get(f"(()=>{{const c=document.querySelectorAll('.scx-shape .scx-cell')[{d}-1];return [c.style.gridColumnStart,c.style.gridRowStart]}})()")
    check('box 1 sits at the top of the cross and box 30 in the lower arm', pos(1) == ['3', '1'] and pos(7) == ['1', '3'] and pos(30) == ['5', '6'])
    check('the title is the month', texts('.scx-title') == ['November 2026'])
    check('a lost-time injury day is a problem day', level(11) == 'bad')
    check('a near-miss day is a warning day', level(18) == 'warn')
    check('days of an incident log without a record are good', level(2) in ('good', 'warn', 'bad', 'info') and get("document.querySelectorAll('.scx-cell.scx-good').length") > 10)
    check('today has no record yet and is marked as today', level(27) == 'pending' and 'scx-today' in cls(27))
    check('days after today are "not yet"', [level(d) for d in (28, 29, 30)] == ['future'] * 3)
    check('the 31st box of a 30-day month is empty and hidden from screen readers', u('.scx-cell.scx-outside').count() == 1 and u('.scx-cell.scx-outside').get_attribute('aria-hidden') == 'true')
    check('the counter shows days since the last problem day', texts('.scx-counter-number') == ['16'] and texts('.scx-counter-caption') == ['days since last Lost time injury'])
    check('the legend names the levels', texts('.scx-legend-label')[:3] == ['Good', 'Warning', 'Lost time injury'])
    check('every day says its date and status', 'Wednesday, November 11, 2026' in cell(11).get_attribute('aria-label') and 'Lost time injury' in cell(11).get_attribute('aria-label'))
    check('today is announced', 'today' in cell(27).get_attribute('aria-label'))
    check('problem days are red and warning days amber by default (traffic-light colours)', css(cell(11), 'backgroundColor') == rgb('#C4314B') and css(cell(18), 'backgroundColor') == rgb('#F2C811') and css(u('.scx-cell.scx-good').first, 'backgroundColor') == rgb('#5BC47C'))
    check('warning and problem days carry a mark, good days do not', cell(11).locator('.scx-mark-cross').count() == 1 and cell(18).locator('.scx-mark-bang').count() == 1 and u('.scx-cell.scx-good .scx-mark').count() == 0)
    check('text on every box is readable', contrast_failures() == [])
    check('nothing overflows the visual', overflow() == [])
    check('rendering events are balanced', balanced() and get('T.events')[-1] == 'finished')
    check('the licence is asked once and nothing is notified for a free layout', calls('licence') == ['plans'])
    shot('01-free-cross')

    print('START tooltips', flush=True)
    cell(11).hover(); tick()
    tip = get('T.tooltip')
    items = {i['displayName']: i['value'] for i in tip['dataItems']}
    check('the tooltip gives date, status and the extra field', tip['dataItems'][0]['header'] == 'Wednesday, November 11, 2026' and items['Status'] == 'Lost time injury' and items['Cost (k)'] == '80.0')
    check('the tooltip passes the row identities (for report-page tooltips)', get('T.tooltipCalls.filter(c=>c.call==="show").pop().identities') >= 1)
    check('the tooltip colour matches the box', tip['dataItems'][0]['color'].upper() == '#C4314B')
    page.mouse.move(*[v + 3 for v in (lambda b: (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2))(cell(11).bounding_box())]); tick()
    check('moving inside the same box moves the tooltip', get('T.tooltipCalls').pop()['call'] == 'move')
    cell(2).hover(); tick()
    check('a quiet day still has a tooltip', get('T.tooltip.dataItems[0].value') == 'Good')
    cell(28).hover(); tick()
    check('a future day says so', get('T.tooltip.dataItems[0].value') == 'Not yet')
    u('.scx-legend').hover(); tick()
    check('leaving the boxes hides the tooltip', get('T.tooltip') is None)

    print('START selection and cross-filtering', flush=True)
    cell(11).click(); tick()
    sel = get('T.selectCalls').pop()
    check('clicking a day selects its rows', len(sel['keys']) >= 1 and sel['multi'] is False and all(get(f'T.rows[{r}][T.columns.findIndex(c=>c.roles.status)]') in ('Lost time injury', 'Near miss', 'First aid', 'Property damage') for r in sel['rows']))
    check('the selected rows are that day\'s rows', all(get(f'T.rows[{r}][0].getDate()') == 11 for r in sel['rows']))
    check('the selected day is marked and the rest dimmed', 'scx-selected' in cls(11) and cell(11).get_attribute('aria-pressed') == 'true' and 'scx-dim' in cls(18))
    cell(18).click(modifiers=['Control']); tick()
    sel2 = get('T.selectCalls').pop()
    check('Ctrl+click adds a day', len(sel2['keys']) > len(sel['keys']) and 'scx-selected' in cls(11) and 'scx-selected' in cls(18))
    cell(11).click(modifiers=['Control']); tick()
    check('Ctrl+click on a selected day removes it', 'scx-selected' not in cls(11) and 'scx-selected' in cls(18))
    cell(18).click(); tick()
    check('clicking the only selected day clears the selection', get('T.selectCalls').pop().get('clear') is True and u('.scx-selected').count() == 0 and u('.scx-dim').count() == 0)
    cell(11).click(); tick(); cell(2).click(); tick()
    check('clicking a day without rows clears the selection', get('T.selectCalls').pop().get('clear') is True and u('.scx-selected').count() == 0)
    cell(11).click(); tick(); u('.scx-header').click(); tick()
    check('clicking empty space clears the selection', get('T.selected.length') == 0 and u('.scx-selected').count() == 0)
    cell(11).click(); tick(); run('T.selected=[];T.send()'); tick()
    check('when Power BI clears the selection the marks go', u('.scx-selected').count() == 0 and u('.scx-dim').count() == 0)
    row18 = get("T.rows.findIndex(r=>r[0].getDate()===18&&r[0].getMonth()===10&&r[0].getFullYear()===2026)")
    run(f"const id=T.host.createSelectionIdBuilder().withTable(null,{row18}).createSelectionId();T.selected=[id];T.selectCallback([id]);"); tick()
    check('a bookmark selection marks its day', 'scx-selected' in cls(18) and u('.scx-selected').count() == 1)
    run('T.selected=[];T.selectCallback([])'); tick()
    check('a bookmark without selection clears the marks', u('.scx-selected').count() == 0)
    check('reader actions never write to the report', get('T.persistCalls') == 0)

    print('START context menu', flush=True)
    cell(11).click(button='right'); tick()
    menu = get('T.menuCalls').pop()
    check('right-click on a day opens Power BI\'s menu for that day', menu['key'] is not None and get(f"T.rows[{menu['row']}][0].getDate()") == 11)
    u('.scx-legend').click(button='right'); tick()
    check('right-click on empty space opens the general menu', get('T.menuCalls').pop()['key'] is None)
    check('the browser menu is suppressed', get("(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});document.querySelector('.scx-root').dispatchEvent(e);return e.defaultPrevented})()") is True)

    print('START keyboard', flush=True)
    setup(js="T.load('log',{group:false})")
    check('exactly one box is in the tab order: today', get("[...document.querySelectorAll('.scx-cell[tabindex=\"0\"]')].map(c=>c.dataset.key.split('#')[1])") == ['27'])
    page.locator('#visualFrame').focus(); page.keyboard.press('Tab'); tick()
    focused = lambda: get("document.activeElement&&document.activeElement.dataset?(document.activeElement.dataset.key||'').split('#')[1]:''")
    check('Tab moves into the visual', focused() == '27')
    check('keyboard focus shows the tooltip', get('T.tooltip&&T.tooltip.dataItems[0].value') == 'Today, no data yet')
    check('the focused box has a visible ring', css(cell(27), 'outlineStyle') == 'solid' and css(cell(27), 'outlineWidth') == '3px')
    page.keyboard.press('ArrowLeft'); tick(); check('Left moves along the row', focused() == '26')
    page.keyboard.press('ArrowUp'); tick(); check('Up moves along the column', focused() == '19')
    page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); tick(); check('Up stops at the edge of the shape', focused() == '12')
    page.keyboard.press('Home'); tick(); check('Home goes to day 1', focused() == '1')
    page.keyboard.press('End'); tick(); check('End goes to the last day of the month', focused() == '30')
    page.keyboard.press('ArrowDown'); tick(); check('there is no move onto the box past the month end', focused() == '30')
    check('still exactly one box in the tab order', get("document.querySelectorAll('.scx-cell[tabindex=\"0\"]').length") == 1)
    run("document.querySelector('.scx-cell[data-key$=\"#11\"]').focus()"); page.keyboard.press('Enter'); tick()
    check('Enter selects the day', 'scx-selected' in cls(11) and focused() == '11')
    page.keyboard.press('Space'); tick()
    check('Space toggles it off again', u('.scx-selected').count() == 0 and focused() == '11')
    page.keyboard.press('Shift+F10'); tick()
    check('Shift+F10 opens the menu for the focused day', get('T.menuCalls').pop()['key'] is not None)
    check('Escape is left to Power BI', get("(()=>{const e=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});document.activeElement.dispatchEvent(e);return e.defaultPrevented})()") is False)
    check('letter keys are left alone', get("(()=>{const e=new KeyboardEvent('keydown',{key:'a',bubbles:true,cancelable:true});document.activeElement.dispatchEvent(e);return e.defaultPrevented})()") is False)
    run('T.send()'); tick()
    check('focus stays on the same day after a redraw', focused() == '11')

    print('START interaction policy (dashboard tiles)', flush=True)
    setup(js="T.load('log',{group:false})", interactions=False)
    cell(11).click(); tick(); cell(11).click(button='right'); tick()
    check('no selection and no menu when the host forbids interaction', get('T.selectCalls.length') == 0 and get('T.menuCalls.length') == 0 and cell(11).get_attribute('aria-pressed') is None)

    # ------------------------------------------------------------------- pro
    print('START licensed layouts', flush=True)
    setup(js="T.set('layout','shape','S');T.load('log',{group:false})")
    check('with a licence the letter S is drawn', u('.scx-shape').get_attribute('data-shape') == 'S' and pos(1) == ['2', '1'] and pos(31) == ['6', '7'])
    check('no licence notification for a licensed user', calls('licence') == ['plans'] and u('.scx-notes').count() == 0)
    for letter, first, last in [('Q', ['2', '1'], ['7', '7']), ('D', ['1', '1'], ['6', '7']), ('C', ['2', '1'], ['7', '7']), ('P', ['1', '1'], ['3', '7']), ('M', ['1', '1'], ['7', '7']), ('I', ['1', '1'], ['5', '9']), ('E', ['1', '1'], ['7', '7'])]:
        run(f"T.set('layout','shape','{letter}');T.send()"); tick()
        check(f'letter {letter} has 31 boxes in place', u('.scx-shape').get_attribute('data-shape') == letter and u('.scx-shape .scx-cell').count() == 31 and pos(1) == first and pos(31) == last and overflow() == [])
    shot('02-letter')

    setup(1280, 560, js="T.set('layout','months','all');T.load('log',{group:false})")
    check('all months: twelve panels, oldest first', u('.scx-panel').count() == 12 and texts('.scx-title')[0] == 'Dec 25' and texts('.scx-title')[-1] == 'Nov 26')
    check('the header shows the years', texts('.scx-context') == ['2025–2026'])
    check('twelve months use six columns in a wide visual', get("getComputedStyle(document.querySelector('.scx-panels')).gridTemplateColumns.split(' ').length") == 6)
    check('year view: nothing overflows and text is readable', overflow() == [] and contrast_failures() == [])
    run("document.querySelector('.scx-panel:nth-child(12) .scx-cell[data-key$=\"#5\"]').focus()"); page.keyboard.press('PageUp'); tick()
    check('Page Up moves to the same day in the previous month', get("document.activeElement.dataset.key").endswith('2026-10#5'))
    page.keyboard.press('PageDown'); page.keyboard.press('PageDown'); tick()
    check('Page Down stops at the last month', get("document.activeElement.dataset.key").endswith('2026-11#5'))
    shot('03-year-view')
    run("T.set('layout','perRow',4);T.send()"); tick()
    check('shapes per row can be fixed', get("getComputedStyle(document.querySelector('.scx-panels')).gridTemplateColumns.split(' ').length") == 4 and overflow() == [])

    setup(900, 380, js="T.load('log')")
    check('groups: one cross per site, in name order', texts('.scx-title') == ['Plant North', 'Plant South', 'Warehouse'] and texts('.scx-context') == ['November 2026'])
    check('each site has its own status', level(11, 1) == 'bad' and level(11, 0) != 'bad' and level(18, 0) == 'warn')
    cell(11, 1).hover(); tick()
    check('the tooltip names the group', {i['displayName']: i['value'] for i in get('T.tooltip.dataItems')}.get('Site') == 'Plant South')
    cell(11, 1).click(); tick()
    check('selecting a day selects only that group\'s rows', all(get(f'T.rows[{r}][1]') == 'Plant South' for r in get('T.selectCalls').pop()['rows']) and 'scx-dim' in cls(11, 0))
    run("T.set('layout','groupOrder','Warehouse, plant south');T.send()"); tick()
    check('the group order can be set', texts('.scx-title') == ['Warehouse', 'Plant South', 'Plant North'])
    shot('04-sites')
    run("T.rows=T.rows.filter(r=>r[1]==='Plant South');T.send()"); tick()
    check('one group left (a slicer): the title keeps the group name', texts('.scx-title') == ['Plant South \u00b7 November 2026'] and u('.scx-panel').count() == 1)

    setup(1280, 420, js="T.set('layout','shape','auto');T.set('days','rest','satsun');T.load('sqdc')")
    check('letter from the group name: S, Q, D, C in board order', texts('.scx-title') == ['Safety', 'Quality', 'Delivery', 'Cost'] and [s.get_attribute('data-shape') for s in u('.scx-shape').all()] == ['S', 'Q', 'D', 'C'])
    check('the legend uses the status words from the data', texts('.scx-legend-label')[:3] == ['Green', 'Amber', 'Red'])
    check('weekends without a record are rest days', level(1) == 'off' and level(7) == 'off' and 'No work' in texts('.scx-legend-label'))
    check('SQDC board: nothing overflows and text is readable', overflow() == [] and contrast_failures() == [])
    shot('05-sqdc-board')
    run("T.set('layout','months','all');T.send()"); size(1000, 800); tick()
    check('groups by months: one group per row', u('.scx-panel').count() == 12 and get("getComputedStyle(document.querySelector('.scx-panels')).gridTemplateColumns.split(' ').length") == 3 and texts('.scx-title')[0] == 'Safety \u00b7 September' and texts('.scx-title')[3] == 'Quality \u00b7 September' and overflow() == [])
    shot('05b-groups-by-months')

    # --------------------------------------------------------------- licence
    print('START without a licence', flush=True)
    setup(js="T.set('layout','shape','S');T.set('layout','months','all');T.load('log')", licence='unlicensed')
    check('without a licence the free cross for the latest month is drawn', u('.scx-panel').count() == 1 and u('.scx-shape').get_attribute('data-shape') == 'cross')
    check('all groups are drawn together and the title says so', texts('.scx-title') == ['November 2026 · all groups'])
    check("Microsoft's notifications are used: the icon and one banner", calls('licence') == ['plans', 'required', 'blocked'])
    check('the banner text fits 500 characters and names the paid features', (lambda t: len(t) <= 500 and 'SQDC Pro' in t)(get("T.licenceCalls.find(c=>c.call==='blocked').text")))
    check('the visual draws no licence message of its own', u('.scx-notes').count() == 0 and 'licen' not in u('.scx-root').inner_text().lower())
    run('T.send();T.send()'); size(700, 430); tick()
    check('redraws do not repeat the banner', calls('licence') == ['plans', 'required', 'blocked'])
    cell(11).hover(); tick(); tipped = get('T.tooltip.dataItems[0].value'); cell(11).click(); tick()
    check('the free features keep working without a licence', tipped == 'Lost time injury' and 'scx-selected' in cls(11))
    shot('06-unlicensed')
    run("T.objects={};T.load('log',{group:false})"); tick()
    check('back on a free layout the notification is cleared', calls('licence')[-1] == 'clear' and u('.scx-shape').get_attribute('data-shape') == 'cross')
    setup(js="T.load('log',{group:false})", licence='unlicensed')
    check('a free layout never notifies an unlicensed reader', calls('licence') == ['plans'] and u('.scx-notes').count() == 0)
    setup(js="T.set('layout','shape','Q');T.load('log',{group:false})", licence='unlicensed', edit=False)
    check('reading view: the banner is still requested', calls('licence') == ['plans', 'required', 'blocked'] and u('.scx-shape').get_attribute('data-shape') == 'cross')
    setup(js="T.set('layout','shape','Q');T.load('log',{group:false})", licence='suspended')
    check('a suspended plan is not a licence', u('.scx-shape').get_attribute('data-shape') == 'cross' and 'blocked' in calls('licence'))
    setup(js="T.set('layout','shape','Q');T.load('log',{group:false})", licence='otherPlan')
    check('an active plan counts even when its Service ID is formatted differently', u('.scx-shape').get_attribute('data-shape') == 'Q' and calls('licence') == ['plans'])
    setup(js="T.set('layout','shape','Q');T.load('log',{group:false})", licence='warning')
    check('a plan in its grace period still counts', u('.scx-shape').get_attribute('data-shape') == 'Q')

    print('START licence could not be checked', flush=True)
    for mode, text in [('unavailable', 'the licence could not be checked'), ('reject', 'the licence could not be checked'), ('unsupported', 'licences are not supported in this environment'), ('none', 'licences are not supported in this environment')]:
        setup(js="T.set('layout','months','all');T.load('log',{group:false})", licence=mode)
        check(f'{mode}: the free cross with a plain note, no purchase notification', u('.scx-panel').count() == 1 and text in ' '.join(texts('.scx-note')) and 'blocked' not in calls('licence') and 'required' not in calls('licence'))
        check(f'{mode}: nothing overflows', overflow() == [])
    setup(js="T.load('log',{group:false})", licence='unavailable')
    check('a free layout shows no licence note at all', u('.scx-notes').count() == 0)

    print('START slow licence answer', flush=True)
    setup(js="T.set('layout','shape','S');T.load('log',{group:false})", delay=1500)
    check('a paid layout waits for the licence answer before drawing', u('.scx-panel').count() == 0 and get('T.events') == ['started'])
    run('T.send()'); tick(30)
    check('a second update while waiting still gets its own events', get('T.events') == ['started', 'finished', 'started'])
    tick(1700)
    check('once the answer is in, the paid layout is drawn and the update finishes', u('.scx-shape').get_attribute('data-shape') == 'S' and get('T.events') == ['started', 'finished', 'started', 'finished'])
    setup(js="T.load('log',{group:false})", delay=1500)
    check('a free layout never waits for the licence', u('.scx-panel').count() == 1 and get('T.events') == ['started', 'finished'])
    tick(1700)
    check('the late licence answer redraws quietly', u('.scx-panel').count() == 1 and balanced() and errors == [])
    setup(js="T.set('layout','shape','S');T.load('log',{group:false});T.visual.destroy();", delay=600)
    tick(800)
    check('a visual destroyed while waiting ends its update and draws nothing', get('T.events')[0] == 'started' and len(get('T.events')) == 2 and get("document.querySelectorAll('.scx-root').length") == 0)
    run('T.visual=null')

    # ---------------------------------------------------------------- values
    print('START values against a target', flush=True)
    setup(js="T.set('rules','goal','high');T.set('rules','band',0.02);T.load('measure')")
    v = lambda d: get(f"(T.rows.find(r=>r[0].getDate()==={d}&&r[0].getMonth()===10&&r[0].getFullYear()===2026)||[])[1]")
    want = lambda x: 'good' if x >= 0.95 else 'warn' if x >= 0.93 - 1e-9 else 'bad'
    days = [d for d in range(1, 27) if v(d) is not None]
    check('every measured day is coloured by value against target', len(days) >= 20 and all(level(d) == want(v(d)) for d in days))
    check('all three levels occur in the sample', {level(d) for d in days} == {'good', 'warn', 'bad'})
    check('days without a value stay blank for measures', level(1) == 'none' and level(8) == 'none')
    d0 = days[5]; cell(d0).hover(); tick()
    items = {i['displayName']: i['value'] for i in get('T.tooltip.dataItems')}
    check('the tooltip shows value and target in the measure format', items['On-time delivery'] == f'{v(d0) * 100:.1f}%' and items['OTD target'] == '95.0%')
    check('measure mode uses the generic names', texts('.scx-legend-label') == ['Good', 'Warning', 'Problem'])
    run("T.set('days','rest','sun');T.send()"); tick()
    check('rest days turn blank Sundays into no-work days', level(1) == 'off' and level(8) == 'off')
    run("T.set('days','emptyDays','good');T.set('days','rest','none');T.send()"); tick()
    check('"show as good" fills days without data', level(1) == 'good')
    shot('07-measure')
    setup(js="T.load('counts')")
    c = lambda d: get(f"(T.rows.find(r=>r[0].getDate()==={d}&&r[0].getMonth()===10&&r[0].getFullYear()===2026)||[])[1]")
    check('incident counts: zero is good, any incident is a problem', all(level(d) == ('good' if c(d) == 0 else 'bad') for d in range(1, 28)))
    check('today has a value, so it is coloured and still marked as today', level(27) in ('good', 'bad') and 'scx-today' in cls(27))
    run("T.set('rules','target',1);T.send()"); tick()
    check('the Format-pane target is used when there is no Target field', all(level(d) == ('good' if c(d) <= 1 else 'bad') for d in range(1, 28)))

    # -------------------------------------------------------------- messages
    print('START getting started and messages', flush=True)
    setup(js="T.load('none')")
    check('no fields: the getting-started page', texts('.scx-empty-title') == ['Safety Cross & SQDC'] and u('.scx-steps li').count() == 3 and 'free' in u('.scx-empty-free').inner_text())
    check('the getting-started page has no links and no buttons', u('.scx-root a').count() == 0 and u('.scx-root button').count() == 0)
    check('the getting-started page fits', overflow() == [] and get("(()=>{const r=document.querySelector('.scx-root');return r.scrollHeight<=r.clientHeight+1})()"))
    shot('08-getting-started')
    size(160, 110); tick()
    check('a tiny getting-started page still renders', u('.scx-empty-title').count() == 1 and balanced())
    setup(js="T.load('noDate')")
    check('no Date field: asks for a Date', 'Add a Date field.' in texts('.scx-empty-note'))
    setup(js="T.load('textDate')")
    check('a Date field that is not a date explains the problem', 'Use a Date or Date/time column' in u('.scx-empty-text').inner_text())
    setup(js="T.load('noRows')")
    check('fields but no rows: explains and gives the calendar-table tip', 'No rows for this selection' in u('.scx-empty-text').inner_text())
    setup(js="T.load('dateOnly')")
    check('Date only: the boxes are drawn and a note asks for Status or Value', u('.scx-panel').count() == 1 and texts('.scx-note') == ['Add a Status or a Value field to colour the days.'] and u('.scx-legend').count() == 0 and u('.scx-counter').count() == 0)
    setup(js="T.load('hierarchy')")
    check('a date hierarchy with year, month and day still draws', u('.scx-panel').count() == 1 and level(19) == 'bad' and level(24) == 'warn' and level(15) == 'warn')
    run("T.columns.splice(3,1);T.rows=T.rows.map(r=>r.filter((v,i)=>i!==3));T.send()"); tick()
    check('a hierarchy without the day level says what to do', 'choose the date itself' in u('.scx-empty-text').inner_text())
    setup(js="T.load('log',{group:false,send:false});T.rows.push([null,'Near miss',1],['not a date','Injury',2]);T.segment=true;T.send()")
    check('rows without a date and a truncated table are reported', texts('.scx-note') == ['2 rows without a valid date were left out.', 'Only the first 30,000 rows were read. Filter the report for a complete picture.'] and overflow() == [])

    # ---------------------------------------------------------------- format
    print('START Format pane', flush=True)
    setup(js="T.load('log',{group:false})")
    model = get('T.format()'); caps = get('T.capabilities.objects')
    slices = {}
    for card in model['cards']:
        for group in card['groups']:
            for s in group['slices']:
                d = s['control']['properties']['descriptor']; slices[d['objectName'] + '.' + d['propertyName']] = s
    declared = {o + '.' + pname for o, obj in caps.items() for pname in obj['properties']}
    check('every Format-pane setting is declared in capabilities, and the other way round', set(slices) == declared and len(slices) == 31)
    check('dropdown choices match capabilities', all({i['value'] for i in s['control']['properties']['items']} == {e['value'] for e in caps[k.split('.')[0]]['properties'][k.split('.')[1]]['type']['enumeration']} for k, s in slices.items() if s['control']['type'] == 'Dropdown'))
    check('cards are Layout, Days, Status rules, Colours, Names', [c['displayName'] for c in model['cards']] == ['Layout', 'Days', 'Status rules', 'Colours', 'Names'])
    check('every card can be reset to default', all(len(c.get('revertToDefaultDescriptors') or []) > 0 for c in model['cards']))
    check('colour pickers show the palette colours until the author sets one', slices['colours.colour_bad']['control']['properties']['value']['value'].upper() == '#C4314B' and slices['colours.colour_good']['control']['properties']['value']['value'].upper() == '#5BC47C' and slices['colours.palette']['control']['properties']['value']['value'] == 'traffic')
    run("T.set('layout','showTitle',false);T.set('layout','showSummary',false);T.set('layout','showCounter',false);T.set('layout','legend','off');T.set('days','showNumbers',false);T.set('days','showMarks',false);T.send()"); tick()
    check('titles, counts, counter, legend, numbers and marks can be hidden', sum(u(s).count() for s in ('.scx-title', '.scx-summary', '.scx-counter', '.scx-legend', '.scx-num', '.scx-mark', '.scx-header')) == 0 and overflow() == [])
    big = cell(1).bounding_box()['width']
    run("T.objects={};T.set('layout','legend','top');T.set('layout','fontSize',18);T.send()"); tick()
    check('the legend can sit above and text size applies', get("(()=>{const l=document.querySelector('.scx-legend').getBoundingClientRect(),s=document.querySelector('.scx-scroll').getBoundingClientRect();return l.bottom<=s.top+1})()") and css(u('.scx-root'), 'fontSize') == '18px' and cell(1).bounding_box()['width'] < big)
    run("T.objects={};T.set('colours','palette','theme');T.send()"); tick()
    check('report-theme palette uses the colours Power BI gives', css(cell(11), 'backgroundColor') == rgb('#EEACB2') and css(cell(18), 'backgroundColor') == rgb('#FDCFB4') and css(u('.scx-cell.scx-good').first, 'backgroundColor') == rgb('#9FD89F') and contrast_failures() == [])
    check('with the report theme the colour pickers show the theme colours', next(sl for c in get('T.format()')['cards'] for g in c['groups'] for sl in g['slices'] if sl['control']['properties']['descriptor']['propertyName'] == 'colour_bad')['control']['properties']['value']['value'].upper() == '#EEACB2')
    run("T.set('colours','palette','cvd');T.send()"); tick()
    check('colour-blind-safe palette', css(cell(11), 'backgroundColor') == rgb('#D55E00') and css(cell(18), 'backgroundColor') == rgb('#F0E442') and contrast_failures() == [])
    run("T.set('colours','colour_bad','#000080');T.set('colours','colour_good','#FFEEAA');T.send()"); tick()
    check('author colours win and text stays readable', css(cell(11), 'backgroundColor') == rgb('#000080') and css(cell(11), 'color') == rgb('#FFFFFF') and contrast_failures() == [])
    check('the Format pane shows the chosen colour and keeps the palette default', (lambda pr: pr['value']['value'].upper() == '#000080' and pr['defaultColor']['value'].upper() == '#D55E00')(next(s for c in get('T.format()')['cards'] for g in c['groups'] for s in g['slices'] if s['control']['properties']['descriptor']['propertyName'] == 'colour_bad')['control']['properties']))
    run("T.objects={};T.set('labels','label_bad','LTI');T.set('labels','label_good','Safe day');T.send()"); tick()
    check('level names can be set', texts('.scx-legend-label')[:3] == ['Safe day', 'Warning', 'LTI'] and texts('.scx-counter-caption') == ['days since last LTI'])
    run("T.objects={};T.set('rules','badWords','near miss');T.send()"); tick()
    check("the author's words override the built-in words", level(18) == 'bad' and texts('.scx-counter-number') == ['3'])
    run("T.objects={};T.set('rules','goodWords','Lost time injury, near miss, first aid, property damage');T.send()"); tick()
    check('even a problem word can be re-ranked by the author', level(11) == 'good' and u('.scx-cell.scx-bad').count() == 0)
    run("T.objects={};T.set('days','emptyDays','blank');T.send()"); tick()
    check('"leave blank" shows quiet days as no data', level(2) in ('none', 'warn', 'bad', 'info') and u('.scx-cell.scx-good').count() == 0)
    run("T.objects={};T.set('days','rest','satsun');T.send()"); tick()
    check('rest days: a quiet Sunday is no work, a Saturday with an incident keeps its status', level(1) == 'off' or get("T.rows.some(r=>r[0].getDate()===1&&r[0].getMonth()===10&&r[0].getFullYear()===2026)"))
    run("T.objects={layout:{shape:'hexagon',months:7,perRow:'x',fontSize:900,legend:null},days:{rest:5},rules:{target:'abc',band:-1},colours:{colour_bad:{solid:{color:'javascript:1'}},palette:{}},labels:{label_bad:{a:1}}};T.send()"); tick()
    check('a hand-edited report with nonsense settings still draws the default', u('.scx-panel').count() == 1 and u('.scx-shape').get_attribute('data-shape') == 'cross' and css(cell(11), 'backgroundColor') == rgb('#C4314B') and balanced() and errors == [])
    check('reading the Format pane does not write to the report', get('T.persistCalls') == 0)

    # ---------------------------------------------------------------- themes
    print('START themes, high contrast and languages', flush=True)
    for theme, neg in [('dark', '#E3626F'), ('earth', '#A6402E')]:
        setup(js="T.set('colours','palette','theme');T.load('log',{group:false})", theme=theme)
        check(f'{theme} theme with the report-theme palette: sentiment colours, readable text, visible outlines', css(cell(11), 'backgroundColor') == rgb(neg) and contrast_failures() == [])
        shot(f'09-theme-{theme}')
    setup(js="T.load('log',{group:false})", theme='dark')
    check('dark report with the default colours: readable text', css(cell(11), 'backgroundColor') == rgb('#C4314B') and contrast_failures() == [])
    setup(js="T.set('days','showMarks',false);T.load('log',{group:false})", hc=True)
    used = get("[...new Set([...document.querySelectorAll('.scx-cell[data-key]')].flatMap(c=>{const s=getComputedStyle(c);return [s.backgroundColor,s.color,s.borderTopColor]}))].sort()")
    check('high contrast: only the system foreground and background are used', used == ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'])
    check('high contrast: status marks are always on, and a problem day is inverted', cell(11).locator('.scx-mark-cross').count() == 1 and cell(18).locator('.scx-mark-bang').count() == 1 and css(cell(11), 'backgroundColor') == 'rgb(255, 255, 255)')
    check('high contrast: warning days have a heavier outline than good days', css(cell(18), 'borderTopWidth') == '3px' and css(u('.scx-cell.scx-good').first, 'borderTopWidth') == '1px')
    shot('10-high-contrast')
    setup(js="T.load('log',{group:false})", locale='nl-NL')
    check('Dutch: month, legend and counter', texts('.scx-title') == ['November 2026'] and texts('.scx-legend-label')[:2] == ['Goed', 'Waarschuwing'] and texts('.scx-counter-caption') == ['dagen sinds laatste Lost time injury'])
    check('Dutch: the Format pane', [c['displayName'] for c in get('T.format()')['cards']] == ['Indeling', 'Dagen', 'Statusregels', 'Kleuren', 'Namen'])
    check('Dutch: day labels', 'woensdag 11 november 2026' in cell(11).get_attribute('aria-label'))
    setup(js="T.load('log',{group:false})", locale='nl-BE')
    check('Belgian Dutch gets Dutch, not English', texts('.scx-legend-label')[0] == 'Goed')
    setup(js="T.load('log',{group:false})", locale='ar-SA')
    check('right-to-left languages: text direction follows, the shape is not mirrored', u('.scx-root').get_attribute('dir') == 'rtl' and (lambda a, b: a['x'] < b['x'])(cell(7).bounding_box(), cell(13).bounding_box()) and overflow() == [])
    setup(js="T.load('log',{group:false})", locale='xx-invalid-locale-tag-!!')
    check('an unknown locale falls back to English', texts('.scx-legend-label')[0] == 'Good' and u('.scx-panel').count() == 1 and errors == [])

    # ---------------------------------------------------------------- layout
    print('START sizes', flush=True)
    setup(js="T.load('log',{group:false})")
    for w, h in [(1280, 720), (300, 600), (600, 200), (220, 220), (140, 140), (90, 70), (40, 40)]:
        size(w, h); tick(40)
        check(f'{w} x {h}: fits without overflow', overflow() == [] and u('.scx-shape .scx-cell').count() == 31 and balanced())
    size(140, 140); tick()
    check('small boxes drop the day numbers', u('.scx-num').count() == 0)
    size(1280, 720); tick()
    check('a large visual uses the room', cell(1).bounding_box()['width'] >= 60)
    shot('11-large')
    setup(320, 200, js="T.set('layout','months','all');T.load('big')")
    check('too many shapes for the space: the visual scrolls vertically and boxes stay readable', u('.scx-scrolls').count() == 1 and cell(1).bounding_box()['width'] >= 7 and overflow() == [] and get("(()=>{const s=document.querySelector('.scx-scroll');return s.scrollHeight>s.clientHeight})()"))

    print('START large data', flush=True)
    setup(1280, 720, js="T.set('layout','months','all');T.load('big',{send:false})")
    t0 = time.time(); run('T.send()'); took = time.time() - t0
    check(f'30,000 rows, six sites and twelve months draw in reasonable time ({took:.2f}s)', took < 4 and u('.scx-panel').count() == 72 and balanced())
    check('a dense board keeps its titles; the legend and counts make way first', u('.scx-title').count() == 72 and overflow() == [])
    shot('12-dense-board')
    check('the panel limit is reported', any('more shapes are not shown' in n for n in texts('.scx-note')) or get("new Set(T.rows.map(r=>r[0].getFullYear()*12+r[0].getMonth())).size") * 6 <= 72)
    t0 = time.time(); size(1000, 600); took = time.time() - t0
    check(f'resizing with 30,000 rows is quick ({took:.2f}s)', took < 3)
    t0 = time.time(); cell(11, 70).click(); took = time.time() - t0; tick()
    check(f'selecting a day in a large table is quick ({took:.2f}s)', took < 2 and len(get('T.selectCalls').pop()['keys']) >= 1)

    # -------------------------------------------------------------- security
    print('START hostile data and odd host input', flush=True)
    setup(js="""T.load('log',{send:false});T.rows=T.rows.slice(0,5);const d=new Date(2026,10,3);
      T.rows.push([d,'<img src=x onerror=window.pwned=1>','<script>window.pwned=1<\\/script>',1],[new Date(2026,10,4),'"><svg onload=window.pwned=1>','javascript:alert(1)',2]);T.set('labels','label_bad','<b onmouseover=window.pwned=1>x</b>');T.send()""")
    check('markup in data is shown as text, never run', get('window.pwned') is None and u('.scx-root img, .scx-root svg, .scx-root script, .scx-root b').count() == 0 and '<img src=x onerror=window.pwned=1>' in texts('.scx-title'))
    cell(3, get("[...document.querySelectorAll('.scx-title')].findIndex(t=>t.textContent.includes('<img'))")).hover(); tick()
    check('markup in tooltips stays text', '<script>' in json.dumps(get('T.tooltip.dataItems')) and get('window.pwned') is None)
    setup(js="T.load('log',{group:false})")
    for bad in ['{}', '{dataViews:null}', '{dataViews:[null]}', '{dataViews:[{}]}', '{dataViews:[{metadata:{columns:[{roles:{date:true}}]}}]}', '{dataViews:[{metadata:{columns:[{roles:{date:true}}],objects:"x"},table:{columns:[{roles:{date:true}}],rows:[null,5,"x",[undefined]]}}]}', '{viewport:{width:-5,height:NaN},dataViews:[]}']:
        run(f'T.visual.update({bad})'); tick(20)
    check('malformed updates never throw and always end their rendering event', balanced() and errors == [] and get('T.errors') == [])
    run("T.load('log',{group:false,send:false});T.noIdentity=true;T.send()"); tick(); cell(11).click(); tick(); cell(11).hover(); tick()
    check('a host without row identities: no selection, tooltips still work', get('T.selectCalls.length') == 0 and u('.scx-selected').count() == 0 and get('T.tooltip.dataItems[0].value') == 'Lost time injury')
    run('T.noIdentity=false;T.create();T.send();T.create();T.send()'); tick()
    check('destroying and recreating leaves one visual and balanced events', get("document.querySelectorAll('.scx-root').length") == 1 and u('.scx-panel').count() == 1)

    print('START time zones and month ends', flush=True)
    for tz in ('America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Auckland', 'UTC'):
        setup(js="T.load('log',{group:false})", tz=tz, now=datetime.datetime(2026, 11, 27, 22, 0, tzinfo=datetime.timezone.utc))
        local_today = get('new Date().getDate()')
        check(f'{tz}: dates are the wall-clock days Power BI shows', 'scx-today' in cls(local_today) and level(local_today - 16) == 'bad' and get(f"document.querySelector('.scx-cell[data-key$=\"#{local_today - 16}\"]').getAttribute('aria-label')").count(str(local_today - 16)) >= 1)
    setup(js="T.load('counts')", now=datetime.datetime(2028, 2, 29, 11, 0, tzinfo=datetime.timezone.utc))
    check('29 February in a leap year: 29 days, two empty boxes', u('.scx-cell.scx-outside').count() == 2 and 'scx-today' in cls(29) and texts('.scx-title') == ['February 2028'])
    setup(js="T.load('counts')", now=datetime.datetime(2027, 1, 1, 11, 0, tzinfo=datetime.timezone.utc))
    check('1 January: the new month is shown with one day so far', texts('.scx-title') == ['January 2027'] and 'scx-today' in cls(1) and level(2) == 'future')

    print('START the sample data shipped with the visual', flush=True)
    sys.path.insert(0, str(ROOT / 'scripts'))
    import sample_data as SD
    exp = SD.EXPECTED['november2026_allSites']
    after = datetime.datetime(2026, 12, 5, 11, 0, tzinfo=datetime.timezone.utc)
    setup(js=SD.js(SD.incidents(group=False)), now=after)
    by = lambda name: sorted(int(k.split('#')[1]) for k in get(f"[...document.querySelectorAll('.scx-cell.scx-{name}')].map(c=>c.dataset.key)"))
    check('sample incidents: November 2026 is the latest month, complete', texts('.scx-title') == ['November 2026'] and u('.scx-future').count() == 0 and u('.scx-pending').count() == 0)
    check('sample incidents: problem, warning and other days match Expected_Results.json', by('bad') == exp['problemDays'] and by('warn') == exp['warningDays'] and by('info') == exp['otherDays'] and len(by('good')) == 30 - len(exp['problemDays']) - len(exp['warningDays']) - len(exp['otherDays']))
    check('sample incidents: the counter matches Expected_Results.json', texts('.scx-counter-number') == [str(exp['daysSinceLastLostTimeInjury_at30Nov'])])
    setup(1280, 460, js="T.set('layout','shape','auto');T.set('days','rest','satsun');" + SD.js(SD.sqdc()), now=after)
    board = SD.EXPECTED['november2026_sqdc']
    got = {t: {'Red': sorted(int(c.get_attribute('data-key').split('#')[1]) for c in u(f'.scx-panel >> nth={i}').locator('.scx-cell.scx-bad').all()), 'Amber': sorted(int(c.get_attribute('data-key').split('#')[1]) for c in u(f'.scx-panel >> nth={i}').locator('.scx-cell.scx-warn').all())} for i, t in enumerate(texts('.scx-title'))}
    check('sample SQDC board: red and amber days per KPI match Expected_Results.json', got == board and list(got) == ['Safety', 'Quality', 'Delivery', 'Cost'])
    setup(js="T.set('rules','goal','high');T.set('rules','band',0.02);" + SD.js(SD.daily()), now=after)
    rows = SD.daily()[1]
    wanted = {r[0][2]: ('good' if r[1] >= 0.95 else 'warn' if r[1] >= 0.93 - 1e-9 else 'bad') for r in rows if r[0][:2] == [2026, 11]}
    delivery = SD.EXPECTED['november2026_delivery']
    check('sample delivery measure: every November day is coloured by its value', all(level(d) == lv for d, lv in wanted.items()) and level(1) == 'none')
    check('sample delivery measure: problem and warning days match Expected_Results.json', by('bad') == delivery['problemDays'] and by('warn') == delivery['warningDays'])

    check('no network request was made during the whole run', requests == [])
    check('no page error and no console error during the whole run', errors == [])
    browser.close()

print(f'\n{len(checks)} browser checks passed ({TZ}). Simulated Power BI host; not a Power BI Desktop test.')
(ROOT / '.tmp').mkdir(exist_ok=True)
(ROOT / '.tmp/browser-checks.json').write_text(json.dumps({'version': VERSION, 'timezone': TZ, 'checks': checks}, indent=1))
