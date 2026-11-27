const test = require('node:test');
const assert = require('node:assert/strict');
const { EN, NL, translator, tableFor } = require('../.core-build/i18n/strings.js');

test('Dutch has every English text, with the same placeholders', () => {
    assert.deepEqual(Object.keys(NL).sort(), Object.keys(EN).sort());
    for (const key of Object.keys(EN)) {
        assert.ok(EN[key].trim() && NL[key].trim(), key);
        const holes = text => (text.match(/\{\d+\}/g) || []).sort().join();
        assert.equal(holes(NL[key]), holes(EN[key]), key);
    }
});
test('the licence tooltip fits Microsoft\'s 500 character limit', () => {
    for (const table of [EN, NL]) assert.ok(table.Lic_blocked.length <= 500);
});
test('the visual never shows its own purchase prompts', () => {
    for (const table of [EN, NL]) for (const [key, text] of Object.entries(table)) {
        assert.doesNotMatch(text, /https?:|www\.|buy now|purchase|€|\$|koop nu|aanschaffen/i, key);
    }
});
test('locale choice and placeholders', () => {
    assert.equal(tableFor('nl-NL'), NL); assert.equal(tableFor('nl'), NL); assert.equal(tableFor('NL-be'), NL);
    assert.equal(tableFor('en-US'), EN); assert.equal(tableFor('nlx'), EN); assert.equal(tableFor(undefined), EN); assert.equal(tableFor('de-DE'), EN);
    const t = translator('en-GB');
    assert.equal(t('Counter_since', 'Injury'), 'days since last Injury');
    assert.equal(t('Note_skipped', 3), '3 rows without a valid date were left out.');
    assert.equal(t('More', 2), '+2 more');
    assert.equal(t('Level_good'), 'Good');
    assert.equal(translator('nl-NL')('Level_good'), 'Goed');
    assert.equal(t('Title_allGroups'), '{0} · all groups', 'a missing value leaves the placeholder visible rather than "undefined"');
    assert.equal(t('NoSuchKey'), 'NoSuchKey');
});
test('the host localization manager is used, with safe fallbacks', () => {
    const host = translator('de-DE', key => (key === 'Level_good' ? 'Gut' : key));
    assert.equal(host('Level_good'), 'Gut');
    assert.equal(host('Level_bad'), 'Problem', 'a key the host does not know falls back to English');
    assert.equal(translator('en-US', () => { throw new Error('host'); })('Level_good'), 'Good');
    assert.equal(translator('en-US', () => '')('Level_good'), 'Good');
    assert.equal(translator('en-US', () => null)('Note_skipped', 2), '2 rows without a valid date were left out.');
    // Belgian Dutch: the host only has nl-NL and would answer in English.
    assert.equal(translator('nl-BE', () => 'Good')('Level_good'), 'Goed');
    assert.equal(translator('fr-FR', key => (key === 'More' ? '+{0} de plus' : key))('More', 3), '+3 de plus');
});
