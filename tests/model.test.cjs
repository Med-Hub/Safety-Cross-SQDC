const test = require('node:test');
const assert = require('node:assert/strict');
const { buildModel, latestMonth, orderGroups } = require('../.core-build/core/model.js');
const none = { bad: [], warn: [], good: [], off: [] };
const base = { today: '2026-11-27', hasStatus: true, statusIsMeasure: false, hasValue: false, keywords: none, goal: 'low', target: 0, band: 0, emptyDays: 'auto', restDays: [], months: 'latest', split: false, shape: 'cross', groupOrder: [], maxPanels: 72 };
let n = 0;
const row = (day, status = null, extra = {}) => ({ index: n++, day, group: null, status, value: null, target: null, ...extra });
const levels = panel => panel.cells.map(c => c.level);
const cell = (panel, d) => panel.cells[d - 1];

test('an incident log: quiet days are good, today is pending, later days are future', () => {
    n = 0;
    const m = buildModel([row('2026-11-05', 'Near miss'), row('2026-11-12', 'Lost time injury'), row('2026-11-12', 'First aid'), row('2026-11-20', 'Safe')], base);
    assert.equal(m.empty, false); assert.equal(m.panels.length, 1);
    const p = m.panels[0];
    assert.equal(p.month, '2026-11'); assert.equal(p.shape, 'cross'); assert.equal(p.cells.length, 31); assert.equal(p.group, null);
    assert.equal(cell(p, 5).level, 'warn'); assert.equal(cell(p, 12).level, 'bad'); assert.equal(cell(p, 20).level, 'good');
    assert.equal(cell(p, 1).level, 'good'); assert.equal(cell(p, 26).level, 'good');
    assert.equal(cell(p, 27).level, 'pending'); assert.equal(cell(p, 27).today, true); assert.equal(cell(p, 26).today, false);
    assert.equal(cell(p, 28).level, 'future'); assert.equal(cell(p, 30).level, 'future');
    assert.equal(cell(p, 31).level, 'outside'); assert.equal(cell(p, 31).day, null);    // November has 30 days
    assert.deepEqual(cell(p, 12).rows, [1, 2]);
    assert.deepEqual(cell(p, 12).statuses, ['Lost time injury', 'First aid']);              // worst first
    assert.equal(cell(p, 12).lead, 1);
    assert.deepEqual(cell(p, 1).rows, []);
    assert.deepEqual(p.counts, { bad: 1, warn: 1, info: 0, good: 24, off: 0 });
    assert.deepEqual(m.present, { bad: true, warn: true, info: false, good: true, off: false });
    assert.deepEqual(m.seen.bad, ['Lost time injury']); assert.deepEqual(m.seen.warn, ['Near miss', 'First aid']); assert.deepEqual(m.seen.good, ['Safe']);
    assert.deepEqual(m.counter, { days: 15, since: '2026-11-12', through: '2026-11-27' });
    assert.equal(m.rowsRead, 4); assert.equal(m.rowsSkipped, 0);
});
test('worst status of the day wins whatever the row order', () => {
    n = 0;
    const a = buildModel([row('2026-11-03', 'Safe'), row('2026-11-03', 'Injury'), row('2026-11-03', 'Near miss')], base).panels[0];
    n = 0;
    const b = buildModel([row('2026-11-03', 'Injury'), row('2026-11-03', 'Near miss'), row('2026-11-03', 'Safe')], base).panels[0];
    assert.equal(cell(a, 3).level, 'bad'); assert.equal(cell(b, 3).level, 'bad');
    assert.equal(cell(a, 3).lead, 1); assert.equal(cell(b, 3).lead, 0);
    assert.deepEqual(cell(a, 3).statuses, ['Injury', 'Near miss', 'Safe']);
});
test('days without data: automatic, good and blank', () => {
    n = 0;
    const rows = [row('2026-11-03', 'Injury')];
    assert.equal(cell(buildModel(rows, base).panels[0], 4).level, 'good');
    assert.equal(cell(buildModel(rows, { ...base, emptyDays: 'blank' }).panels[0], 4).level, 'none');
    // Status from a measure: every day in the data has a row, so a missing day is unknown.
    assert.equal(cell(buildModel(rows, { ...base, statusIsMeasure: true }).panels[0], 4).level, 'none');
    assert.equal(cell(buildModel(rows, { ...base, statusIsMeasure: true, emptyDays: 'good' }).panels[0], 4).level, 'good');
    // A blank status on a row counts as a day without data.
    n = 0;
    const blank = buildModel([row('2026-11-03', 'Injury'), row('2026-11-04', null), row('2026-11-05', '  ')], { ...base, emptyDays: 'blank' }).panels[0];
    assert.equal(cell(blank, 4).level, 'none'); assert.equal(cell(blank, 5).level, 'none'); assert.deepEqual(cell(blank, 4).rows, [1]);
    // Today is pending even when quiet days count as good.
    assert.equal(cell(buildModel(rows, { ...base, emptyDays: 'good' }).panels[0], 27).level, 'pending');
});
test('rest days are grey unless something happened', () => {
    n = 0;
    const m = buildModel([row('2026-11-07', 'Near miss'), row('2026-11-02', 'Safe')], { ...base, restDays: [6, 0] }).panels[0];
    assert.equal(cell(m, 1).level, 'off');      // Sunday 1 Nov
    assert.equal(cell(m, 7).level, 'warn');     // Saturday with a near miss
    assert.equal(cell(m, 8).level, 'off'); assert.equal(cell(m, 14).level, 'off');
    assert.equal(cell(m, 28).level, 'future');  // a future Saturday is still "not yet"
    assert.equal(m.counts.off, 6);
    assert.deepEqual(m.cells.filter(c => c.level === 'off').map(c => c.box), [1, 8, 14, 15, 21, 22]);
});

test('values against a target', () => {
    n = 0;
    const o = { ...base, hasStatus: false, hasValue: true, goal: 'high', target: 0.95, band: 0.03 };
    const rows = [row('2026-11-02', null, { value: 0.97 }), row('2026-11-03', null, { value: 0.93 }), row('2026-11-04', null, { value: 0.9 }), row('2026-11-05', null, { value: null }), row('2026-11-06', null, { value: 0.9, target: 0.85 })];
    const p = buildModel(rows, o).panels[0];
    assert.equal(cell(p, 2).level, 'good'); assert.equal(cell(p, 3).level, 'warn'); assert.equal(cell(p, 4).level, 'bad');
    assert.equal(cell(p, 5).level, 'none');     // a blank value is no data, and measures never assume "good"
    assert.equal(cell(p, 6).level, 'good');     // the row's own target wins over the Format-pane target
    assert.equal(cell(p, 6).target, 0.85); assert.equal(cell(p, 4).target, 0.95); assert.equal(cell(p, 4).value, 0.9);
    assert.equal(cell(p, 9).level, 'none');
    // Incident counts: zero is good, anything above is a problem.
    n = 0;
    const counts = buildModel([row('2026-11-02', null, { value: 0 }), row('2026-11-03', null, { value: 2 })], { ...base, hasStatus: false, hasValue: true }).panels[0];
    assert.equal(cell(counts, 2).level, 'good'); assert.equal(cell(counts, 3).level, 'bad');
});
test('status decides when both status and value are present', () => {
    n = 0;
    const o = { ...base, hasValue: true };
    const p = buildModel([row('2026-11-02', 'Safe', { value: 5 }), row('2026-11-03', null, { value: 5 }), row('2026-11-04', null, { value: 0 })], o).panels[0];
    assert.equal(cell(p, 2).level, 'good'); assert.equal(cell(p, 2).value, 5);
    assert.equal(cell(p, 3).level, 'bad'); assert.equal(cell(p, 4).level, 'good');
});
test('no status and no value: boxes stay blank', () => {
    n = 0;
    const p = buildModel([row('2026-11-02'), row('2026-11-03')], { ...base, hasStatus: false }).panels[0];
    assert.equal(cell(p, 2).level, 'none'); assert.deepEqual(cell(p, 2).rows, [0]); assert.equal(cell(p, 10).level, 'none');
});
test('which month a single-month view shows', () => {
    assert.equal(latestMonth(['2026-09', '2026-11', '2026-10'], '2026-11-27'), '2026-11');
    assert.equal(latestMonth(['2026-09', '2026-10'], '2026-11-27'), '2026-10');
    assert.equal(latestMonth(['2026-10', '2026-12', '2027-01'], '2026-11-27'), '2026-10');   // a calendar table that runs ahead
    assert.equal(latestMonth(['2027-01', '2027-02'], '2026-11-27'), '2027-01');
    assert.equal(latestMonth([], '2026-11-27'), null);
    n = 0;
    const m = buildModel([row('2026-09-10', 'Injury'), row('2026-12-24', 'Holiday')], base);
    assert.equal(m.panels.length, 1); assert.equal(m.panels[0].month, '2026-09'); assert.equal(m.monthsInData, 2);
    assert.equal(m.panels[0].cells[29].level, 'good'); assert.equal(m.panels[0].cells[30].level, 'outside');
});
test('all months: a continuous range, quiet months included', () => {
    n = 0;
    const m = buildModel([row('2026-08-10', 'Injury'), row('2026-11-03', 'Near miss')], { ...base, months: 'all' });
    assert.deepEqual(m.months, ['2026-08', '2026-09', '2026-10', '2026-11']);
    assert.deepEqual(m.panels.map(p => p.month), ['2026-08', '2026-09', '2026-10', '2026-11']);
    assert.ok(m.panels[1].cells.slice(0, 30).every(c => c.level === 'good'));
    assert.equal(m.hiddenPanels, 0);
    assert.deepEqual(m.counter, { days: 109, since: '2026-08-10', through: '2026-11-27' });
});
test('February in a leap year and in a normal year', () => {
    n = 0;
    const leap = buildModel([row('2028-02-10', 'Safe')], { ...base, today: '2028-03-01' }).panels[0];
    assert.equal(leap.cells[28].day, '2028-02-29'); assert.equal(leap.cells[29].level, 'outside'); assert.equal(leap.cells[30].level, 'outside');
    n = 0;
    const normal = buildModel([row('2027-02-10', 'Safe')], { ...base, today: '2027-03-01' }).panels[0];
    assert.equal(normal.cells[27].day, '2027-02-28'); assert.equal(normal.cells[28].level, 'outside');
    assert.equal(normal.cells.filter(c => c.level === 'outside').length, 3);
});
test('groups: one shape per group, or everything together', () => {
    n = 0;
    const rows = [row('2026-11-03', 'Injury', { group: 'North' }), row('2026-11-03', 'Safe', { group: 'South' }), row('2026-11-04', 'Near miss', { group: 'South' }), row('2026-11-05', 'Safe', { group: null })];
    const together = buildModel(rows, base);
    assert.equal(together.panels.length, 1); assert.equal(cell(together.panels[0], 3).level, 'bad'); assert.deepEqual(cell(together.panels[0], 3).rows, [0, 1]);
    assert.equal(together.groupsInData, 3);
    const split = buildModel(rows, { ...base, split: true });
    assert.deepEqual(split.groups, ['North', 'South', null]);
    assert.deepEqual(split.panels.map(p => p.key), ['g:North|2026-11', 'g:South|2026-11', '|2026-11']);
    assert.equal(cell(split.panels[0], 3).level, 'bad'); assert.equal(cell(split.panels[1], 3).level, 'good'); assert.equal(cell(split.panels[1], 4).level, 'warn');
    assert.equal(cell(split.panels[0], 4).level, 'good'); assert.equal(cell(split.panels[2], 5).level, 'good'); assert.deepEqual(cell(split.panels[2], 5).rows, [3]);
    // The counter covers every group.
    assert.equal(split.counter.since, '2026-11-03');
});
test('a blank group and a group called "" stay apart', () => {
    n = 0;
    const m = buildModel([row('2026-11-03', 'Injury', { group: '' }), row('2026-11-03', 'Safe', { group: null })], { ...base, split: true });
    assert.equal(m.panels.length, 2);
    assert.deepEqual(m.panels.map(p => cell(p, 3).level).sort(), ['bad', 'good']);
});
test('group order: explicit order first, then board order or alphabetical', () => {
    assert.deepEqual(orderGroups(['Cost', 'Safety', 'Delivery', 'Quality'], [], true), ['Safety', 'Quality', 'Delivery', 'Cost']);
    assert.deepEqual(orderGroups(['Cost', 'Safety', 'Delivery', 'Quality'], [], false), ['Cost', 'Delivery', 'Quality', 'Safety']);
    assert.deepEqual(orderGroups(['Plant 10', 'Plant 2', 'plant 1', null], [], false), ['plant 1', 'Plant 2', 'Plant 10', null]);
    assert.deepEqual(orderGroups(['Cost', 'Safety', 'Delivery', 'Quality'], ['quality', ' COST '], false), ['Quality', 'Cost', 'Delivery', 'Safety']);
    assert.deepEqual(orderGroups(['Zeta', 'People', 'Safety', 'Alpha'], [], true), ['Safety', 'People', 'Alpha', 'Zeta']);
});
test('letter from the group name', () => {
    n = 0;
    const rows = ['Safety', 'Quality', 'Delivery', 'Cost', 'Yield'].map(g => row('2026-11-03', 'Green', { group: g }));
    const m = buildModel(rows, { ...base, split: true, shape: 'auto' });
    assert.deepEqual(m.panels.map(p => p.shape), ['S', 'Q', 'D', 'C', 'cross']);
    assert.deepEqual(m.panels.map(p => p.group), ['Safety', 'Quality', 'Delivery', 'Cost', 'Yield']);
    // Without groups the automatic shape is the cross.
    assert.equal(buildModel(rows, { ...base, shape: 'auto' }).panels[0].shape, 'cross');
    assert.equal(buildModel(rows, { ...base, shape: 'Q' }).panels[0].shape, 'Q');
    assert.equal(buildModel(rows, { ...base, shape: 'nonsense' }).panels[0].shape, 'cross');
});
test('panel limit keeps the latest months and reports what is hidden', () => {
    n = 0;
    const rows = [row('2024-01-10', 'Safe'), row('2026-11-10', 'Safe')];
    const m = buildModel(rows, { ...base, months: 'all', maxPanels: 12 });
    assert.equal(m.panels.length, 12); assert.equal(m.panels[0].month, '2025-12'); assert.equal(m.panels[11].month, '2026-11'); assert.equal(m.hiddenPanels, 35 - 12);
    n = 0;
    const many = [];
    for (let g = 0; g < 10; g++) for (const month of ['2026-09', '2026-10', '2026-11']) many.push(row(month + '-05', 'Safe', { group: 'Site ' + g }));
    const g1 = buildModel(many, { ...base, months: 'all', split: true, maxPanels: 20 });
    assert.equal(g1.groups.length, 10); assert.deepEqual(g1.months, ['2026-10', '2026-11']); assert.equal(g1.panels.length, 20); assert.equal(g1.hiddenPanels, 10);
    const g2 = buildModel(many, { ...base, months: 'all', split: true, maxPanels: 4 });
    assert.equal(g2.groups.length, 4); assert.deepEqual(g2.months, ['2026-11']); assert.equal(g2.panels.length, 4); assert.equal(g2.hiddenPanels, 26);
});
test('rows without a valid date are counted and left out', () => {
    n = 0;
    const m = buildModel([row(null, 'Injury'), row('2026-11-03', 'Safe'), row(null, null)], base);
    assert.equal(m.rowsSkipped, 2); assert.equal(m.rowsRead, 3); assert.equal(m.panels.length, 1); assert.equal(m.counter.since, null);
    n = 0;
    const empty = buildModel([row(null, 'Injury')], base);
    assert.equal(empty.empty, true); assert.deepEqual(empty.panels, []); assert.equal(empty.counter, null);
    assert.equal(buildModel([], base).empty, true);
});
test('days-since counter', () => {
    n = 0;
    // No problem day in the data: days covered from the first month start through today.
    assert.deepEqual(buildModel([row('2026-11-03', 'Near miss')], base).counter, { days: 27, since: null, through: '2026-11-27' });
    // A past month: counted through the end of that month, not through today.
    n = 0;
    assert.deepEqual(buildModel([row('2026-10-12', 'Injury')], base).counter, { days: 19, since: '2026-10-12', through: '2026-10-31' });
    // An injury today.
    n = 0;
    assert.deepEqual(buildModel([row('2026-11-27', 'Injury')], base).counter, { days: 0, since: '2026-11-27', through: '2026-11-27' });
    // A planned future row never counts.
    n = 0;
    assert.deepEqual(buildModel([row('2026-11-20', 'Injury'), row('2026-11-29', 'Injury')], base).counter, { days: 7, since: '2026-11-20', through: '2026-11-27' });
    // Data only in the future: no counter.
    n = 0;
    assert.equal(buildModel([row('2027-01-05', 'Injury')], base).counter, null);
    // A future status row is still drawn.
    n = 0;
    assert.equal(cell(buildModel([row('2026-11-29', 'Holiday')], base).panels[0], 29).level, 'off');
});
test('unknown status text is shown as other, never as good', () => {
    n = 0;
    const m = buildModel([row('2026-11-03', 'Property damage')], base);
    assert.equal(cell(m.panels[0], 3).level, 'info'); assert.deepEqual(m.seen.info, ['Property damage']); assert.equal(m.present.info, true);
});
test('the same input always gives the same panels', () => {
    n = 0;
    const rows = [row('2026-11-03', 'Injury', { group: 'B' }), row('2026-10-03', 'Safe', { group: 'A' })];
    const o = { ...base, months: 'all', split: true };
    assert.deepEqual(buildModel(rows, o), buildModel([...rows].reverse(), o));
});
