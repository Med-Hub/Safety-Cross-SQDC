const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../.core-build/core/status.js');
const none = { bad: [], warn: [], good: [], off: [] };

test('built-in words classify common safety statuses', () => {
    const cases = {
        'Lost time injury': 'bad', 'LTI': 'bad', 'Recordable incident': 'bad', 'Medical treatment': 'bad', 'Accident': 'bad', 'Red': 'bad',
        'Near miss': 'warn', 'Near-miss': 'warn', 'First aid': 'warn', 'First-Aid case': 'warn', 'Incident': 'warn', 'Amber': 'warn', 'Unsafe condition': 'warn',
        'Safe': 'good', 'No incident': 'good', 'No injury': 'good', 'OK': 'good', 'Green': 'good', 'On target': 'good', 'On time': 'good', 'None': 'good',
        'Holiday': 'off', 'Plant closed': 'off', 'No work': 'off', 'Weekend': 'off',
        'Ongeval met verzuim': 'bad', 'Bijna-ongeval': 'warn', 'EHBO': 'warn', 'Veilig': 'good', 'Geen incident': 'good', 'Feestdag': 'off',
        'Property damage': 'info', 'Audit': 'info', 'Kaizen': 'info',
    };
    for (const [text, level] of Object.entries(cases)) assert.equal(S.classifyText(text, none), level, text);
});
test('the longest phrase wins, so negations and specific phrases are respected', () => {
    assert.equal(S.classifyText('No injury', none), 'good');
    assert.equal(S.classifyText('Injury', none), 'bad');
    assert.equal(S.classifyText('Lost time incident', none), 'bad');
    assert.equal(S.classifyText('Incident - first aid', none), 'warn');
    assert.equal(S.classifyText('Not OK', none), 'bad');
    assert.equal(S.classifyText('Off target', none), 'bad');
    assert.equal(S.classifyText('Late delivery', none), 'bad');
    // Equal length: the more severe meaning wins.
    assert.equal(S.classifyText('No injury, near miss', none), 'warn');
});
test('words match whole words only', () => {
    assert.equal(S.classifyText('Reduced hours', none), 'info');      // not "red"
    assert.equal(S.classifyText('Broken tool', none), 'info');         // not "ok"
    assert.equal(S.classifyText('Translated', none), 'info');          // not "late"
    assert.equal(S.classifyText('Unsafely stacked', none), 'info');    // not "unsafe" or "safe"
});
test('blank status is no status', () => {
    for (const blank of [null, undefined, '', '   ', ' - ']) assert.equal(S.classifyText(blank, none), null);
    assert.equal(S.classifyText(0, none), 'info');
});
test("the author's words win over the built-in words", () => {
    const user = { bad: S.parseKeywords('property damage; spill'), warn: S.parseKeywords('Minor injury, observation'), good: S.parseKeywords('incident'), off: S.parseKeywords('audit') };
    assert.equal(S.classifyText('Property damage', user), 'bad');
    assert.equal(S.classifyText('Minor injury', user), 'warn');       // built-in "injury" would say bad
    assert.equal(S.classifyText('Incident', user), 'good');           // overrides built-in warn
    assert.equal(S.classifyText('Audit day', user), 'off');
    assert.equal(S.classifyText('Injury', user), 'bad');              // falls back to built-in
    assert.equal(S.classifyText('Chemical SPILL', user), 'bad');
});
test('keyword lists are normalised and deduplicated', () => {
    assert.deepEqual(S.parseKeywords(' Injury,  LOST-time ;injury\nÉcart , '), ['injury', 'lost time', 'ecart']);
    assert.deepEqual(S.parseKeywords(''), []); assert.deepEqual(S.parseKeywords(null), []); assert.deepEqual(S.parseKeywords(',;'), []);
    assert.equal(S.normaliseText('  Bijna-Ongeval!! '), 'bijna ongeval');
});
test('numbers against a target, lower is better', () => {
    assert.equal(S.classifyValue(0, 0, 'low', 0), 'good');
    assert.equal(S.classifyValue(1, 0, 'low', 0), 'bad');
    assert.equal(S.classifyValue(-1, 0, 'low', 0), 'good');
    assert.equal(S.classifyValue(2, 2, 'low', 1), 'good');
    assert.equal(S.classifyValue(3, 2, 'low', 1), 'warn');
    assert.equal(S.classifyValue(3.5, 2, 'low', 1), 'bad');
    assert.equal(S.classifyValue(0.30000000000000004, 0.3, 'low', 0), 'good');   // 0.1 + 0.2
});
test('numbers against a target, higher is better', () => {
    assert.equal(S.classifyValue(0.98, 0.98, 'high', 0.02), 'good');
    assert.equal(S.classifyValue(0.99, 0.98, 'high', 0.02), 'good');
    assert.equal(S.classifyValue(0.97, 0.98, 'high', 0.02), 'warn');
    assert.equal(S.classifyValue(0.96, 0.98, 'high', 0.02), 'warn');
    assert.equal(S.classifyValue(0.95, 0.98, 'high', 0.02), 'bad');
    assert.equal(S.classifyValue(97, 98, 'high', 0), 'bad');
});
test('missing or unusable numbers have no level', () => {
    for (const value of [null, undefined, NaN, Infinity, -Infinity]) assert.equal(S.classifyValue(value, 0, 'low', 0), null);
    assert.equal(S.classifyValue(1, NaN, 'low', 0), null);
    assert.equal(S.classifyValue(1, 0, 'low', -5), 'bad');     // a negative margin is no margin
    assert.equal(S.classifyValue(1, 0, 'low', NaN), 'bad');
});
test('worst level wins', () => {
    assert.equal(S.worse('good', 'bad'), 'bad'); assert.equal(S.worse('bad', 'good'), 'bad'); assert.equal(S.worse('warn', 'info'), 'warn');
    assert.equal(S.worse('off', 'good'), 'good'); assert.equal(S.worse(null, 'off'), 'off'); assert.equal(S.worse('info', null), 'info'); assert.equal(S.worse(null, null), null);
    assert.deepEqual([...S.LEVELS].sort((a, b) => S.SEVERITY[b] - S.SEVERITY[a]), ['bad', 'warn', 'info', 'good', 'off']);
});
