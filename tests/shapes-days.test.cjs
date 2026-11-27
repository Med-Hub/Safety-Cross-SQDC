const test = require('node:test');
const assert = require('node:assert/strict');
const { SHAPES, SHAPE_IDS, LETTER_IDS, BOXES, shapeForName, boardRank, neighbour, isShapeId } = require('../.core-build/core/shapes.js');
const D = require('../.core-build/core/days.js');

test('every shape has exactly 31 boxes numbered in reading order', () => {
    assert.equal(BOXES, 31);
    assert.deepEqual([...SHAPE_IDS], ['cross', 'S', 'Q', 'D', 'C', 'P', 'M', 'I', 'E']);
    for (const id of SHAPE_IDS) {
        const shape = SHAPES[id];
        assert.equal(shape.cells.length, 31, id);
        shape.cells.forEach((cell, i) => {
            assert.equal(cell.day, i + 1, id);
            assert.ok(cell.col >= 0 && cell.col < shape.cols && cell.row >= 0 && cell.row < shape.rows, id);
            if (i) {
                const before = shape.cells[i - 1];
                assert.ok(cell.row > before.row || (cell.row === before.row && cell.col > before.col), `${id} reading order at ${i + 1}`);
            }
        });
        const seen = new Set(shape.cells.map(c => c.col + ',' + c.row));
        assert.equal(seen.size, 31, id + ' has no duplicate boxes');
        // Every column and row of the grid is used, so shapes are tightly framed.
        for (let col = 0; col < shape.cols; col++) assert.ok(shape.cells.some(c => c.col === col), `${id} column ${col}`);
        for (let row = 0; row < shape.rows; row++) assert.ok(shape.cells.some(c => c.row === row), `${id} row ${row}`);
    }
});
test('the cross is a plus: 3 wide arms, 7 wide bar, symmetric left to right', () => {
    const cross = SHAPES.cross;
    assert.equal(cross.cols, 7); assert.equal(cross.rows, 7);
    const row = r => cross.cells.filter(c => c.row === r).map(c => c.col);
    assert.deepEqual(row(0), [2, 3, 4]); assert.deepEqual(row(1), [2, 3, 4]);
    for (const r of [2, 3, 4]) assert.deepEqual(row(r), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(row(5), [2, 3, 4]); assert.deepEqual(row(6), [3]);
    assert.equal(cross.cells[0].day, 1); assert.deepEqual([cross.cells[30].col, cross.cells[30].row], [3, 6]);
});
test('letter shapes: seven by seven except the narrow I', () => {
    for (const id of LETTER_IDS) {
        if (id === 'I') { assert.equal(SHAPES.I.cols, 5); assert.equal(SHAPES.I.rows, 9); }
        else { assert.equal(SHAPES[id].cols, 7, id); assert.equal(SHAPES[id].rows, 7, id); }
    }
});
test('group names choose letters, ignoring case, spaces and accents', () => {
    assert.equal(shapeForName('Safety'), 'S'); assert.equal(shapeForName('  quality'), 'Q');
    assert.equal(shapeForName('Delivery'), 'D'); assert.equal(shapeForName('cost'), 'C');
    assert.equal(shapeForName('Équipe'), 'E'); assert.equal(shapeForName('People'), 'P');
    assert.equal(shapeForName('Morale'), 'M'); assert.equal(shapeForName('Inventory'), 'I');
    assert.equal(shapeForName('Production'), 'P');
    assert.equal(shapeForName('Yield'), null); assert.equal(shapeForName(''), null); assert.equal(shapeForName(null), null);
    assert.equal(shapeForName('7S audit'), null);
    assert.ok(boardRank('Safety') < boardRank('Quality') && boardRank('Quality') < boardRank('Delivery') && boardRank('Delivery') < boardRank('Cost'));
    assert.equal(boardRank('Zebra'), 8);
    assert.ok(isShapeId('cross') && isShapeId('Q') && !isShapeId('auto') && !isShapeId('X') && !isShapeId(3));
});
test('arrow keys move to the nearest box and stop at the edge', () => {
    const cross = SHAPES.cross;
    assert.equal(neighbour(cross, 1, 1, 0), 2);      // right along the top arm
    assert.equal(neighbour(cross, 3, 1, 0), 3);      // right edge of the arm: stay
    assert.equal(neighbour(cross, 1, -1, 0), 1);     // left edge: stay
    assert.equal(neighbour(cross, 1, 0, 1), 4);      // down the arm
    assert.equal(neighbour(cross, 4, 0, 1), 9);      // from the arm into the bar (col 2 row 2 is day 9)
    assert.equal(neighbour(cross, 7, 0, -1), 7);     // bar end has nothing above in its column
    assert.equal(neighbour(cross, 7, 0, 1), 14);     // down the first column of the bar
    assert.equal(neighbour(cross, 7, 1, 0), 8);
    assert.equal(neighbour(cross, 29, 0, 1), 31);    // bottom arm centre to the last box
    assert.equal(neighbour(cross, 31, 0, 1), 31);
    assert.equal(neighbour(cross, 31, 0, -1), 29);
    assert.equal(neighbour(cross, 99, 1, 0), 99);
    // Every box of every shape is reachable from box 1 with the arrow keys.
    for (const id of SHAPE_IDS) {
        const shape = SHAPES[id], reached = new Set([1]), queue = [1];
        while (queue.length) {
            const day = queue.pop();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = neighbour(shape, day, dx, dy); if (!reached.has(n)) { reached.add(n); queue.push(n); } }
        }
        assert.equal(reached.size, 31, id + ' fully reachable');
    }
});

test('calendar days are wall-clock days, never UTC instants', () => {
    assert.equal(D.localDay(new Date(2026, 10, 1, 0, 0, 0)), '2026-11-01');
    assert.equal(D.localDay(new Date(2026, 10, 30, 23, 59, 59)), '2026-11-30');
    assert.equal(D.hostDay(new Date(2026, 0, 1)), '2026-01-01');
    assert.equal(D.hostDay('2026-11-27'), '2026-11-27');
    assert.equal(D.hostDay('2026-11-27T23:30:00'), '2026-11-27');
    assert.equal(D.hostDay('2026-11-27 08:00'), '2026-11-27');
    assert.equal(D.hostDay(null), null); assert.equal(D.hostDay(undefined), null); assert.equal(D.hostDay(''), null);
    assert.equal(D.hostDay('27/11/2026'), null); assert.equal(D.hostDay(46000), null); assert.equal(D.hostDay('2026-02-30'), null);
    assert.equal(D.hostDay(new Date(NaN)), null); assert.equal(D.hostDay({}), null);
    const zoned = D.hostDay('2026-11-27T12:00:00Z');
    assert.equal(zoned, D.localDay(new Date('2026-11-27T12:00:00Z')));
});
test('month arithmetic', () => {
    assert.equal(D.daysInMonth(2026, 2), 28); assert.equal(D.daysInMonth(2028, 2), 29); assert.equal(D.daysInMonth(2100, 2), 28); assert.equal(D.daysInMonth(2000, 2), 29);
    assert.equal(D.daysInMonth(2026, 4), 30); assert.equal(D.daysInMonth(2026, 12), 31);
    assert.ok(D.validDay('2028-02-29')); assert.ok(!D.validDay('2026-02-29')); assert.ok(!D.validDay('2026-13-01')); assert.ok(!D.validDay('2026-1-1')); assert.ok(!D.validDay(20260101));
    assert.equal(D.monthKey('2026-11-27'), '2026-11');
    assert.equal(D.nextMonth('2026-12'), '2027-01'); assert.equal(D.nextMonth('2026-01', -1), '2025-12'); assert.equal(D.nextMonth('2026-05', 8), '2027-01');
    assert.deepEqual(D.monthRange('2026-11', '2027-02'), ['2026-11', '2026-12', '2027-01', '2027-02']);
    assert.deepEqual(D.monthRange('2026-11', '2026-11'), ['2026-11']); assert.deepEqual(D.monthRange('2026-12', '2026-11'), []);
    assert.equal(D.diffDays('2026-11-20', '2026-11-27'), 7); assert.equal(D.diffDays('2026-12-31', '2027-01-01'), 1); assert.equal(D.diffDays('2026-03-28', '2026-03-30'), 2);
    assert.equal(D.weekday('2026-11-27'), 5);   // a Friday
    assert.equal(D.weekday('2026-11-29'), 0);   // a Sunday
    assert.equal(D.weekday('1970-01-01'), 4); assert.equal(D.weekday('1969-12-31'), 3);
    assert.equal(D.noon('2026-11-27').getDate(), 27); assert.equal(D.noon('2026-11-27').getHours(), 12);
    assert.equal(D.dayKey(987, 3, 4), '0987-03-04');
});
