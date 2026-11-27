"""Browser preview and test bench for the packaged visual.

Reads the real .pbiviz from dist/, takes its JavaScript and CSS exactly as
packaged, and runs them in a sandboxed iframe (opaque origin, scripts only).
Only Power BI's host services are simulated: theme palette, table data view,
selection, tooltips, context menu, rendering events, localisation and the
licence manager. This is NOT Power BI Desktop and proves nothing about it.

Usage: python3 scripts/make-harness.py [package.pbiviz] [output.html]
"""
from pathlib import Path
import json
import sys
import zipfile

root = Path(__file__).resolve().parent.parent
version = json.loads((root / 'package.json').read_text())['version']
service_id = json.loads((root / 'config/licensing.json').read_text())['servicePlanId']


def default_package():
    found = sorted((root / 'dist').glob(f'*{version}*.pbiviz')) if (root / 'dist').exists() else []
    if not found:
        sys.exit(f'No dist/*{version}*.pbiviz found. Run "npm run package" first or pass a package path.')
    return found[-1]


package = Path(sys.argv[1]) if len(sys.argv) > 1 else default_package()
with zipfile.ZipFile(package) as z:
    outer = json.loads(z.read('package.json'))
    resource = json.loads(z.read(outer['resources'][0]['file']))
css = resource['content']['css']
js = resource['content']['js'].replace('</script', r'<\/script')
guid = resource['visual']['guid']
strings = resource.get('stringResources') or {}
capabilities = resource['capabilities']

BOOT = r'''
// The Power BI sandbox defines this before a visual's code is loaded.
window.powerbi = { visuals: { plugins: {} } };
const GUID = __GUID__, SERVICE_ID = __SERVICE__, STRINGS = __STRINGS__, CAPABILITIES = __CAPS__;
const T = window.scxTest = {
  width: 640, height: 420, locale: 'en-US', theme: 'default', highContrast: null, editMode: true, allowInteractions: true,
  objects: {}, columns: [], rows: [], segment: false, noFields: true,
  licence: 'licensed', licenceDelay: 0,
  events: [], selectCalls: [], menuCalls: [], tooltipCalls: [], licenceCalls: [], persistCalls: 0, selected: [], selectCallback: null,
  tooltip: null, updates: 0, visual: null, errors: [],
};
window.addEventListener('error', e => T.errors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => T.errors.push('unhandled: ' + String(e.reason)));

// ---- report themes, as Power BI exposes them through host.colorPalette ----
T.themes = {
  // Sentiment colours as measured in Power BI Desktop with the default theme (27 Nov 2026).
  default: { foreground: '#252423', background: '#FFFFFF', foregroundNeutralSecondary: '#605E5C', foregroundNeutralTertiary: '#B3B0AD', backgroundLight: '#F3F2F1', positive: '#9FD89F', neutral: '#FDCFB4', negative: '#EEACB2', dataColors: ['#118DFF', '#12239E', '#E66C37'] },
  dark: { foreground: '#F3F2F1', background: '#1F1F1F', foregroundNeutralSecondary: '#C8C6C4', foregroundNeutralTertiary: '#6E6C6A', backgroundLight: '#2B2B2B', positive: '#4CC28A', neutral: '#F2C811', negative: '#E3626F', dataColors: ['#4CC2A0', '#F2C811', '#A0D1FF'] },
  earth: { foreground: '#2B2118', background: '#FFFDF8', foregroundNeutralSecondary: '#6B5E50', foregroundNeutralTertiary: '#B8AC9C', backgroundLight: '#F4EFE6', positive: '#4F7A3A', neutral: '#D99A2B', negative: '#A6402E', dataColors: ['#3D6E8C', '#B5651D', '#7A5C99'] },
};
T.palette = () => {
  const t = T.themes[T.theme] || T.themes.default, hc = T.highContrast, c = v => ({ value: v });
  let asked = 0;
  return { isHighContrast: !!hc, foreground: c(hc ? hc.foreground : t.foreground), background: c(hc ? hc.background : t.background), foregroundSelected: c(hc ? hc.selected : t.foreground), hyperlink: c(hc ? hc.link : '#0078D4'),
    foregroundNeutralSecondary: c(hc ? hc.foreground : t.foregroundNeutralSecondary), foregroundNeutralTertiary: c(hc ? hc.foreground : t.foregroundNeutralTertiary), backgroundLight: c(hc ? hc.background : t.backgroundLight),
    positive: c(t.positive), neutral: c(t.neutral), negative: c(t.negative),
    getColor() { return c(t.dataColors[asked++ % t.dataColors.length]); }, reset() { return this; } };
};

// ---- simulated Power BI chrome (tooltip and licence notices) --------------
const chrome = document.getElementById('chrome');
function node(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
function drawTooltip() {
  const old = document.getElementById('sim-tip'); if (old) old.remove();
  const tip = T.tooltip; if (!tip) return;
  const box = node('div', 'sim-tip'); box.id = 'sim-tip';
  const header = tip.dataItems.find(i => i.header); if (header) box.appendChild(node('div', 'sim-tip-head', header.header));
  for (const item of tip.dataItems) { const row = node('div', 'sim-tip-row'); if (item.color) { const dot = node('span', 'sim-tip-dot'); dot.style.background = item.color; row.appendChild(dot); } row.appendChild(node('span', 'sim-tip-name', item.displayName)); row.appendChild(node('span', 'sim-tip-value', item.value)); box.appendChild(row); }
  chrome.appendChild(box);
  const w = box.offsetWidth, h = box.offsetHeight;
  let x = tip.coordinates[0] + 14, y = tip.coordinates[1] + 14;
  if (x + w > T.width) x = Math.max(0, tip.coordinates[0] - w - 10);
  if (y + h > T.height) y = Math.max(0, tip.coordinates[1] - h - 10);
  box.style.left = x + 'px'; box.style.top = y + 'px';
}
let bannerTimer;
function notice(kind, text) {
  let box = document.getElementById('sim-' + kind);
  if (!text) { if (box) box.remove(); return; }
  if (!box) { box = node('div', 'sim-notice sim-' + kind); box.id = 'sim-' + kind; chrome.appendChild(box); }
  box.textContent = '';
  box.appendChild(node('span', 'sim-notice-tag', 'Simulated Power BI notice'));
  box.appendChild(node('span', 'sim-notice-text', text));
  box.title = text;
}

// ---- simulated host -------------------------------------------------------
function thenable(make) { return { then(ok, bad) { let p; try { p = Promise.resolve(make()); } catch (e) { p = Promise.reject(e); } return p.then(ok, bad); } }; }
function licenceManager() {
  if (T.licence === 'none') return undefined;
  const answer = () => {
    if (T.licence === 'reject') throw new Error('licence service down');
    if (T.licence === 'unsupported') return { plans: [], isLicenseUnsupportedEnv: true, isLicenseInfoAvailable: false };
    if (T.licence === 'unavailable') return { plans: [], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: false };
    if (T.licence === 'suspended') return { plans: [{ spIdentifier: SERVICE_ID, state: 3 }], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true };
    if (T.licence === 'otherPlan') return { plans: [{ spIdentifier: SERVICE_ID + '-other', state: 1 }], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true };
    if (T.licence === 'warning') return { plans: [{ spIdentifier: SERVICE_ID, state: 2 }], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true };
    return { plans: T.licence === 'licensed' ? [{ spIdentifier: SERVICE_ID, state: 1 }] : [], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true };
  };
  return {
    getAvailableServicePlans() { T.licenceCalls.push({ call: 'plans' }); return thenable(() => T.licenceDelay ? new Promise(r => setTimeout(() => r(answer()), T.licenceDelay)) : answer()); },
    // LicenseNotificationType.General only applies while editing a report.
    notifyLicenseRequired(type) { T.licenceCalls.push({ call: 'required', type }); const shown = T.editMode && type === 0; if (shown) notice('icon', 'License required by visual publisher (icon with Upgrade, shown while editing)'); return thenable(() => shown); },
    notifyFeatureBlocked(text) { T.licenceCalls.push({ call: 'blocked', text }); notice('banner', 'License required by visual publisher. ' + text); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => notice('banner', ''), 10000); return thenable(() => true); },
    clearLicenseNotification() { T.licenceCalls.push({ call: 'clear' }); notice('icon', ''); notice('banner', ''); return thenable(() => true); },
  };
}
function selectionId(rowIndex) {
  const row = T.rows[rowIndex] || [];
  const key = 'row:' + JSON.stringify(T.columns.map((c, i) => c.isMeasure ? null : (row[i] instanceof Date ? row[i].getTime() : row[i])));
  return { key, rowIndex, getKey() { return key; }, equals(other) { return !!other && other.key === key; }, getSelector() { return {}; }, includes() { return false; }, hasIdentity() { return true; } };
}
function makeHost() {
  return {
    locale: T.locale, instanceId: 'sim',
    hostCapabilities: { allowInteractions: T.allowInteractions },
    get colorPalette() { return T.palette(); },
    eventService: {
      renderingStarted() { T.events.push('started'); }, renderingFinished() { T.events.push('finished'); }, renderingFailed(o, reason) { T.events.push('failed: ' + reason); },
    },
    createSelectionManager() {
      return {
        select(ids, multi) { const list = [].concat(ids); T.selectCalls.push({ keys: list.map(i => i.key), rows: list.map(i => i.rowIndex), multi: !!multi }); T.selected = list; return thenable(() => list); },
        clear() { T.selectCalls.push({ clear: true }); T.selected = []; return thenable(() => undefined); },
        hasSelection() { return T.selected.length > 0; }, getSelectionIds() { return T.selected; },
        registerOnSelectCallback(cb) { T.selectCallback = cb; },
        showContextMenu(id, position) { const first = [].concat(id)[0]; T.menuCalls.push({ key: first && first.key ? first.key : null, row: first && first.key ? first.rowIndex : null, x: position.x, y: position.y }); return thenable(() => ({})); },
        toggleExpandCollapse() { return thenable(() => ({})); },
      };
    },
    createSelectionIdBuilder() { let row = -1; const b = { withTable(table, index) { row = index; return b; }, withCategory() { return b; }, withMeasure() { return b; }, withSeries() { return b; }, createSelectionId() { if (row < 0 || T.noIdentity) throw new Error('no identity'); return selectionId(row); } }; return b; },
    tooltipService: {
      enabled() { return true; },
      show(a) { T.tooltipCalls.push({ call: 'show', items: a.dataItems, identities: a.identities.length, x: a.coordinates[0], y: a.coordinates[1], touch: a.isTouchEvent }); T.tooltip = a; drawTooltip(); },
      move(a) { T.tooltipCalls.push({ call: 'move' }); T.tooltip = a; drawTooltip(); },
      hide() { T.tooltipCalls.push({ call: 'hide' }); T.tooltip = null; drawTooltip(); },
    },
    licenseManager: licenceManager(),
    createLocalizationManager() { return { getDisplayName(key) { const table = STRINGS[T.locale] || STRINGS['en-US'] || {}; return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : key; } }; },
    persistProperties() { T.persistCalls++; }, applyJsonFilter() { T.persistCalls++; }, launchUrl() { T.errors.push('launchUrl called'); },
    displayWarningIcon() {}, refreshHostData() {}, fetchMoreData() { return false; }, switchFocusModeState() {}, openModalDialog() { T.errors.push('dialog opened'); return thenable(() => ({})); },
    storageService: undefined, downloadService: undefined,
  };
}

// ---- data -----------------------------------------------------------------
const col = (displayName, role, type, extra) => Object.assign({ displayName, queryName: 'Sample.' + displayName, roles: { [role]: true }, type: type || { text: true }, isMeasure: false }, extra || {});
T.today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const day = (base, offset) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
const monthStart = (base, back) => new Date(base.getFullYear(), base.getMonth() - back, 1);
function eachDay(from, to, fn) { for (let d = new Date(from); d <= to; d = day(d, 1)) fn(d); }
T.datasets = {
  none() { T.noFields = true; T.columns = []; T.rows = []; },
  // An incident log: only days on which something happened have rows.
  log(opts) {
    const now = T.today(), r = rng(7), rows = [], sites = ['Plant North', 'Plant South', 'Warehouse'];
    const types = [['Near miss', 0.085], ['First aid', 0.03], ['Lost time injury', 0.012], ['Property damage', 0.008]];
    eachDay(monthStart(now, opts.months ? opts.months - 1 : 11), now, d => { for (const site of sites) for (const [type, p] of types) if (r() < p) rows.push([d, site, type, Math.round(r() * 400) / 10]); });
    rows.push([day(now, -9), 'Plant North', 'Near miss', 12.5]); rows.push([day(now, -16), 'Plant South', 'Lost time injury', 80]);
    T.columns = [col('Date', 'date', { dateTime: true }), col('Site', 'group'), col('Incident type', 'status'), col('Cost (k)', 'tooltips', { numeric: true }, { isMeasure: true, format: '#,0.0' })];
    T.rows = rows;
  },
  // One status per KPI per working day: a whole SQDC board in one visual.
  sqdc(opts) {
    const now = T.today(), r = rng(11), rows = [];
    const kpis = [['Safety', 0.03, 0.08], ['Quality', 0.07, 0.14], ['Delivery', 0.09, 0.16], ['Cost', 0.05, 0.12]];
    eachDay(monthStart(now, opts.months ? opts.months - 1 : 2), day(now, -1), d => { if (d.getDay() === 0 || d.getDay() === 6) return; for (const [kpi, red, amber] of kpis) { const x = r(); rows.push([d, kpi, x < red ? 'Red' : x < red + amber ? 'Amber' : 'Green']); } });
    T.columns = [col('Date', 'date', { dateTime: true }), col('KPI', 'group'), col('Status', 'status')];
    T.rows = rows;
  },
  // A daily measure against a target (on-time delivery, higher is better).
  measure(opts) {
    const now = T.today(), r = rng(23), rows = [];
    eachDay(monthStart(now, opts.months ? opts.months - 1 : 5), day(now, -1), d => { if (d.getDay() === 0) return; rows.push([d, Math.round((0.9 + r() * 0.1) * 1000) / 1000, 0.95]); });
    T.columns = [col('Date', 'date', { dateTime: true }), col('On-time delivery', 'value', { numeric: true }, { isMeasure: true, format: '0.0%' }), col('OTD target', 'target', { numeric: true }, { isMeasure: true, format: '0.0%' })];
    T.rows = rows;
  },
  // Incidents per day from a calendar table: every day has a row, zero included.
  counts(opts) {
    const now = T.today(), r = rng(31), rows = [];
    eachDay(monthStart(now, opts.months ? opts.months - 1 : 2), now, d => { const x = r(); rows.push([d, x < 0.04 ? 2 : x < 0.12 ? 1 : 0]); });
    T.columns = [col('Date', 'date', { dateTime: true }), col('Incidents', 'value', { integer: true, numeric: true }, { isMeasure: true, format: '0' })];
    T.rows = rows;
  },
  // What Power BI sends when the Date field is left as a date hierarchy.
  hierarchy() {
    const now = T.today(), rows = [], names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    for (const [offset, type] of [[-3, 'Near miss'], [-8, 'Lost time injury'], [-12, 'First aid']]) { const d = day(now, offset); rows.push([d.getFullYear(), 'Qtr ' + (Math.floor(d.getMonth() / 3) + 1), names[d.getMonth()], d.getDate(), type]); }
    T.columns = [col('Year', 'date', { integer: true, numeric: true }), col('Quarter', 'date'), col('Month', 'date'), col('Day', 'date', { integer: true, numeric: true }), col('Incident type', 'status')];
    T.rows = rows;
  },
  dateOnly() { const now = T.today(); T.columns = [col('Date', 'date', { dateTime: true })]; T.rows = [[day(now, -2)], [day(now, -5)]]; },
  noDate() { T.columns = [col('Incident type', 'status')]; T.rows = [['Near miss'], ['Injury']]; },
  textDate() { T.columns = [col('Month', 'date'), col('Incident type', 'status')]; T.rows = [['November', 'Near miss']]; },
  noRows() { T.columns = [col('Date', 'date', { dateTime: true }), col('Incident type', 'status')]; T.rows = []; },
  big() {
    const now = T.today(), r = rng(5), rows = [];
    for (let i = 0; i < 30000; i++) rows.push([day(now, -Math.floor(r() * 360)), 'Site ' + (1 + Math.floor(r() * 6)), ['Near miss', 'First aid', 'Safe', 'Lost time injury', 'Observation ' + (i % 900)][Math.floor(r() * 5)]]);
    T.columns = [col('Date', 'date', { dateTime: true }), col('Site', 'group'), col('Incident type', 'status')];
    T.rows = rows;
  },
};
// Rows from outside (the sample CSV files): dates arrive as [y, m, d].
T.custom = (columns, rows) => {
  T.dataset = 'custom'; T.noFields = false; T.segment = false; T.selected = [];
  T.columns = columns.map(c => col(c.name, c.role, c.type, c.extra));
  T.rows = rows.map(r => r.map(v => Array.isArray(v) ? new Date(v[0], v[1] - 1, v[2]) : v));
  T.send();
};
T.load = (name, opts) => {
  opts = opts || {};
  T.dataset = name; T.noFields = false; T.segment = false; T.selected = [];
  T.datasets[name](opts);
  // "Use the Group field" is a choice of the report author.
  if (opts.group === false) { const at = T.columns.findIndex(c => c.roles.group); if (at >= 0) { T.columns.splice(at, 1); T.rows = T.rows.map(row => row.filter((v, i) => i !== at)); } }
  if (opts.send !== false) T.send();
};
T.set = (object, property, value) => {
  if (value === undefined) { if (T.objects[object]) delete T.objects[object][property]; }
  else { T.objects[object] = T.objects[object] || {}; T.objects[object][property] = /^colour_/.test(property) && typeof value === 'string' ? { solid: { color: value } } : value; }
};
T.dataView = () => ({ metadata: Object.assign({ columns: T.columns.map((c, index) => Object.assign({ index }, c)), objects: JSON.parse(JSON.stringify(T.objects)) }, T.segment ? { segment: {} } : {}), table: { columns: T.columns.map((c, index) => Object.assign({ index }, c)), rows: T.rows, identity: T.rows.map((r, i) => ({ key: i })) } });
T.send = (extra) => {
  T.updates++;
  const frame = document.getElementById('visual');
  frame.style.width = T.width + 'px'; frame.style.height = T.height + 'px';
  chrome.style.width = T.width + 'px'; chrome.style.height = T.height + 'px';
  document.body.style.background = (T.highContrast || T.themes[T.theme] || T.themes.default).background;
  T.visual.update(Object.assign({ type: 2, viewport: { width: T.width, height: T.height }, dataViews: T.noFields ? [] : [T.dataView()], viewMode: T.editMode ? 1 : 0, editMode: 0, isInFocus: false, jsonFilters: [] }, extra || {}));
};
T.create = () => {
  if (T.visual) { try { T.visual.destroy(); } catch (e) { T.errors.push('destroy: ' + e.message); } }
  const element = document.getElementById('visual');
  while (element.firstChild) element.removeChild(element.firstChild);
  notice('icon', ''); notice('banner', ''); T.tooltip = null; drawTooltip();
  T.host = makeHost();
  T.visual = window.powerbi.visuals.plugins[GUID].create({ host: T.host, element });
};
T.format = () => JSON.parse(JSON.stringify(T.visual.getFormattingModel()));
T.capabilities = CAPABILITIES;

// ---- messages from the control panel (the frame has an opaque origin) -----
window.addEventListener('message', event => {
  const m = event.data || {};
  if (m.kind !== 'scx') return;
  try {
    if (m.state) Object.assign(T, m.state);
    if (m.set) T.set(m.set.object, m.set.property, m.set.value);
    if (m.resetFormat) T.objects = {};
    if (m.recreate) T.create();
    if (m.load) T.load(m.load.name, Object.assign({ send: false }, m.load.opts || {}));
    T.send();
  } catch (e) { T.errors.push(String(e && e.message || e)); }
  parent.postMessage({ kind: 'scx-state', format: T.format(), errors: T.errors, events: T.events.slice(-4), licenceCalls: T.licenceCalls.slice(-6) }, '*');
});
'''

READY = r'''
T.create();
parent.postMessage({ kind: 'scx-ready' }, '*');
'''

FRAME_CSS = '''
html,body{margin:0;padding:0;overflow:hidden}
#visual{position:absolute;left:0;top:0;overflow:hidden}
#chrome{position:absolute;left:0;top:0;pointer-events:none;font:12px "Segoe UI",system-ui,sans-serif}
.sim-tip{position:absolute;max-width:300px;background:#fff;color:#252423;border:1px solid #c8c6c4;border-radius:2px;box-shadow:0 2px 8px rgba(0,0,0,.2);padding:8px 10px;z-index:20}
.sim-tip-head{font-weight:600;margin-bottom:4px}
.sim-tip-row{display:flex;gap:8px;align-items:baseline;line-height:1.5}
.sim-tip-dot{width:8px;height:8px;border-radius:50%;flex:none;align-self:center}
.sim-tip-name{color:#605e5c}.sim-tip-value{font-weight:600;margin-left:auto;text-align:right}
.sim-notice{position:absolute;left:6px;right:6px;display:flex;gap:8px;align-items:center;background:#fff4ce;color:#252423;border:1px solid #f2c811;border-radius:2px;padding:4px 8px;z-index:10;white-space:nowrap;overflow:hidden}
.sim-banner{bottom:6px}.sim-icon{top:6px;left:auto;max-width:70%}
.sim-notice-tag{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#605e5c;flex:none}
.sim-notice-text{overflow:hidden;text-overflow:ellipsis}
'''

frame_doc = ('<!doctype html><html><head><meta charset="utf-8"><style>' + FRAME_CSS + '</style><style>' + css + '</style></head><body>'
             '<div id="visual"></div><div id="chrome"></div>'
             '<script>' + BOOT.replace('__GUID__', json.dumps(guid)).replace('__SERVICE__', json.dumps(service_id)).replace('__STRINGS__', json.dumps(strings)).replace('__CAPS__', json.dumps(capabilities)).replace('</script', r'<\/script') + '</script>'
             '<script>' + js + '</script><script>' + READY + '</script></body></html>')

PAGE = r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Safety Cross & SQDC __VERSION__ preview</title>
<style>
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;font:13px/1.45 "Segoe UI",system-ui,-apple-system,sans-serif;color:#201f1e;background:#f3f2f1;display:flex;min-height:100vh}
aside{width:320px;flex:none;background:#fff;border-right:1px solid #e1dfdd;padding:16px;overflow:auto;max-height:100vh}
main{flex:1;min-width:0;padding:20px;overflow:auto}
h1{font-size:16px;margin:0 0 2px}h2{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#605e5c;margin:18px 0 6px}
p.sub{margin:0 0 4px;color:#605e5c}
.warn{background:#fff4ce;border:1px solid #f2c811;border-radius:4px;padding:8px 10px;margin:10px 0 0}
label{display:block;margin:6px 0 2px;color:#323130}
select,input[type=text],input[type=number],textarea{width:100%;padding:5px 6px;border:1px solid #8a8886;border-radius:2px;font:inherit;background:#fff;color:inherit}
textarea{min-height:44px;resize:vertical}
.row{display:flex;gap:8px}.row>*{flex:1;min-width:0}
.check{display:flex;align-items:center;gap:6px;margin:6px 0}.check input{margin:0}
details{border-top:1px solid #edebe9;padding:6px 0}summary{cursor:pointer;font-weight:600;padding:2px 0}
button{font:inherit;padding:5px 10px;border:1px solid #8a8886;border-radius:2px;background:#fff;cursor:pointer}button:hover{background:#f3f2f1}
.stage{display:inline-block;background:#fff;border:1px solid #c8c6c4;box-shadow:0 1px 4px rgba(0,0,0,.08);padding:10px}
.vtitle{font-size:14px;font-weight:600;margin:0 0 6px;color:#252423}
iframe{border:0;display:block}
.log{margin-top:12px;color:#605e5c;font-size:12px;max-width:900px;white-space:pre-wrap}
input[type=color]{width:100%;height:28px;padding:0;border:1px solid #8a8886;background:#fff}
.hint{color:#605e5c;font-size:12px;margin:2px 0 0}
@media (max-width:760px){body{flex-direction:column}aside{width:auto;max-height:none;border-right:0;border-bottom:1px solid #e1dfdd}}
</style></head><body>
<aside>
  <h1>Safety Cross & SQDC</h1>
  <p class="sub">Version __VERSION__ · browser preview</p>
  <div class="warn">This page runs the packaged visual with a <b>simulated</b> Power BI. It is for looking and trying, not a test in Power BI Desktop or the Power BI service. The sample data is made up.</div>

  <h2>Data</h2>
  <label for="dataset">Sample data</label>
  <select id="dataset">
    <option value="log">Incident log (Date, Site, Incident type)</option>
    <option value="sqdc">SQDC board (Date, KPI, Status)</option>
    <option value="measure">On-time delivery vs target (measures)</option>
    <option value="counts">Incidents per day (measure)</option>
    <option value="none">No fields yet (getting-started page)</option>
    <option value="hierarchy">Date left as a date hierarchy</option>
    <option value="noRows">Fields added, no rows</option>
  </select>
  <label class="check"><input type="checkbox" id="useGroup"> Use the Group field (site or KPI)</label>

  <h2>Licence (simulated)</h2>
  <select id="licence">
    <option value="licensed">SQDC Pro licence</option>
    <option value="unlicensed">No licence</option>
    <option value="unavailable">Licence could not be checked</option>
    <option value="unsupported">Environment without licences</option>
  </select>
  <label class="check"><input type="checkbox" id="editMode" checked> Editing the report (not reading view)</label>

  <h2>Report</h2>
  <div class="row"><div><label for="theme">Theme</label><select id="theme"><option value="default">Default</option><option value="dark">Dark</option><option value="earth">Earth</option><option value="hc">High contrast</option></select></div>
  <div><label for="locale">Language</label><select id="locale"><option value="en-US">English</option><option value="nl-NL">Nederlands</option></select></div></div>
  <div class="row"><div><label for="w">Width</label><input type="number" id="w" value="640" min="80" max="1600" step="20"></div><div><label for="h">Height</label><input type="number" id="h" value="420" min="60" max="1000" step="20"></div></div>

  <h2>Format pane</h2>
  <div id="format"></div>
  <p><button id="reset" type="button">Reset to default</button></p>
</aside>
<main>
  <div class="stage"><p class="vtitle" id="vtitle">Preview with sample data</p><iframe id="visualFrame" title="Visual" sandbox="allow-scripts" width="640" height="420"></iframe></div>
  <div class="log" id="log"></div>
</main>
<script>
const FRAME = __FRAME__;
const frame = document.getElementById('visualFrame');
const $ = id => document.getElementById(id);
let ready = false, format = null;
frame.srcdoc = FRAME;
function post(message) { if (ready) frame.contentWindow.postMessage(Object.assign({ kind: 'scx' }, message), '*'); }
function state() {
  const theme = $('theme').value;
  return { width: +$('w').value || 640, height: +$('h').value || 420, locale: $('locale').value, theme: theme === 'hc' ? 'default' : theme, highContrast: theme === 'hc' ? { foreground: '#FFFFFF', background: '#000000', selected: '#1AEBFF', link: '#FFFF00' } : null, licence: $('licence').value, editMode: $('editMode').checked };
}
function size() { frame.width = +$('w').value || 640; frame.height = +$('h').value || 420; }
function load(recreate) { size(); post({ state: state(), recreate, load: { name: $('dataset').value, opts: { group: $('useGroup').checked } } }); }
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow) return;
  const m = event.data || {};
  if (m.kind === 'scx-ready') { ready = true; load(true); }
  if (m.kind === 'scx-state') { format = m.format; drawFormat(); $('log').textContent = (m.errors.length ? 'Errors: ' + m.errors.join(' | ') + '\n' : '') + 'Rendering events: ' + m.events.join(', ') + (m.licenceCalls.length ? '\nLicence calls: ' + m.licenceCalls.map(c => c.call).join(', ') : ''); }
});
$('dataset').addEventListener('change', () => { if ($('dataset').value === 'sqdc') $('useGroup').checked = true; load(false); });
$('useGroup').addEventListener('change', () => load(false));
for (const id of ['licence', 'locale']) $(id).addEventListener('change', () => load(true));
for (const id of ['theme', 'editMode']) $(id).addEventListener('change', () => { post({ state: state(), recreate: id === 'editMode' }); if (id === 'editMode') load(true); });
for (const id of ['w', 'h']) $(id).addEventListener('change', () => { size(); post({ state: state() }); });
$('reset').addEventListener('click', () => post({ resetFormat: true }));
const open = new Set([0]);
function drawFormat() {
  const host = $('format'), focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.prop : null;
  host.textContent = '';
  format.cards.forEach((card, at) => {
    const d = document.createElement('details'), s = document.createElement('summary');
    s.textContent = card.displayName; d.appendChild(s); d.open = open.has(at);
    d.addEventListener('toggle', () => { if (d.open) open.add(at); else open.delete(at); });
    for (const group of card.groups) for (const slice of group.slices) {
      const p = slice.control.properties, desc = p.descriptor, id = desc.objectName + '.' + desc.propertyName;
      const send = value => post({ set: { object: desc.objectName, property: desc.propertyName, value } });
      let input;
      if (slice.control.type === 'ToggleSwitch') {
        const l = document.createElement('label'); l.className = 'check'; input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!p.value;
        input.addEventListener('change', () => send(input.checked)); l.appendChild(input); l.appendChild(document.createTextNode(slice.displayName)); d.appendChild(l);
      } else {
        const l = document.createElement('label'); l.textContent = slice.displayName; d.appendChild(l);
        if (slice.control.type === 'Dropdown') { input = document.createElement('select'); for (const item of p.items) { const o = document.createElement('option'); o.value = item.value; o.textContent = item.displayName; input.appendChild(o); } input.value = p.value.value; input.addEventListener('change', () => send(input.value)); }
        else if (slice.control.type === 'ColorPicker') { input = document.createElement('input'); input.type = 'color'; input.value = (p.value.value || '#000000').toLowerCase(); input.addEventListener('change', () => send(input.value)); }
        else if (slice.control.type === 'NumUpDown') { input = document.createElement('input'); input.type = 'number'; input.step = 'any'; input.value = p.value; input.addEventListener('change', () => send(input.value === '' ? undefined : +input.value)); }
        else if (slice.control.type === 'TextArea') { input = document.createElement('textarea'); input.value = p.value || ''; input.placeholder = p.placeholder || ''; input.addEventListener('change', () => send(input.value)); }
        else { input = document.createElement('input'); input.type = 'text'; input.value = p.value || ''; input.placeholder = p.placeholder || ''; input.addEventListener('change', () => send(input.value)); }
        l.htmlFor = 'f-' + id; d.appendChild(input);
        if (slice.description) { const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = slice.description; d.appendChild(hint); }
      }
      input.id = 'f-' + id; input.dataset.prop = id;
    }
    host.appendChild(d);
  });
  if (focus) { const again = host.querySelector('[data-prop="' + focus + '"]'); if (again) again.focus(); }
}
</script></body></html>
'''

# The same sandboxed frame without the control panel, for the automated tests.
BENCH = ('<!doctype html><html><head><meta charset="utf-8"><title>bench</title><style>html,body{margin:0;background:#e9e9e9}iframe{border:0;display:block}</style></head><body>'
         '<iframe id="visualFrame" title="Visual" sandbox="allow-scripts" width="640" height="420"></iframe>'
         '<script>document.getElementById("visualFrame").srcdoc = ' + json.dumps(frame_doc).replace('</', '<\\/') + ';</script></body></html>')
bench = root / '.tmp/bench.html'
bench.parent.mkdir(parents=True, exist_ok=True)
bench.write_text(BENCH, encoding='utf-8')

out = Path(sys.argv[2]) if len(sys.argv) > 2 else root / f'preview/SafetyCross_SQDC_Preview_{version}.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(PAGE.replace('__VERSION__', version).replace('__FRAME__', json.dumps(frame_doc).replace('</', '<\\/')), encoding='utf-8')
print(f'{out} ({out.stat().st_size // 1024} KB) from {package.name}')
