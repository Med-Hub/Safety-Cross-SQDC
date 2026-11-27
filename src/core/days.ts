/** Calendar days as Power BI shows them ("YYYY-MM-DD"), never UTC instants.
 *
 * Power BI hands Date/DateTime cells to a custom visual as JavaScript Date
 * objects built from the model's wall-clock value in the browser's own time
 * zone, so the day the report shows is the Date's LOCAL year/month/day.
 * Reading the UTC parts would move every midnight value one day earlier east
 * of UTC (for example in the Netherlands). Zone-less ISO strings keep their
 * written day.
 */
export function pad(n: number, width = 2): string { return String(n).padStart(width, '0'); }
export function dayKey(y: number, m: number, d: number): string { return `${pad(y, 4)}-${pad(m)}-${pad(d)}`; }
/** Local calendar day of a Date (the wall-clock day Power BI displays). */
export function localDay(date: Date): string { return dayKey(date.getFullYear(), date.getMonth() + 1, date.getDate()); }
export function daysInMonth(y: number, m: number): number {
    if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
    return [4, 6, 9, 11].includes(m) ? 30 : 31;
}
export function validDay(value: unknown): boolean {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const y = Number(value.slice(0, 4)), m = Number(value.slice(5, 7)), d = Number(value.slice(8, 10));
    return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}
/** The calendar day of a host cell, or null when it is blank or not a date. */
export function hostDay(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'string') {
        if (validDay(value)) return value;
        // Zone-less date-time text keeps its written day.
        if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,7})?)?$/.test(value)) return validDay(value.slice(0, 10)) ? value.slice(0, 10) : null;
        // A zoned instant is read in the browser's zone, like a Date object.
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,7})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
            const instant = new Date(value);
            return Number.isFinite(instant.getTime()) ? localDay(instant) : null;
        }
        return null;
    }
    if (Object.prototype.toString.call(value) === '[object Date]') {
        const date = value as Date;
        if (!Number.isFinite(date.getTime())) return null;
        const day = localDay(date);
        return validDay(day) ? day : null;
    }
    return null;
}
export interface DayParts { y: number; m: number; d: number }
export function parts(day: string): DayParts { return { y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) }; }
export function monthKey(day: string): string { return day.slice(0, 7); }
export function monthParts(month: string): { y: number; m: number } { return { y: Number(month.slice(0, 4)), m: Number(month.slice(5, 7)) }; }
/** Whole days since 1970-01-01 for a calendar day (no time zone involved). */
export function dayNumber(day: string): number {
    const { y, m, d } = parts(day);
    return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
/** b minus a, in whole days. */
export function diffDays(a: string, b: string): number { return dayNumber(b) - dayNumber(a); }
/** 0 = Sunday ... 6 = Saturday. */
export function weekday(day: string): number { return (((dayNumber(day) + 4) % 7) + 7) % 7; }
export function nextMonth(month: string, step = 1): string {
    const { y, m } = monthParts(month);
    const index = y * 12 + (m - 1) + step;
    return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1)}`;
}
/** Every month from first to last, both included. */
export function monthRange(first: string, last: string): string[] {
    const out: string[] = [];
    for (let month = first; month <= last && out.length < 2400; month = nextMonth(month)) out.push(month);
    return out;
}
/** A JavaScript Date at local noon of a calendar day, for Intl formatting. */
export function noon(day: string): Date {
    const { y, m, d } = parts(day);
    const date = new Date(2000, 0, 1, 12);
    date.setFullYear(y, m - 1, d);
    return date;
}
