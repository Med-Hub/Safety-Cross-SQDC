"""Writes the synthetic sample data (CSV and Power Query) for the sample report.

Everything here is invented: the sites, the incidents and the KPI values. The
generator is deterministic, so the files are identical on every run.
Covers 1 December 2025 to 30 November 2026 (twelve whole months).
"""
from datetime import date, timedelta
from pathlib import Path
import csv, json, random

root = Path(__file__).resolve().parent.parent
out = root / 'sample'
out.mkdir(exist_ok=True)
rng = random.Random(20261127)
START, END = date(2025, 12, 1), date(2026, 11, 30)
SITES = ['Plant North', 'Plant South', 'Warehouse']
days = [START + timedelta(n) for n in range((END - START).days + 1)]

# ---- incident log: only days on which something happened ------------------
FIXED = [  # November 2026, used in the test steps
    (date(2026, 11, 3), 'Plant North', 'Near miss', 0.0),
    (date(2026, 11, 9), 'Warehouse', 'First aid', 0.4),
    (date(2026, 11, 12), 'Plant South', 'Lost time injury', 18.5),
    (date(2026, 11, 12), 'Plant North', 'Near miss', 0.0),
    (date(2026, 11, 18), 'Plant South', 'Near miss', 0.0),
    (date(2026, 11, 24), 'Warehouse', 'Property damage', 6.2),
    (date(2026, 11, 26), 'Plant North', 'Near miss', 0.0),
]
incidents = []
for d in days:
    if d >= date(2026, 11, 1): continue
    for site in SITES:
        x = rng.random()
        if x < 0.004: incidents.append((d, site, 'Lost time injury', round(8 + rng.random() * 30, 1)))
        elif x < 0.012: incidents.append((d, site, 'First aid', round(rng.random() * 1.5, 1)))
        elif x < 0.016: incidents.append((d, site, 'Property damage', round(1 + rng.random() * 9, 1)))
        elif x < 0.046: incidents.append((d, site, 'Near miss', 0.0))
incidents += FIXED
incidents.sort()

# ---- SQDC status: one status per KPI per working day -----------------------
KPIS = [('Safety', 0.012, 0.05), ('Quality', 0.05, 0.12), ('Delivery', 0.07, 0.14), ('Cost', 0.04, 0.10)]
november = {('Safety', 12): 'Red', ('Safety', 3): 'Amber', ('Safety', 18): 'Amber', ('Quality', 5): 'Red', ('Quality', 19): 'Amber', ('Delivery', 10): 'Red', ('Delivery', 11): 'Amber', ('Delivery', 25): 'Amber', ('Cost', 17): 'Amber'}
sqdc = []
for d in days:
    if d.weekday() >= 5: continue
    for kpi, red, amber in KPIS:
        if d >= date(2026, 11, 1): status = november.get((kpi, d.day), 'Green')
        else:
            x = rng.random(); status = 'Red' if x < red else 'Amber' if x < red + amber else 'Green'
        sqdc.append((d, kpi, status))

# ---- daily measure: on-time delivery against a target ----------------------
daily = []
for d in days:
    if d.weekday() == 6: continue
    value = round(min(1.0, max(0.86, rng.gauss(0.962, 0.018))), 3)
    # November 2026 agrees with the Delivery letter of the SQDC table.
    if d >= date(2026, 11, 1): value = {10: 0.918, 11: 0.941, 25: 0.936}.get(d.day, max(value, 0.951))
    daily.append((d, value, 0.95))

def write_csv(name, header, rows):
    with open(out / name, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(header)
        for r in rows: w.writerow([r[0].isoformat(), *r[1:]])

write_csv('Sample_Incidents.csv', ['Date', 'Site', 'Incident type', 'Cost (k)'], incidents)
write_csv('Sample_SQDC.csv', ['Date', 'KPI', 'Status'], sqdc)
write_csv('Sample_Daily.csv', ['Date', 'On-time delivery', 'Target'], daily)

def m_value(v):
    if isinstance(v, date): return f'#date({v.year}, {v.month}, {v.day})'
    if isinstance(v, str): return '"' + v.replace('"', '""') + '"'
    return repr(float(v))

def m_table(columns, rows):
    types = ', '.join(f'#"{n}" = {t}' for n, t in columns)
    body = ',\n        '.join('{' + ', '.join(m_value(v) for v in r) + '}' for r in rows)
    return f'let\n    Source = #table(type table [{types}], {{\n        {body}\n    }})\nin\n    Source\n'

header = '// Synthetic sample data for Safety Cross & SQDC. Invented sites and values.\n// Power BI Desktop: Home > Get data > Blank query > Advanced Editor, paste, Done, then rename the query.\n'
(out / 'Incidents.pq').write_text(header + m_table([('Date', 'date'), ('Site', 'text'), ('Incident type', 'text'), ('Cost (k)', 'number')], incidents), encoding='utf-8')
(out / 'SQDC.pq').write_text(header + m_table([('Date', 'date'), ('KPI', 'text'), ('Status', 'text')], sqdc), encoding='utf-8')
(out / 'Daily.pq').write_text(header + m_table([('Date', 'date'), ('On-time delivery', 'number'), ('Target', 'number')], daily), encoding='utf-8')

nov = [r for r in incidents if r[0] >= date(2026, 11, 1)]
expected = {
    'period': [START.isoformat(), END.isoformat()],
    'rows': {'Incidents': len(incidents), 'SQDC': len(sqdc), 'Daily': len(daily)},
    'november2026_allSites': {
        'problemDays': sorted({r[0].day for r in nov if r[2] == 'Lost time injury'}),
        'warningDays': sorted({r[0].day for r in nov if r[2] in ('Near miss', 'First aid')} - {r[0].day for r in nov if r[2] == 'Lost time injury'}),
        'otherDays': sorted({r[0].day for r in nov if r[2] == 'Property damage'}),
        'daysSinceLastLostTimeInjury_at30Nov': (END - max(r[0] for r in nov if r[2] == 'Lost time injury')).days,
    },
    'november2026_sqdc': {kpi: {s: sorted(d for (k, d), v in november.items() if k == kpi and v == s) for s in ('Red', 'Amber')} for kpi, _, _ in KPIS},
    'november2026_delivery': {'target': 0.95, 'warningMargin': 0.02, 'problemDays': [10], 'warningDays': [11, 25], 'restDays_sundays': [1, 8, 15, 22, 29]},
    'incidentsByType': {t: sum(1 for r in incidents if r[2] == t) for t in ('Near miss', 'First aid', 'Lost time injury', 'Property damage')},
}
(out / 'Expected_Results.json').write_text(json.dumps(expected, indent=2) + '\n', encoding='utf-8')
print(json.dumps(expected))
