/** Reads Power BI's table view into plain rows. Uses structural types only, so
 * the reader runs in unit tests without the Power BI API. */
import { dayKey, daysInMonth, hostDay } from './days';
import { InputRow } from './model';

export interface HostColumn {
    displayName?: string;
    queryName?: string;
    roles?: Record<string, boolean>;
    type?: { dateTime?: boolean; numeric?: boolean; integer?: boolean; text?: boolean; bool?: boolean };
    isMeasure?: boolean;
    format?: string;
}
export interface HostTable { columns?: readonly HostColumn[]; rows?: readonly (readonly unknown[])[] }
export interface TooltipColumn { index: number; name: string; format?: string; isDate: boolean }
export type DateProblem = null | 'missing' | 'hierarchy' | 'type';
export interface ReadResult {
    rows: InputRow[];
    bound: { date: boolean; status: boolean; value: boolean; target: boolean; group: boolean };
    statusIsMeasure: boolean;
    dateProblem: DateProblem;
    names: { date: string; status: string; value: string; target: string; group: string };
    formats: { value?: string; target?: string };
    tooltips: TooltipColumn[];
    /** Column positions, -1 when the field is not used. */
    index: { status: number; value: number; target: number; group: number };
}

function roleIndex(columns: readonly HostColumn[], role: string): number[] {
    const found: number[] = [];
    columns.forEach((column, i) => { if (column?.roles && column.roles[role] === true) found.push(i); });
    return found;
}
function fold(text: string): string { return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\./g, '').trim(); }

/** Month names in the report language and in English, long and short. */
export function monthNames(locale: string | undefined): Map<string, number> {
    const names = new Map<string, number>();
    const locales = [locale, 'en'].filter((l): l is string => typeof l === 'string' && l.length > 0);
    for (const tag of locales) {
        for (const width of ['long', 'short'] as const) {
            let format: Intl.DateTimeFormat;
            try { format = new Intl.DateTimeFormat(tag, { month: width, timeZone: 'UTC' }); } catch { continue; }
            for (let m = 0; m < 12; m++) {
                const name = fold(format.format(new Date(Date.UTC(2021, m, 15))));
                if (name && !names.has(name)) names.set(name, m + 1);
            }
        }
    }
    return names;
}

interface HierarchyColumns { year: number; month: number; day: number }
function whole(value: unknown): number | null { return typeof value === 'number' && Number.isInteger(value) ? value : null; }

/** A date hierarchy arrives as Year / Quarter / Month / Day columns. When the
 * year, month and day levels are all there the dates can still be rebuilt. */
function findHierarchy(table: HostTable, dateColumns: readonly number[], names: Map<string, number>): HierarchyColumns | null {
    const rows = table.rows || [];
    const sample = rows.slice(0, 200);
    let year = -1, month = -1, day = -1;
    for (const i of dateColumns) {
        const values = sample.map(row => row[i]).filter(v => v !== null && v !== undefined && v !== '');
        if (!values.length) continue;
        const numbers = values.map(whole);
        if (numbers.every(n => n !== null && n >= 1000 && n <= 9999)) { if (year < 0) year = i; continue; }
        if (values.every(v => typeof v === 'string' && names.has(fold(v)))) { if (month < 0) month = i; continue; }
        if (numbers.every(n => n !== null && n >= 1 && n <= 31)) {
            // Year > Month > Day order: a numeric month comes before the day.
            if (month < 0 && year >= 0 && numbers.every(n => (n as number) <= 12) && dateColumns.indexOf(i) < dateColumns.length - 1) month = i;
            else day = i;
        }
    }
    return year >= 0 && month >= 0 && day >= 0 ? { year, month, day } : null;
}

function cellText(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (Object.prototype.toString.call(value) === '[object Date]') return hostDay(value);
    const text = String(value).trim();
    return text ? text : null;
}
function cellNumber(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function readTable(table: HostTable | null | undefined, locale?: string): ReadResult {
    const columns = (table && Array.isArray(table.columns) ? table.columns : []) as readonly HostColumn[];
    const rows = (table && Array.isArray(table.rows) ? table.rows : []) as readonly (readonly unknown[])[];
    const dates = roleIndex(columns, 'date');
    const status = roleIndex(columns, 'status')[0] ?? -1;
    const value = roleIndex(columns, 'value')[0] ?? -1;
    const target = roleIndex(columns, 'target')[0] ?? -1;
    const group = roleIndex(columns, 'group')[0] ?? -1;
    const name = (i: number): string => (i >= 0 ? columns[i].displayName || '' : '');
    const result: ReadResult = {
        rows: [],
        bound: { date: dates.length > 0, status: status >= 0, value: value >= 0, target: target >= 0, group: group >= 0 },
        statusIsMeasure: status >= 0 && columns[status].isMeasure === true,
        dateProblem: dates.length ? null : 'missing',
        names: { date: name(dates[0] ?? -1), status: name(status), value: name(value), target: name(target), group: name(group) },
        formats: { value: value >= 0 ? columns[value].format : undefined, target: target >= 0 ? columns[target].format : undefined },
        tooltips: roleIndex(columns, 'tooltips').map(i => ({ index: i, name: columns[i].displayName || '', format: columns[i].format, isDate: columns[i].type?.dateTime === true })),
        index: { status, value, target, group },
    };
    if (!dates.length) return result;

    let dayOf: (row: readonly unknown[]) => string | null;
    if (dates.length === 1) {
        const i = dates[0];
        dayOf = row => hostDay(row[i]);
    } else {
        // Several Date columns: a real date column among them wins, otherwise
        // try to rebuild the dates from the hierarchy levels.
        const real = dates.find(i => columns[i].type?.dateTime === true);
        if (real !== undefined) dayOf = row => hostDay(row[real]);
        else {
            const names = monthNames(locale);
            const levels = findHierarchy({ columns, rows }, dates, names);
            if (!levels) { result.dateProblem = 'hierarchy'; return result; }
            dayOf = row => {
                const y = whole(row[levels.year]), d = whole(row[levels.day]);
                const rawMonth = row[levels.month];
                const m = typeof rawMonth === 'string' ? names.get(fold(rawMonth)) ?? null : whole(rawMonth);
                if (y === null || d === null || m === null || m < 1 || m > 12 || y < 1 || d < 1 || d > daysInMonth(y, m)) return null;
                return dayKey(y, m, d);
            };
        }
    }

    let valid = 0;
    rows.forEach((row, index) => {
        if (!Array.isArray(row)) return;
        let day: string | null = null;
        try { day = dayOf(row); } catch { day = null; }
        if (day) valid++;
        result.rows.push({
            index, day,
            group: group >= 0 ? cellText(row[group]) : null,
            status: status >= 0 ? cellText(row[status]) : null,
            value: value >= 0 ? cellNumber(row[value]) : null,
            target: target >= 0 ? cellNumber(row[target]) : null,
        });
    });
    // Rows exist but none has a date: the field is not a date column.
    if (rows.length && !valid) result.dateProblem = dates.length > 1 ? 'hierarchy' : 'type';
    return result;
}
