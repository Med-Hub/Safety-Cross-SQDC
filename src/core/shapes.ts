/** The day-box shapes. Every shape has exactly 31 boxes, numbered 1..31 in
 * reading order (left to right, top to bottom), so box n is always day n of
 * the month. Months shorter than 31 days leave the last boxes unused.
 *
 * '#' is a day box, '.' is empty space. The masks are data, not drawings of
 * any existing product: a plus-shaped cross and block capital letters.
 */
export type ShapeId = 'cross' | 'S' | 'Q' | 'D' | 'C' | 'P' | 'M' | 'I' | 'E';
export interface ShapeCell { readonly day: number; readonly col: number; readonly row: number }
export interface Shape {
    readonly id: ShapeId;
    readonly cols: number;
    readonly rows: number;
    readonly cells: readonly ShapeCell[];
}
export const BOXES = 31;

const MASKS: Record<ShapeId, readonly string[]> = {
    cross: ['..###..', '..###..', '#######', '#######', '#######', '..###..', '...#...'],
    S: ['.######', '###....', '###....', '#######', '....###', '....###', '######.'],
    Q: ['.#####.', '##...##', '##...##', '##...##', '##.#.##', '##..##.', '.###.##'],
    D: ['######.', '###..##', '##....#', '##....#', '##....#', '###..##', '######.'],
    C: ['.######', '###..##', '###....', '###....', '###....', '###..##', '.######'],
    P: ['######.', '###..##', '###..##', '######.', '###....', '###....', '###....'],
    M: ['#.....#', '##...##', '###.###', '#######', '##...##', '##...##', '##...##'],
    I: ['#####', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '#####'],
    E: ['#######', '###....', '###....', '#####..', '###....', '###....', '#######'],
};

function build(id: ShapeId): Shape {
    const mask = MASKS[id];
    const cells: ShapeCell[] = [];
    mask.forEach((line, row) => {
        for (let col = 0; col < line.length; col++) if (line.charAt(col) === '#') cells.push({ day: cells.length + 1, col, row });
    });
    return Object.freeze({ id, cols: mask[0].length, rows: mask.length, cells: Object.freeze(cells) });
}

export const SHAPE_IDS: readonly ShapeId[] = ['cross', 'S', 'Q', 'D', 'C', 'P', 'M', 'I', 'E'];
export const LETTER_IDS: readonly ShapeId[] = ['S', 'Q', 'D', 'C', 'P', 'M', 'I', 'E'];
export const SHAPES: Readonly<Record<ShapeId, Shape>> = Object.freeze(
    SHAPE_IDS.reduce((all, id) => { all[id] = build(id); return all; }, {} as Record<ShapeId, Shape>),
);
/** The shape everyone gets without a licence. */
export const FREE_SHAPE: ShapeId = 'cross';

export function isShapeId(value: unknown): value is ShapeId {
    return typeof value === 'string' && (SHAPE_IDS as readonly string[]).includes(value);
}

/** The letter shape for a group name ("Safety" -> S, "quality" -> Q), or null
 * when the first letter has no shape. Accents are ignored ("Équipe" -> E). */
export function shapeForName(name: string | null | undefined): ShapeId | null {
    if (!name) return null;
    const first = name.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
    return (LETTER_IDS as readonly string[]).includes(first) ? (first as ShapeId) : null;
}

/** Position of a letter on a lean board (S Q D C P M I E); unknown names last. */
export function boardRank(name: string | null | undefined): number {
    const id = shapeForName(name);
    return id ? LETTER_IDS.indexOf(id) : LETTER_IDS.length;
}

/** The next box in the same row (left/right) or column (up/down), for
 * arrow-key movement. Gaps inside a letter are skipped; at the edge of the
 * shape the same day is returned, so focus never jumps to another line. */
export function neighbour(shape: Shape, day: number, dx: number, dy: number): number {
    const from = shape.cells[day - 1];
    if (!from) return day;
    let best: ShapeCell | undefined, bestDistance = Infinity;
    for (const cell of shape.cells) {
        const along = dx !== 0 ? (cell.col - from.col) * dx : (cell.row - from.row) * dy;
        const across = dx !== 0 ? cell.row - from.row : cell.col - from.col;
        if (across !== 0 || along <= 0) continue;
        if (along < bestDistance) { best = cell; bestDistance = along; }
    }
    return best ? best.day : day;
}
