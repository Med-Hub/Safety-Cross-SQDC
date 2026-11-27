/** How big the day boxes are and how the panels are arranged. Pure arithmetic,
 * so the same numbers can be checked in tests and in the browser. */
export interface LayoutInput {
    width: number;
    height: number;
    /** Shape size (in boxes) of every panel, in display order. */
    panels: readonly { cols: number; rows: number }[];
    /** Months per group when panels are group-by-month (0 when not). */
    monthsPerGroup: number;
    showTitle: boolean;
    showSummary: boolean;
    /** Height already taken by the header (counter) and the legend. */
    reserved: number;
    /** Panels per row chosen by the author, 0 = automatic. */
    perRow: number;
    /** Base text size in px from the Format pane. */
    fontSize: number;
}
export interface Layout {
    columns: number;
    rows: number;
    /** Side of one day box in px. */
    cell: number;
    /** Space between day boxes in px. */
    gap: number;
    panelWidth: number;
    panelHeight: number;
    panelGap: number;
    pad: number;
    titleFont: number;
    titleHeight: number;
    summaryFont: number;
    summaryHeight: number;
    /** Day-number text size, 0 when the boxes are too small for numbers. */
    numberFont: number;
    /** Status marks are drawn (boxes are large enough). */
    marks: boolean;
    /** The panels do not fit and the visual scrolls vertically. */
    scroll: boolean;
    contentHeight: number;
}
export const MIN_CELL = 7;
const COMFORT_CELL = 11;
const GAP_RATIO = 0.1;

function clamp(low: number, value: number, high: number): number { return Math.max(low, Math.min(high, value)); }

function measure(input: LayoutInput, columns: number, maxCols: number, maxRows: number, fitHeight: boolean): Layout {
    const count = Math.max(1, input.panels.length);
    const rows = Math.ceil(count / columns);
    const width = Math.max(40, input.width), height = Math.max(40, input.height - input.reserved);
    const panelGap = count > 1 ? clamp(4, Math.round(Math.min(width, height) * 0.02), 14) : 0;
    const panelWidth = Math.floor((width - panelGap * (columns - 1)) / columns);
    const pad = count > 1 ? clamp(3, Math.round(panelWidth * 0.045), 10) : clamp(2, Math.round(panelWidth * 0.02), 8);
    const slot = Math.floor((height - panelGap * (rows - 1)) / rows);
    // Titles and counts grow with large shapes (a wall display), within
    // twice the chosen text size, and shrink for narrow panels.
    const roomy = Math.min(panelWidth, slot);
    const titleFont = input.showTitle ? Math.round(clamp(9, panelWidth / 13, clamp(input.fontSize + 2, roomy / 22, input.fontSize * 2))) : 0;
    const summaryFont = input.showSummary ? Math.round(clamp(8, panelWidth / 16, clamp(input.fontSize, roomy / 30, input.fontSize * 1.6))) : 0;
    const titleHeight = input.showTitle ? Math.ceil(titleFont * 1.5) : 0;
    const summaryHeight = input.showSummary ? Math.ceil(summaryFont * 1.5) : 0;
    const chrome = titleHeight + summaryHeight + pad * 2 + (titleHeight ? 2 : 0) + (summaryHeight ? 2 : 0);
    const byWidth = (panelWidth - pad * 2) / (maxCols + (maxCols - 1) * GAP_RATIO);
    const byHeight = (slot - chrome) / (maxRows + (maxRows - 1) * GAP_RATIO);
    let cell = Math.floor(fitHeight ? Math.min(byWidth, byHeight) : byWidth);
    cell = Math.max(1, Math.min(cell, 96));
    const gapFor = (size: number): number => (size >= 10 ? Math.max(1, Math.round(size * GAP_RATIO)) : 1);
    // The gap is a whole pixel, so make sure the rounded shape still fits.
    const tooWide = (size: number): boolean => maxCols * size + (maxCols - 1) * gapFor(size) > panelWidth - pad * 2;
    const tooTall = (size: number): boolean => fitHeight && maxRows * size + (maxRows - 1) * gapFor(size) > slot - chrome;
    while (cell > 1 && (tooWide(cell) || tooTall(cell))) cell--;
    const gap = gapFor(cell);
    const shapeHeight = maxRows * cell + (maxRows - 1) * gap;
    const panelHeight = fitHeight ? Math.max(slot, 1) : shapeHeight + chrome;
    const contentHeight = rows * panelHeight + (rows - 1) * panelGap;
    return {
        columns, rows, cell, gap, panelWidth, panelHeight, panelGap, pad, titleFont, titleHeight, summaryFont, summaryHeight,
        numberFont: cell >= 14 ? Math.round(clamp(7, cell * 0.42, 22)) : 0,
        marks: cell >= 12,
        scroll: !fitHeight && contentHeight > height,
        contentHeight,
    };
}

export function computeLayout(input: LayoutInput): Layout {
    const count = Math.max(1, input.panels.length);
    const maxCols = input.panels.reduce((most, p) => Math.max(most, p.cols), 1);
    const maxRows = input.panels.reduce((most, p) => Math.max(most, p.rows), 1);
    const forced = Math.floor(input.perRow);
    if (forced >= 1) {
        const columns = Math.min(forced, count);
        const fit = measure(input, columns, maxCols, maxRows, true);
        return fit.cell >= MIN_CELL ? fit : measure(input, columns, maxCols, maxRows, false);
    }
    let best: Layout | null = null;
    for (let columns = 1; columns <= count; columns++) {
        const candidate = measure(input, columns, maxCols, maxRows, true);
        if (!best || candidate.cell > best.cell) best = candidate;
    }
    // A group-by-month board reads best with one group per row, so that layout
    // wins unless it would make the boxes clearly smaller.
    if (best && input.monthsPerGroup > 1 && input.monthsPerGroup <= count && count % input.monthsPerGroup === 0) {
        const aligned = measure(input, input.monthsPerGroup, maxCols, maxRows, true);
        if (aligned.cell >= COMFORT_CELL || (aligned.cell >= MIN_CELL && aligned.cell >= best.cell * 0.8)) best = aligned;
    }
    if (best && best.cell >= MIN_CELL) return best;
    // Too many panels for the space: keep the boxes readable and scroll.
    let columns = 1;
    for (let c = 1; c <= count; c++) if (measure(input, c, maxCols, maxRows, false).cell >= COMFORT_CELL) columns = c;
    if (input.monthsPerGroup > 1 && input.monthsPerGroup <= columns) columns = input.monthsPerGroup;
    return measure(input, columns, maxCols, maxRows, false);
}
