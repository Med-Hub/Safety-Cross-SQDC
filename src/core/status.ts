/** Turning a row into a status level.
 *
 * A row is classified either by its status text (keyword lists) or by a
 * number compared with a target. When several rows fall on one day, the
 * worst level wins: an injury is never hidden by a "safe" row.
 */
export type Level = 'bad' | 'warn' | 'info' | 'good' | 'off';
/** Everything a day box can show. Beyond the row levels: no data, today
 * without data yet, a day that has not happened, a box past the month end. */
export type CellLevel = Level | 'none' | 'pending' | 'future' | 'outside';

export const LEVELS: readonly Level[] = ['bad', 'warn', 'info', 'good', 'off'];
export const SEVERITY: Readonly<Record<Level, number>> = Object.freeze({ bad: 4, warn: 3, info: 2, good: 1, off: 0 });
export function worse(a: Level | null, b: Level | null): Level | null {
    if (!a) return b;
    if (!b) return a;
    return SEVERITY[b] > SEVERITY[a] ? b : a;
}

export interface KeywordLists { bad: readonly string[]; warn: readonly string[]; good: readonly string[]; off: readonly string[] }

/** Lower case, no accents, single spaces, punctuation as spaces. */
export function normaliseText(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
/** "Injury, Lost time ; first-aid" -> ["injury", "lost time", "first aid"]. */
export function parseKeywords(text: string | null | undefined): string[] {
    if (!text) return [];
    const seen = new Set<string>();
    for (const part of text.split(/[,;\n]/)) {
        const word = normaliseText(part);
        if (word) seen.add(word);
    }
    return [...seen];
}

/** Built-in words (English and Dutch). A report author adds their own words in
 * the Format pane; their words always win over these. */
export const BUILT_IN: KeywordLists = Object.freeze({
    bad: parseKeywords('injury, injured, accident, lost time, lti, recordable, fatality, medical treatment, mti, restricted work, rwi, red, bad, fail, failed, off target, missed, late, not ok, nok, ongeval, letsel, verzuim, rood, niet ok, te laat'),
    warn: parseKeywords('near miss, first aid, incident, hazard, unsafe, warning, at risk, amber, yellow, orange, bijna ongeval, ehbo, gevaarlijke situatie, waarschuwing, oranje, geel'),
    good: parseKeywords('safe, no incident, no incidents, no injury, no injuries, no accident, no accidents, incident free, injury free, accident free, ok, good, green, on target, on time, pass, passed, none, veilig, geen incident, geen incidenten, geen ongeval, geen ongevallen, groen, goed, op tijd'),
    off: parseKeywords('no work, non working, not working, holiday, closed, weekend, shutdown, day off, not planned, no production, geen werk, gesloten, feestdag, vakantie, geen productie'),
});

const ORDER: readonly (keyof KeywordLists)[] = ['bad', 'warn', 'good', 'off'];

/** Longest keyword found as whole words; on a tie the more severe level. */
function match(normalised: string, lists: KeywordLists): Level | null {
    const haystack = ` ${normalised} `;
    let best: Level | null = null, bestLength = 0;
    for (const level of ORDER) {
        for (const word of lists[level]) {
            if (word.length < bestLength || !haystack.includes(` ${word} `)) continue;
            if (word.length > bestLength || (best !== null && SEVERITY[level] > SEVERITY[best])) { best = level; bestLength = word.length; }
        }
    }
    return best;
}

/** The level of a status text, or null when the text is blank. Text that
 * matches no word is 'info' ("Other"), so an unknown status stays visible
 * instead of silently counting as good. */
export function classifyText(text: string | null | undefined, user: KeywordLists): Level | null {
    if (text === null || text === undefined) return null;
    const normalised = normaliseText(String(text));
    if (!normalised) return null;
    return match(normalised, user) ?? match(normalised, BUILT_IN) ?? 'info';
}

export type Goal = 'low' | 'high';
/** The level of a number against its target, or null when there is no number.
 * 'low': at or below target is good (incident counts, defects, cost).
 * 'high': at or above target is good (on-time delivery %, first-pass yield).
 * band is how far past the target still counts as a warning (0 = no warning). */
export function classifyValue(value: number | null | undefined, target: number, goal: Goal, band: number): Level | null {
    if (value === null || value === undefined || !Number.isFinite(value) || !Number.isFinite(target)) return null;
    const margin = Number.isFinite(band) && band > 0 ? band : 0;
    // Tolerance for binary fractions such as 0.1 + 0.2.
    const eps = 1e-9 * Math.max(1, Math.abs(target), Math.abs(value));
    const miss = goal === 'low' ? value - target : target - value;
    if (miss <= eps) return 'good';
    if (miss <= margin + eps) return 'warn';
    return 'bad';
}
