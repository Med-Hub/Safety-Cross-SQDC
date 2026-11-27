const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../.core-build/core/options.js');
const { readTable, monthNames } = require('../.core-build/core/reader.js');

test('defaults: the free safety cross for the latest month, in traffic-light colours', () => {
    const o = O.normaliseOptions(undefined);
    assert.deepEqual(o, { ...O.DEFAULTS, keywords: { bad: [], warn: [], good: [], off: [] } });
    assert.equal(o.shape, 'cross'); assert.equal(o.months, 'latest'); assert.equal(o.palette, 'traffic'); assert.equal(o.emptyDays, 'auto');
    assert.deepEqual(O.proRequested(o, false), []);
});
test('malformed values fall back to defaults', () => {
    const o = O.normaliseOptions({ shape: 'hexagon', months: 5, perRow: 'many', legend: 'left', fontSize: 400, showTitle: 'yes', emptyDays: null, rest: 'monday', goal: 'middle', target: 'x', band: -3, palette: 'neon', colour_bad: 'javascript:alert(1)', label_bad: 7 });
    assert.equal(o.shape, 'cross'); assert.equal(o.months, 'latest'); assert.equal(o.perRow, 0); assert.equal(o.legend, 'bottom'); assert.equal(o.fontSize, 28);
    assert.equal(o.showTitle, true); assert.equal(o.emptyDays, 'auto'); assert.equal(o.rest, 'none'); assert.equal(o.goal, 'low'); assert.equal(o.target, 0); assert.equal(o.band, 0);
    assert.equal(o.palette, 'traffic'); assert.deepEqual(o.colours, {}); assert.deepEqual(o.labels, {});
});
test('valid values are kept and cleaned', () => {
    const o = O.normaliseOptions({ shape: 'Q', months: 'all', perRow: 6.4, groupOrder: ' Safety, Quality ;Delivery\nCost ', legend: 'off', fontSize: 9, showNumbers: false, showMarks: false, showCounter: false, emptyDays: 'blank', rest: 'frisat', badWords: 'Spill, Fire', goal: 'high', target: '0.95', band: 0.02, palette: 'cvd', colour_good: '#0a0', label_bad: '  Lost time injury  ', label_good: 'x'.repeat(90) });
    assert.equal(o.shape, 'Q'); assert.equal(o.months, 'all'); assert.equal(o.perRow, 6); assert.deepEqual(o.groupOrder, ['Safety', 'Quality', 'Delivery', 'Cost']);
    assert.equal(o.legend, 'off'); assert.equal(o.fontSize, 9); assert.equal(o.showNumbers, false); assert.equal(o.showMarks, false); assert.equal(o.showCounter, false);
    assert.equal(o.emptyDays, 'blank'); assert.equal(o.rest, 'frisat'); assert.deepEqual(O.REST_DAYS[o.rest], [5, 6]);
    assert.deepEqual(o.keywords.bad, ['spill', 'fire']); assert.equal(o.goal, 'high'); assert.equal(o.target, 0.95); assert.equal(o.band, 0.02);
    assert.equal(o.palette, 'cvd'); assert.deepEqual(o.colours, { good: '#00AA00' }); assert.equal(o.labels.bad, 'Lost time injury'); assert.equal(o.labels.good.length, 40);
    assert.equal(O.normaliseOptions({ shape: 'auto' }).shape, 'auto');
});
test('what counts as a paid feature', () => {
    const free = O.normaliseOptions({});
    assert.deepEqual(O.proRequested(free, true), ['groups']);
    assert.deepEqual(O.proRequested(O.normaliseOptions({ shape: 'S' }), false), ['shape']);
    assert.deepEqual(O.proRequested(O.normaliseOptions({ shape: 'auto', months: 'all' }), true), ['shape', 'months', 'groups']);
    // Colours, rules, names, legend, rest days and counters are all free.
    assert.deepEqual(O.proRequested(O.normaliseOptions({ palette: 'cvd', badWords: 'x', rest: 'satsun', label_bad: 'Injury', emptyDays: 'good', perRow: 3, goal: 'high', target: 5 }), false), []);
});
test('without a licence the free form is drawn and nothing else changes', () => {
    const wanted = O.normaliseOptions({ shape: 'D', months: 'all', palette: 'cvd', rest: 'satsun', label_bad: 'Injury' });
    const blocked = O.applyLicence(wanted, true, false);
    assert.deepEqual(blocked.blocked, ['shape', 'months', 'groups']); assert.equal(blocked.split, false);
    assert.equal(blocked.options.shape, 'cross'); assert.equal(blocked.options.months, 'latest');
    assert.equal(blocked.options.palette, 'cvd'); assert.equal(blocked.options.rest, 'satsun'); assert.equal(blocked.options.labels.bad, 'Injury');
    assert.equal(wanted.shape, 'D', 'the stored options are not modified');
    const licensed = O.applyLicence(wanted, true, true);
    assert.deepEqual(licensed.blocked, []); assert.equal(licensed.split, true); assert.equal(licensed.options.shape, 'D'); assert.equal(licensed.options.months, 'all');
    const freeUse = O.applyLicence(O.normaliseOptions({}), false, false);
    assert.deepEqual(freeUse.blocked, []); assert.equal(freeUse.split, false); assert.equal(freeUse.options.shape, 'cross');
    assert.equal(O.applyLicence(O.normaliseOptions({}), false, true).split, false);
});

const col = (displayName, roles, type = {}, extra = {}) => ({ displayName, roles: Object.fromEntries(roles.map(r => [r, true])), type, ...extra });
test('reads a plain incident table', () => {
    const table = {
        columns: [col('Date', ['date'], { dateTime: true }), col('Site', ['group'], { text: true }), col('Type', ['status'], { text: true }), col('Cost', ['tooltips'], { numeric: true }, { format: '€#,0' })],
        rows: [[new Date(2026, 10, 3), 'North', 'Near miss', 120], [new Date(2026, 10, 4, 15, 30), null, ' ', null], ['2026-11-05T00:00:00', 'South', 'Injury', 0]],
    };
    const r = readTable(table, 'en-GB');
    assert.deepEqual(r.bound, { date: true, status: true, value: false, target: false, group: true });
    assert.equal(r.dateProblem, null); assert.equal(r.statusIsMeasure, false);
    assert.deepEqual(r.rows, [
        { index: 0, day: '2026-11-03', group: 'North', status: 'Near miss', value: null, target: null },
        { index: 1, day: '2026-11-04', group: null, status: null, value: null, target: null },
        { index: 2, day: '2026-11-05', group: 'South', status: 'Injury', value: null, target: null },
    ]);
    assert.deepEqual(r.names, { date: 'Date', status: 'Type', value: '', target: '', group: 'Site' });
    assert.deepEqual(r.tooltips, [{ index: 3, name: 'Cost', format: '€#,0', isDate: false }]);
    assert.deepEqual(r.index, { status: 2, value: -1, target: -1, group: 1 });
});
test('reads measures, in any column order', () => {
    const table = {
        columns: [col('Target', ['target'], { numeric: true }, { isMeasure: true, format: '0.0%' }), col('OTD', ['value'], { numeric: true }, { isMeasure: true, format: '0.0%' }), col('Status', ['status'], { text: true }, { isMeasure: true }), col('Date', ['date'], { dateTime: true })],
        rows: [[0.95, 0.97, 'Green', new Date(2026, 10, 3)], [null, 'n/a', 7, new Date(2026, 10, 4)], [0.95, NaN, true, new Date(2026, 10, 5)]],
    };
    const r = readTable(table);
    assert.equal(r.statusIsMeasure, true); assert.deepEqual(r.formats, { value: '0.0%', target: '0.0%' });
    assert.deepEqual(r.rows[0], { index: 0, day: '2026-11-03', group: null, status: 'Green', value: 0.97, target: 0.95 });
    assert.deepEqual(r.rows[1], { index: 1, day: '2026-11-04', group: null, status: '7', value: null, target: null });
    assert.deepEqual(r.rows[2], { index: 2, day: '2026-11-05', group: null, status: 'true', value: null, target: 0.95 });
});
test('no Date field, or a Date field that is not a date', () => {
    assert.equal(readTable({ columns: [col('Type', ['status'])], rows: [['x']] }).dateProblem, 'missing');
    assert.equal(readTable(null).dateProblem, 'missing'); assert.deepEqual(readTable(undefined).rows, []);
    const text = readTable({ columns: [col('Month', ['date'], { text: true })], rows: [['November'], ['December']] });
    assert.equal(text.dateProblem, 'type'); assert.equal(text.rows.length, 2); assert.equal(text.rows[0].day, null);
    const some = readTable({ columns: [col('Date', ['date'], { dateTime: true })], rows: [[null], [new Date(2026, 10, 3)]] });
    assert.equal(some.dateProblem, null); assert.deepEqual(some.rows.map(r => r.day), [null, '2026-11-03']);
    assert.equal(readTable({ columns: [col('Date', ['date'], { dateTime: true })], rows: [] }).dateProblem, null);
});
test('a date hierarchy with year, month and day is rebuilt', () => {
    const table = {
        columns: [col('Year', ['date'], { integer: true }), col('Quarter', ['date'], { text: true }), col('Month', ['date'], { text: true }), col('Day', ['date'], { integer: true }), col('Type', ['status'], { text: true })],
        rows: [[2026, 'Qtr 4', 'November', 3, 'Injury'], [2026, 'Qtr 4', 'November', 12, 'Safe'], [2026, 'Qtr 1', 'February', 30, 'Safe']],
    };
    const r = readTable(table, 'en-US');
    assert.equal(r.dateProblem, null);
    assert.deepEqual(r.rows.map(x => x.day), ['2026-11-03', '2026-11-12', null]);     // 30 February does not exist
    // Dutch month names in a Dutch report, short names, and numeric months.
    const dutch = readTable({ columns: [col('Jaar', ['date']), col('Maand', ['date']), col('Dag', ['date'])], rows: [[2026, 'maart', 5], [2026, 'mei', 6]] }, 'nl-NL');
    assert.deepEqual(dutch.rows.map(x => x.day), ['2026-03-05', '2026-05-06']);
    const short = readTable({ columns: [col('Year', ['date']), col('Month', ['date']), col('Day', ['date'])], rows: [[2026, 'Sep', 5], [2026, 'Dec.', 6]] }, 'en-US');
    assert.deepEqual(short.rows.map(x => x.day), ['2026-09-05', '2026-12-06']);
    const numeric = readTable({ columns: [col('Year', ['date']), col('MonthNo', ['date']), col('Day', ['date'])], rows: [[2026, 11, 3], [2026, 2, 28]] }, 'en-US');
    assert.deepEqual(numeric.rows.map(x => x.day), ['2026-11-03', '2026-02-28']);
});
test('a hierarchy without the day level cannot be used, and says so', () => {
    const table = { columns: [col('Year', ['date']), col('Quarter', ['date']), col('Month', ['date'])], rows: [[2026, 'Qtr 4', 'November'], [2026, 'Qtr 4', 'December']] };
    assert.equal(readTable(table, 'en-US').dateProblem, 'hierarchy');
    assert.equal(readTable({ columns: [col('Year', ['date']), col('Month', ['date'])], rows: [[2026, 'November']] }, 'en-US').dateProblem, 'hierarchy');
});
test('a real date column next to other date-role columns wins', () => {
    const table = { columns: [col('Year', ['date'], { integer: true }), col('Date', ['date'], { dateTime: true })], rows: [[2026, new Date(2026, 10, 3)]] };
    assert.deepEqual(readTable(table).rows.map(x => x.day), ['2026-11-03']);
});
test('month names', () => {
    const names = monthNames('nl-NL');
    assert.equal(names.get('maart'), 3); assert.equal(names.get('march'), 3); assert.equal(names.get('mrt'), 3); assert.equal(names.get('dec'), 12);
    assert.equal(monthNames('not a locale !!').get('january'), 1);
    assert.equal(monthNames(undefined).get('oct'), 10);
});
test('group values that are dates or numbers become text', () => {
    const table = { columns: [col('Date', ['date'], { dateTime: true }), col('Line', ['group'])], rows: [[new Date(2026, 10, 3), 4], [new Date(2026, 10, 4), new Date(2026, 0, 1)], [new Date(2026, 10, 5), '']] };
    assert.deepEqual(readTable(table).rows.map(x => x.group), ['4', '2026-01-01', null]);
});
