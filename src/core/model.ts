/** From rows to panels of day boxes. Pure logic: no DOM, no Power BI types. */
import { daysInMonth, dayKey, diffDays, monthKey, monthParts, monthRange, weekday } from './days';
import { BOXES, FREE_SHAPE, SHAPES, ShapeId, boardRank, shapeForName } from './shapes';
import { CellLevel, Goal, KeywordLists, Level, SEVERITY, classifyText, classifyValue, normaliseText } from './status';

export interface InputRow {
    /** Row position in the host table (selection and tooltips use it). */
    index: number;
    day: string | null;
    group: string | null;
    status: string | null;
    value: number | null;
    target: number | null;
}
export type MonthsMode = 'latest' | 'all';
export type EmptyRule = 'auto' | 'good' | 'blank';
export type ShapeChoice = ShapeId | 'auto';

export interface ModelOptions {
    /** The reader's calendar day, "YYYY-MM-DD". */
    today: string;
    hasStatus: boolean;
    /** Status comes from a measure, so every day in the data has a row. */
    statusIsMeasure: boolean;
    hasValue: boolean;
    keywords: KeywordLists;
    goal: Goal;
    target: number;
    band: number;
    emptyDays: EmptyRule;
    /** Weekdays without work, 0 = Sunday ... 6 = Saturday. */
    restDays: readonly number[];
    months: MonthsMode;
    /** One panel per group value (otherwise all groups share one panel). */
    split: boolean;
    shape: ShapeChoice;
    /** Group names in the order the author wants them; others follow. */
    groupOrder: readonly string[];
    maxPanels: number;
}

export interface DayCell {
    /** Box number in the shape, 1..31. */
    box: number;
    /** The calendar day, or null for a box past the end of the month. */
    day: string | null;
    level: CellLevel;
    today: boolean;
    /** Host row indices behind this day. */
    rows: number[];
    /** Distinct status texts on this day, worst first. */
    statuses: string[];
    /** Value and target of the row that decided the level. */
    value: number | null;
    target: number | null;
    /** Host row index of the row that decided the level. */
    lead: number | null;
}
export interface Panel {
    key: string;
    group: string | null;
    month: string;
    shape: ShapeId;
    cells: DayCell[];
    counts: Record<Level, number>;
}
export interface Counter {
    /** Days since the last bad day, or days covered when there is none. */
    days: number;
    /** The last bad day, or null when the data has no bad day. */
    since: string | null;
    through: string;
}
export interface Model {
    panels: Panel[];
    months: string[];
    groups: (string | null)[];
    /** Panels left out because of the panel limit. */
    hiddenPanels: number;
    counter: Counter | null;
    /** Status texts met per level, in order of first appearance. */
    seen: Record<Level, string[]>;
    /** Levels that appear on the displayed panels. */
    present: Record<Level, boolean>;
    rowsRead: number;
    /** Rows left out because their date was blank or not a date. */
    rowsSkipped: number;
    monthsInData: number;
    groupsInData: number;
    /** No row had a usable date. */
    empty: boolean;
}

interface DayAgg { level: Level | null; rows: number[]; statuses: Map<string, Level>; value: number | null; target: number | null; lead: number | null }
const SEP = '\u0000';

function emptyCounts(): Record<Level, number> { return { bad: 0, warn: 0, info: 0, good: 0, off: 0 }; }

/** The month a single-month view shows: the current month when the data has
 * it, otherwise the most recent month that has started, otherwise the first
 * month in the data (everything is in the future). */
export function latestMonth(months: readonly string[], today: string): string | null {
    if (!months.length) return null;
    const sorted = [...months].sort();
    const current = monthKey(today);
    let pick: string | null = null;
    for (const month of sorted) if (month <= current) pick = month;
    return pick ?? sorted[0];
}

function compareNames(a: string | null, b: string | null): number {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : 1);
}

export function orderGroups(groups: readonly (string | null)[], order: readonly string[], byBoard: boolean): (string | null)[] {
    const wanted = order.map(normaliseText).filter(Boolean);
    const rank = (name: string | null): number => {
        const at = name === null ? -1 : wanted.indexOf(normaliseText(name));
        return at < 0 ? wanted.length : at;
    };
    return [...groups].sort((a, b) =>
        rank(a) - rank(b)
        || (byBoard ? boardRank(a) - boardRank(b) : 0)
        || compareNames(a, b));
}

export function buildModel(rows: readonly InputRow[], options: ModelOptions): Model {
    const byDay = new Map<string, DayAgg>();
    const overall = new Map<string, Level | null>();
    const seen: Record<Level, string[]> = { bad: [], warn: [], info: [], good: [], off: [] };
    const seenText = new Set<string>();
    const monthSet = new Set<string>();
    const groupSet = new Set<string | null>();
    let skipped = 0;

    for (const row of rows) {
        if (!row.day) { skipped++; continue; }
        const group = row.group === undefined ? null : row.group;
        groupSet.add(group);
        monthSet.add(monthKey(row.day));
        const text = options.hasStatus && row.status !== null && row.status !== undefined ? String(row.status).trim() : '';
        let level: Level | null = text ? classifyText(text, options.keywords) : null;
        if (text && level && !seenText.has(text)) {
            seenText.add(text);
            if (seen[level].length < 50) seen[level].push(text);
        }
        const target = row.target !== null && row.target !== undefined && Number.isFinite(row.target) ? row.target : options.target;
        if (!level && options.hasValue) level = classifyValue(row.value, target, options.goal, options.band);

        const key = (options.split ? (group ?? '') + SEP + (group === null ? '0' : '1') : '') + SEP + row.day;
        let agg = byDay.get(key);
        if (!agg) { agg = { level: null, rows: [], statuses: new Map(), value: null, target: null, lead: null }; byDay.set(key, agg); }
        agg.rows.push(row.index);
        if (text && level && !agg.statuses.has(text)) agg.statuses.set(text, level);
        if (level && (agg.level === null || SEVERITY[level] > SEVERITY[agg.level])) {
            agg.level = level; agg.lead = row.index;
            agg.value = row.value !== null && row.value !== undefined && Number.isFinite(row.value) ? row.value : null;
            agg.target = options.hasValue ? target : null;
        } else if (agg.lead === null) {
            agg.lead = row.index;
            agg.value = row.value !== null && row.value !== undefined && Number.isFinite(row.value) ? row.value : null;
        }
        const before = overall.get(row.day);
        if (before === undefined || (level && (before === null || SEVERITY[level] > SEVERITY[before]))) overall.set(row.day, level ?? before ?? null);
    }

    const allMonths = [...monthSet].sort();
    const base: Model = {
        panels: [], months: [], groups: [], hiddenPanels: 0, counter: null, seen,
        present: { bad: false, warn: false, info: false, good: false, off: false },
        rowsRead: rows.length, rowsSkipped: skipped, monthsInData: allMonths.length, groupsInData: groupSet.size, empty: allMonths.length === 0,
    };
    if (!allMonths.length) return base;

    // Which months.
    let months: string[];
    if (options.months === 'all') months = monthRange(allMonths[0], allMonths[allMonths.length - 1]);
    else months = [latestMonth(allMonths, options.today) as string];

    // Which groups.
    let groups: (string | null)[] = options.split ? orderGroups([...groupSet], options.groupOrder, options.shape === 'auto') : [null];

    // Panel limit: keep the most recent months, then the first groups.
    const max = Math.max(1, Math.floor(options.maxPanels));
    const wantedPanels = months.length * groups.length;
    if (groups.length > max) groups = groups.slice(0, max);
    const monthsPerGroup = Math.max(1, Math.floor(max / groups.length));
    if (months.length > monthsPerGroup) months = months.slice(months.length - monthsPerGroup);
    base.hiddenPanels = wantedPanels - months.length * groups.length;
    base.months = months;
    base.groups = groups;

    const emptyIsGood = options.emptyDays === 'good' || (options.emptyDays === 'auto' && options.hasStatus && !options.statusIsMeasure);
    const rest = new Set(options.restDays);

    for (const group of groups) {
        const shapeId: ShapeId = options.shape === 'auto' ? (shapeForName(group) ?? FREE_SHAPE) : options.shape;
        const shape = SHAPES[shapeId] ?? SHAPES[FREE_SHAPE];
        const prefix = options.split ? (group ?? '') + SEP + (group === null ? '0' : '1') : '';
        for (const month of months) {
            const { y, m } = monthParts(month);
            const length = daysInMonth(y, m);
            const counts = emptyCounts();
            const cells: DayCell[] = [];
            for (let box = 1; box <= BOXES; box++) {
                if (box > length) { cells.push({ box, day: null, level: 'outside', today: false, rows: [], statuses: [], value: null, target: null, lead: null }); continue; }
                const day = dayKey(y, m, box);
                const agg = byDay.get(prefix + SEP + day);
                let level: CellLevel;
                if (agg && agg.level) level = agg.level;
                else if (day > options.today) level = 'future';
                else if (rest.has(weekday(day))) level = 'off';
                else if (day === options.today) level = 'pending';
                else level = emptyIsGood ? 'good' : 'none';
                if (level === 'bad' || level === 'warn' || level === 'info' || level === 'good' || level === 'off') { counts[level]++; base.present[level] = true; }
                const statuses = agg ? [...agg.statuses.entries()].sort((a, b) => SEVERITY[b[1]] - SEVERITY[a[1]]).map(entry => entry[0]) : [];
                cells.push({ box, day, level, today: day === options.today, rows: agg ? agg.rows : [], statuses, value: agg ? agg.value : null, target: agg ? agg.target : null, lead: agg ? agg.lead : null });
            }
            base.panels.push({ key: (group === null ? '' : 'g:' + group) + '|' + month, group, month, shape: shape.id, cells, counts });
        }
    }

    base.counter = counter(overall, allMonths, options.today);
    return base;
}

/** Days since the last bad day, over everything in the data (all groups). */
function counter(overall: Map<string, Level | null>, months: readonly string[], today: string): Counter | null {
    const first = months[0] + '-01';
    const lastMonth = monthParts(months[months.length - 1]);
    const lastDay = dayKey(lastMonth.y, lastMonth.m, daysInMonth(lastMonth.y, lastMonth.m));
    if (first > today) return null;
    const through = lastDay < today ? lastDay : today;
    let lastBad: string | null = null;
    for (const [day, level] of overall) if (level === 'bad' && day <= through && (lastBad === null || day > lastBad)) lastBad = day;
    if (lastBad) return { days: diffDays(lastBad, through), since: lastBad, through };
    return { days: diffDays(first, through) + 1, since: null, through };
}
