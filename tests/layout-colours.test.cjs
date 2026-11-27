const test = require('node:test');
const assert = require('node:assert/strict');
const { computeLayout, MIN_CELL } = require('../.core-build/core/layout.js');
const C = require('../.core-build/core/colours.js');
const seven = { cols: 7, rows: 7 };
const input = (over = {}) => ({ width: 600, height: 400, panels: [seven], monthsPerGroup: 0, showTitle: true, showSummary: true, reserved: 0, perRow: 0, fontSize: 12, ...over });
const fits = (l, i) => {
    const maxCols = Math.max(...i.panels.map(p => p.cols)), maxRows = Math.max(...i.panels.map(p => p.rows));
    const shapeW = maxCols * l.cell + (maxCols - 1) * l.gap, shapeH = maxRows * l.cell + (maxRows - 1) * l.gap;
    assert.ok(shapeW + l.pad * 2 <= l.panelWidth, `shape ${shapeW} + padding fits panel width ${l.panelWidth}`);
    assert.ok(l.columns * l.panelWidth + (l.columns - 1) * l.panelGap <= i.width, 'panels fit the width');
    if (!l.scroll) {
        assert.ok(shapeH + l.titleHeight + l.summaryHeight + l.pad * 2 <= l.panelHeight + 0.001, `shape ${shapeH} fits panel height ${l.panelHeight}`);
        assert.ok(l.contentHeight <= i.height - i.reserved, 'content fits the height');
    }
};

test('one panel uses the space and never overflows', () => {
    for (const [width, height] of [[600, 400], [300, 300], [1280, 720], [200, 500], [900, 180], [120, 120], [60, 60]]) {
        const i = input({ width, height });
        const l = computeLayout(i);
        assert.equal(l.columns, 1); assert.equal(l.rows, 1);
        fits(l, i);
        assert.ok(l.cell >= 1);
    }
    const big = computeLayout(input({ width: 1280, height: 720 }));
    assert.ok(big.cell >= 70, 'a large visual gets large boxes');
    assert.ok(big.numberFont >= 20 && big.numberFont <= 22); assert.equal(big.marks, true);
});
test('small boxes drop numbers, then marks', () => {
    const small = computeLayout(input({ width: 120, height: 120, showSummary: false }));
    assert.ok(small.cell < 14); assert.equal(small.numberFont, 0);
    const tiny = computeLayout(input({ width: 90, height: 90, showSummary: false, showTitle: false }));
    assert.ok(tiny.cell < 12); assert.equal(tiny.marks, false);
});
test('twelve months arrange themselves to the space', () => {
    const year = Array(12).fill(seven);
    const wide = input({ width: 1280, height: 560, panels: year });
    const l = computeLayout(wide);
    assert.equal(l.columns, 6); assert.equal(l.rows, 2); fits(l, wide);
    const tall = input({ width: 400, height: 900, panels: year });
    const t = computeLayout(tall);
    assert.ok(t.columns <= 3); fits(t, tall);
    const square = input({ width: 800, height: 800, panels: year });
    const s = computeLayout(square);
    assert.ok(s.columns === 3 || s.columns === 4); fits(s, square);
});
test('a group-by-month board puts one group on each row', () => {
    const i = input({ width: 1280, height: 720, panels: Array(16).fill(seven), monthsPerGroup: 4 });
    const l = computeLayout(i);
    assert.equal(l.columns, 4); assert.equal(l.rows, 4); fits(l, i);
});
test('panels per row can be fixed', () => {
    const i = input({ width: 1000, height: 600, panels: Array(8).fill(seven), perRow: 2 });
    const l = computeLayout(i);
    assert.equal(l.columns, 2); assert.equal(l.rows, 4); fits(l, i);
    assert.equal(computeLayout(input({ panels: Array(3).fill(seven), perRow: 10 })).columns, 3);
});
test('too many panels: readable boxes and vertical scrolling', () => {
    const i = input({ width: 320, height: 200, panels: Array(72).fill(seven) });
    const l = computeLayout(i);
    assert.equal(l.scroll, true); assert.ok(l.cell >= MIN_CELL); assert.ok(l.contentHeight > 200); fits(l, i);
});
test('the narrow I shape and mixed shapes fit', () => {
    const i = input({ width: 500, height: 300, panels: [seven, { cols: 5, rows: 9 }, seven] });
    const l = computeLayout(i);
    fits(l, i); assert.equal(l.columns, 3);
});
test('header and legend height is reserved', () => {
    const free = computeLayout(input({ width: 800, height: 400 }));
    const reserved = computeLayout(input({ width: 800, height: 400, reserved: 80 }));
    assert.ok(reserved.cell < free.cell);
});
test('hiding titles and counts gives the boxes more room', () => {
    const withText = computeLayout(input({ width: 800, height: 300 }));
    const bare = computeLayout(input({ width: 800, height: 300, showTitle: false, showSummary: false }));
    assert.ok(bare.cell > withText.cell); assert.equal(bare.titleHeight, 0); assert.equal(bare.summaryHeight, 0);
});
test('degenerate sizes do not throw', () => {
    for (const size of [[0, 0], [1, 1], [NaN, NaN], [-5, 10]]) {
        const l = computeLayout(input({ width: size[0] || 0, height: size[1] || 0, panels: [] }));
        assert.ok(Number.isFinite(l.cell) && l.cell >= 1);
    }
});

test('theme colours come from the host palette with safe fallbacks', () => {
    assert.deepEqual(C.readTheme(null), { ...C.DEFAULT_THEME });
    const palette = { foreground: { value: '#111111' }, background: { value: '#fafafa' }, positive: { value: '#00aa00' }, negative: { value: 'red' }, neutral: { value: '#abc' }, getColor: () => ({ value: '#123456' }) };
    const t = C.readTheme(palette);
    assert.equal(t.foreground, '#111111'); assert.equal(t.background, '#FAFAFA'); assert.equal(t.positive, '#00AA00');
    assert.equal(t.negative, C.DEFAULT_THEME.negative);       // not a hex colour: fallback
    assert.equal(t.neutral, '#AABBCC'); assert.equal(t.accent, '#123456'); assert.equal(t.highContrast, null);
    assert.equal(C.readTheme({ getColor() { throw new Error('host'); } }).accent, C.DEFAULT_THEME.accent);
});
test('colour normalisation', () => {
    assert.equal(C.normaliseColour('#abc'), '#AABBCC'); assert.equal(C.normaliseColour(' #A1b2C3 '), '#A1B2C3'); assert.equal(C.normaliseColour('#A1B2C3FF'), '#A1B2C3');
    for (const bad of ['red', '#12', '#GGGGGG', '', null, 5, 'rgb(1,2,3)', 'url(x)']) assert.equal(C.normaliseColour(bad), null);
});
test('text on every palette colour is readable (4.5:1)', () => {
    for (const palette of ['theme', 'traffic', 'cvd']) {
        const colours = C.resolveColours(C.DEFAULT_THEME, palette, {});
        for (const level of ['good', 'warn', 'bad', 'info', 'off']) {
            const box = colours.level[level];
            assert.ok(C.contrast(box.fill, box.text) >= 4.5, `${palette} ${level}: ${box.fill} on ${box.text} = ${C.contrast(box.fill, box.text).toFixed(2)}`);
        }
        assert.ok(C.contrast(colours.none.border, colours.background) >= 3, 'empty box outline is visible');
        assert.ok(C.contrast(colours.none.text, colours.none.fill) >= 4.5);
    }
});
test('author colours override the palette and keep readable text', () => {
    const colours = C.resolveColours(C.DEFAULT_THEME, 'traffic', { bad: '#000000', good: '#ffff00', warn: 'nonsense', off: '#222222' });
    assert.equal(colours.level.bad.fill, '#000000'); assert.equal(colours.level.bad.text, '#FFFFFF');
    assert.equal(C.textOn('#D64554'), '#000000');             // mid-tone: only pure black reaches 4.5:1
    assert.equal(colours.level.good.fill, '#FFFF00'); assert.equal(colours.level.good.text, '#1B1B1B');
    assert.equal(colours.level.warn.fill, '#F2C811');           // invalid override ignored
    assert.ok(C.contrast(colours.level.off.fill, colours.level.off.text) >= 4.5);
});
test('the three statuses differ clearly in lightness in the colour-blind palette', () => {
    const { level } = C.resolveColours(C.DEFAULT_THEME, 'cvd', {});
    const l = ['good', 'warn', 'bad'].map(k => C.luminance(level[k].fill));
    assert.ok(C.contrast(level.warn.fill, level.good.fill) >= 1.5 && C.contrast(level.good.fill, level.bad.fill) >= 1.5, l.join(' '));
});
test('dark themes keep outlines and text readable', () => {
    const dark = { ...C.DEFAULT_THEME, foreground: '#F3F2F1', background: '#1F1F1F', secondary: '#C8C6C4' };
    const colours = C.resolveColours(dark, 'theme', {});
    assert.ok(C.contrast(colours.none.border, colours.background) >= 3);
    assert.ok(C.contrast(colours.level.off.text, colours.level.off.fill) >= 4.5);
    assert.ok(C.contrast(colours.future.text, colours.future.fill) >= 4.5);
});
test('high contrast uses system colours only and separates statuses without hue', () => {
    const hc = C.readTheme({ isHighContrast: true, foreground: { value: '#FFFFFF' }, background: { value: '#000000' }, foregroundSelected: { value: '#00FFFF' }, hyperlink: { value: '#FFFF00' } });
    const colours = C.resolveColours(hc, 'traffic', { bad: '#FF0000' });
    assert.equal(colours.highContrast, true); assert.equal(colours.ring, '#00FFFF');
    const used = new Set();
    for (const box of [...Object.values(colours.level), colours.none, colours.pending, colours.future]) { used.add(box.fill); used.add(box.text); used.add(box.border); }
    assert.deepEqual([...used].sort(), ['#000000', '#FFFFFF']);
    assert.equal(colours.level.bad.fill, '#FFFFFF'); assert.equal(colours.level.bad.text, '#000000');
    assert.ok(colours.level.warn.borderWidth > colours.level.good.borderWidth);
    assert.equal(colours.future.borderStyle, 'dashed');
});
test('mixing colours', () => {
    assert.equal(C.mix('#000000', '#FFFFFF', 0.5), '#808080'); assert.equal(C.mix('#FF0000', '#0000FF', 1), '#FF0000'); assert.equal(C.mix('#FF0000', '#0000FF', 0), '#0000FF');
    assert.equal(C.textOn('#FFFFFF'), '#1B1B1B'); assert.equal(C.textOn('#000000'), '#FFFFFF');
});
