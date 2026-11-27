const test = require('node:test');
const assert = require('node:assert/strict');
const { decimalsOf, formatNumber } = require('../.core-build/core/format.js');

test('decimals are read from a Power BI format string', () => {
    assert.equal(decimalsOf('0.00'), 2); assert.equal(decimalsOf('#,0'), 0); assert.equal(decimalsOf('0.0%'), 1); assert.equal(decimalsOf('#,0.###'), 3);
    assert.equal(decimalsOf('0.00;(0.00)'), 2); assert.equal(decimalsOf('€ #,0.0'), 1);
    assert.equal(decimalsOf('General'), null); assert.equal(decimalsOf(''), null); assert.equal(decimalsOf(undefined), null); assert.equal(decimalsOf(null), null);
});
test('numbers are formatted in the report language', () => {
    assert.equal(formatNumber(0.973, '0.0%', 'en-US'), '97.3%');
    assert.equal(formatNumber(0.95, '0%', 'en-US'), '95%');
    assert.equal(formatNumber(1234.5, '#,0.00', 'en-US'), '1,234.50');
    assert.equal(formatNumber(1234.5, '#,0.00', 'nl-NL'), '1.234,50');
    assert.equal(formatNumber(3, undefined, 'en-US'), '3');
    assert.equal(formatNumber(3.14159, undefined, 'en-US'), '3.14');
    assert.equal(formatNumber(2, '0', 'en-US'), '2');
    assert.equal(formatNumber(0.5, '%', 'en-US'), '50%');
    assert.equal(formatNumber(NaN, '0', 'en-US'), ''); assert.equal(formatNumber(Infinity, '0', 'en-US'), '');
    assert.equal(formatNumber(1.5, '0.0', 'not a locale !!'), '1.5');
    assert.equal(formatNumber(1.123456789, '0.000000000000', 'en-US'), '1.123457', 'decimals are capped');
});
