"""Loads the sample CSV files as columns and rows for the simulated host."""
from pathlib import Path
import csv, json

SAMPLE = Path(__file__).resolve().parent.parent / 'sample'


def _rows(name, convert):
    with open(SAMPLE / name, newline='', encoding='utf-8') as f:
        reader = csv.reader(f); next(reader)
        return [convert(r) for r in reader]


def _day(text):
    y, m, d = text.split('-'); return [int(y), int(m), int(d)]


def incidents(group=True):
    cols = [{'name': 'Date', 'role': 'date', 'type': {'dateTime': True}}, {'name': 'Site', 'role': 'group'}, {'name': 'Incident type', 'role': 'status'},
            {'name': 'Cost (k)', 'role': 'tooltips', 'type': {'numeric': True}, 'extra': {'isMeasure': True, 'format': '#,0.0'}}]
    rows = _rows('Sample_Incidents.csv', lambda r: [_day(r[0]), r[1], r[2], float(r[3])])
    if not group:
        cols = [c for c in cols if c['role'] != 'group']; rows = [[r[0], r[2], r[3]] for r in rows]
    return cols, rows


def sqdc():
    cols = [{'name': 'Date', 'role': 'date', 'type': {'dateTime': True}}, {'name': 'KPI', 'role': 'group'}, {'name': 'Status', 'role': 'status'}]
    return cols, _rows('Sample_SQDC.csv', lambda r: [_day(r[0]), r[1], r[2]])


def daily():
    cols = [{'name': 'Date', 'role': 'date', 'type': {'dateTime': True}},
            {'name': 'On-time delivery', 'role': 'value', 'type': {'numeric': True}, 'extra': {'isMeasure': True, 'format': '0.0%'}},
            {'name': 'Target', 'role': 'target', 'type': {'numeric': True}, 'extra': {'isMeasure': True, 'format': '0.0%'}}]
    return cols, _rows('Sample_Daily.csv', lambda r: [_day(r[0]), float(r[1]), float(r[2])])


def js(data):
    cols, rows = data
    return f'T.custom({json.dumps(cols)},{json.dumps(rows)});'


EXPECTED = json.loads((SAMPLE / 'Expected_Results.json').read_text())
