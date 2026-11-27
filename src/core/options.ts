/** Format-pane options as plain validated values, and the free/Pro split. */
import { normaliseColour, PaletteId } from './colours';
import { EmptyRule, MonthsMode, ShapeChoice } from './model';
import { FREE_SHAPE, isShapeId } from './shapes';
import { Goal, KeywordLists, Level, parseKeywords } from './status';

export type LegendPlace = 'bottom' | 'top' | 'off';
export type RestChoice = 'none' | 'satsun' | 'sun' | 'frisat' | 'fri';
export interface Options {
    shape: ShapeChoice;
    months: MonthsMode;
    perRow: number;
    groupOrder: string[];
    showTitle: boolean;
    showSummary: boolean;
    showCounter: boolean;
    legend: LegendPlace;
    fontSize: number;
    showNumbers: boolean;
    showMarks: boolean;
    emptyDays: EmptyRule;
    rest: RestChoice;
    keywords: KeywordLists;
    goal: Goal;
    target: number;
    band: number;
    palette: PaletteId;
    colours: Partial<Record<Level, string>>;
    labels: Partial<Record<Level, string>>;
}
export const DEFAULTS: Readonly<Options> = Object.freeze({
    shape: 'cross', months: 'latest', perRow: 0, groupOrder: [],
    showTitle: true, showSummary: true, showCounter: true, legend: 'bottom', fontSize: 12,
    showNumbers: true, showMarks: true, emptyDays: 'auto', rest: 'none',
    keywords: { bad: [], warn: [], good: [], off: [] }, goal: 'low', target: 0, band: 0,
    palette: 'traffic', colours: {}, labels: {},
});
export const REST_DAYS: Readonly<Record<RestChoice, readonly number[]>> = Object.freeze({
    none: [], satsun: [6, 0], sun: [0], frisat: [5, 6], fri: [5],
});
export const LIMITS = Object.freeze({ perRow: 24, fontMin: 8, fontMax: 28, label: 40, words: 600, maxPanels: 72 });
const LEVEL_KEYS: readonly Level[] = ['good', 'warn', 'bad', 'info', 'off'];

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}
function bool(value: unknown, fallback: boolean): boolean { return typeof value === 'boolean' ? value : fallback; }
function num(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
function text(value: unknown, limit: number): string { return typeof value === 'string' ? value.trim().slice(0, limit) : ''; }

/** raw: flat values keyed like the Format-pane properties. Anything missing or
 * malformed falls back to the default, so a hand-edited report cannot break
 * the visual. */
export function normaliseOptions(raw: Readonly<Record<string, unknown>> | null | undefined): Options {
    const r = raw || {};
    const shape: ShapeChoice = r.shape === 'auto' ? 'auto' : isShapeId(r.shape) ? r.shape : DEFAULTS.shape;
    const colours: Partial<Record<Level, string>> = {};
    const labels: Partial<Record<Level, string>> = {};
    for (const level of LEVEL_KEYS) {
        const colour = normaliseColour(r['colour_' + level]);
        if (colour) colours[level] = colour;
        const label = text(r['label_' + level], LIMITS.label);
        if (label) labels[level] = label;
    }
    return {
        shape,
        months: pick(r.months, ['latest', 'all'] as const, DEFAULTS.months),
        perRow: Math.round(num(r.perRow, DEFAULTS.perRow, 0, LIMITS.perRow)),
        groupOrder: text(r.groupOrder, LIMITS.words).split(/[,;\n]/).map(part => part.trim()).filter(Boolean),
        showTitle: bool(r.showTitle, DEFAULTS.showTitle),
        showSummary: bool(r.showSummary, DEFAULTS.showSummary),
        showCounter: bool(r.showCounter, DEFAULTS.showCounter),
        legend: pick(r.legend, ['bottom', 'top', 'off'] as const, DEFAULTS.legend),
        fontSize: Math.round(num(r.fontSize, DEFAULTS.fontSize, LIMITS.fontMin, LIMITS.fontMax)),
        showNumbers: bool(r.showNumbers, DEFAULTS.showNumbers),
        showMarks: bool(r.showMarks, DEFAULTS.showMarks),
        emptyDays: pick(r.emptyDays, ['auto', 'good', 'blank'] as const, DEFAULTS.emptyDays),
        rest: pick(r.rest, ['none', 'satsun', 'sun', 'frisat', 'fri'] as const, DEFAULTS.rest),
        keywords: {
            bad: parseKeywords(text(r.badWords, LIMITS.words)), warn: parseKeywords(text(r.warnWords, LIMITS.words)),
            good: parseKeywords(text(r.goodWords, LIMITS.words)), off: parseKeywords(text(r.offWords, LIMITS.words)),
        },
        goal: pick(r.goal, ['low', 'high'] as const, DEFAULTS.goal),
        target: num(r.target, DEFAULTS.target),
        band: num(r.band, DEFAULTS.band, 0),
        palette: pick(r.palette, ['traffic', 'theme', 'cvd'] as const, DEFAULTS.palette),
        colours, labels,
    };
}

/** The paid features a report asks for. */
export type ProFeature = 'shape' | 'months' | 'groups';
export function proRequested(options: Options, groupBound: boolean): ProFeature[] {
    const wanted: ProFeature[] = [];
    if (options.shape !== FREE_SHAPE) wanted.push('shape');
    if (options.months !== 'latest') wanted.push('months');
    if (groupBound) wanted.push('groups');
    return wanted;
}
export interface Gate {
    /** The options actually drawn. */
    options: Options;
    /** One shape per group value. */
    split: boolean;
    /** Paid features asked for but not drawn. */
    blocked: ProFeature[];
}
/** Without a licence the visual draws its free form: the safety cross for the
 * latest month with all groups together. Nothing else changes: colours,
 * rules, tooltips and cross-filtering stay available. */
export function applyLicence(options: Options, groupBound: boolean, licensed: boolean): Gate {
    const wanted = proRequested(options, groupBound);
    if (licensed || !wanted.length) return { options, split: groupBound && licensed, blocked: [] };
    return { options: { ...options, shape: FREE_SHAPE, months: 'latest' }, split: false, blocked: wanted };
}
