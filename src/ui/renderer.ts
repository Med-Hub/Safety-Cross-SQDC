/** Draws the panels of day boxes with plain DOM elements. No HTML strings are
 * ever assembled: every node is created with createElement and every text is
 * set with textContent, so report data cannot become markup. */
import { BoxStyle, Colours } from '../core/colours';
import { noon } from '../core/days';
import { computeLayout, Layout, MIN_CELL } from '../core/layout';
import { DayCell, Model, Panel } from '../core/model';
import { neighbour, SHAPES } from '../core/shapes';
import { CellLevel, Level } from '../core/status';
import { Translate } from '../i18n/strings';

export interface CellRef { panel: Panel; cell: DayCell }
export type LabelKey = Level | 'none' | 'pending' | 'future';
export interface View {
    width: number;
    height: number;
    model: Model;
    colours: Colours;
    t: Translate;
    locale: string;
    fontSize: number;
    showTitle: boolean;
    showSummary: boolean;
    showCounter: boolean;
    showNumbers: boolean;
    showMarks: boolean;
    legend: 'bottom' | 'top' | 'off';
    perRow: number;
    labels: Record<LabelKey, string>;
    /** Group field is bound but all groups are drawn together. */
    merged: boolean;
    /** Keys of the selected day boxes; empty when nothing is selected. */
    selected: ReadonlySet<string>;
    interactive: boolean;
    notes: readonly string[];
}
export interface Hooks {
    select(ref: CellRef, multi: boolean): void;
    clear(): void;
    menu(ref: CellRef | null, x: number, y: number): void;
    tooltip(ref: CellRef | null, x: number, y: number, touch: boolean): void;
}
export type Message = { kind: 'landing'; note?: string } | { kind: 'message'; text: string };

export function cellKey(panel: Panel, cell: DayCell): string { return panel.key + '#' + cell.box; }

const RTL = /^(ar|he|fa|ur)(\b|[-_])/i;
/** Below this box size the legend, counts, header and titles make way. */
const READABLE_CELL = 10;
/** Status marks: a cross for a problem, a triangle for a warning, a dot for other. */
const MARK: Partial<Record<CellLevel, string>> = { bad: 'cross', warn: 'bang', info: 'dot' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function px(value: number): string { return value + 'px'; }
function paint(node: HTMLElement, style: BoxStyle): void {
    node.style.backgroundColor = style.fill;
    node.style.color = style.text;
    node.style.borderColor = style.border;
    node.style.borderStyle = style.borderStyle;
    node.style.borderWidth = px(style.borderWidth);
}
/** Month names are lower case in many languages; a title starts with a capital. */
function capital(text: string, locale: string): string {
    if (!text) return text;
    let first = text.charAt(0);
    try { first = first.toLocaleUpperCase(locale); } catch { first = first.toUpperCase(); }
    return first + text.slice(1);
}
function safeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    try { return new Intl.DateTimeFormat(locale, options); } catch { return new Intl.DateTimeFormat('en', options); }
}

export class Renderer {
    private readonly root: HTMLDivElement;
    private view: View | null = null;
    private refs = new Map<string, CellRef>();
    private nodes = new Map<string, HTMLElement>();
    /** The box that takes keyboard focus when the reader tabs in. */
    private current = '';
    private touchUntil = 0;

    constructor(private readonly host: HTMLElement, private readonly hooks: Hooks) {
        this.root = el('div', 'scx-root');
        host.appendChild(this.root);
        this.root.addEventListener('click', event => this.onClick(event));
        this.root.addEventListener('contextmenu', event => this.onMenu(event));
        this.root.addEventListener('keydown', event => this.onKey(event));
        this.root.addEventListener('mousemove', event => this.onPointer(event, false));
        this.root.addEventListener('mouseleave', () => this.hooks.tooltip(null, 0, 0, false));
        this.root.addEventListener('touchstart', event => this.onTouch(event), { passive: true });
        this.root.addEventListener('focusin', event => this.onFocus(event));
        this.root.addEventListener('focusout', () => this.hooks.tooltip(null, 0, 0, false));
        this.root.addEventListener('scroll', () => this.hooks.tooltip(null, 0, 0, false), true);
    }

    private clear(): boolean {
        const hadFocus = this.root.contains(document.activeElement) && document.activeElement !== this.root;
        while (this.root.firstChild) this.root.removeChild(this.root.firstChild);
        this.refs = new Map();
        this.nodes = new Map();
        return hadFocus;
    }
    private frame(locale: string, colours: Colours, fontSize: number, width: number, height: number): void {
        this.root.lang = locale || 'en';
        this.root.dir = RTL.test(locale) ? 'rtl' : 'ltr';
        this.root.style.width = px(Math.max(0, width));
        this.root.style.height = px(Math.max(0, height));
        this.root.style.color = colours.foreground;
        this.root.style.fontSize = px(fontSize);
        this.root.style.setProperty('--scx-ring', colours.ring);
        this.root.style.setProperty('--scx-back', colours.background);
        this.root.style.setProperty('--scx-quiet', colours.secondary);
        this.root.classList.toggle('scx-hc', colours.highContrast);
    }

    /** Getting-started page, or a single message when the fields cannot be drawn. */
    message(message: Message, view: { width: number; height: number; colours: Colours; t: Translate; locale: string; fontSize: number }): void {
        this.view = null;
        this.clear();
        this.frame(view.locale, view.colours, view.fontSize, view.width, view.height);
        const { t } = view;
        const box = el('div', 'scx-empty');
        if (message.kind === 'message') {
            box.appendChild(el('p', 'scx-empty-text', message.text));
            box.setAttribute('role', 'status');
        } else {
            const compact = view.height < 190 || view.width < 230;
            if (!compact) box.appendChild(this.sample(view.colours, Math.max(6, Math.min(14, Math.floor(Math.min(view.width * 0.3, view.height * 0.32) / 7.6)))));
            const copy = el('div', 'scx-empty-copy');
            copy.appendChild(el('div', 'scx-empty-title', t('Hint_title')));
            if (!compact) copy.appendChild(el('p', 'scx-empty-lead', t('Hint_lead')));
            if (message.note) copy.appendChild(el('p', 'scx-empty-note', message.note));
            const steps = el('ol', 'scx-steps');
            for (const key of ['Hint_step1', 'Hint_step2', 'Hint_step3'] as const) steps.appendChild(el('li', undefined, t(key)));
            copy.appendChild(steps);
            if (!compact) copy.appendChild(el('p', 'scx-empty-free', t('Hint_free')));
            box.appendChild(copy);
        }
        this.root.appendChild(box);
    }
    /** A small decorative cross for the getting-started page. */
    private sample(colours: Colours, cell: number): HTMLElement {
        const shape = SHAPES.cross, gap = Math.max(1, Math.round(cell * 0.1));
        const grid = el('div', 'scx-shape scx-sample');
        grid.setAttribute('aria-hidden', 'true');
        grid.style.gridTemplateColumns = `repeat(${shape.cols}, ${px(cell)})`;
        grid.style.gridAutoRows = px(cell);
        grid.style.gap = px(gap);
        const pattern: Record<number, Level> = { 9: 'warn', 19: 'bad', 24: 'warn' };
        for (const spot of shape.cells) {
            const box = el('div', 'scx-cell');
            box.style.gridColumn = String(spot.col + 1);
            box.style.gridRow = String(spot.row + 1);
            paint(box, spot.day > 26 ? colours.future : colours.level[pattern[spot.day] || 'good']);
            grid.appendChild(box);
        }
        return grid;
    }

    render(view: View): void {
        const hadFocus = this.clear();
        this.view = view;
        const { model, colours, t } = view;
        this.frame(view.locale, colours, view.fontSize, view.width, view.height);
        this.root.setAttribute('role', 'group');
        this.root.setAttribute('aria-label', t('Aria_visual'));

        const single = model.panels.length === 1;
        const sizes = model.panels.map(panel => ({ cols: SHAPES[panel.shape].cols, rows: SHAPES[panel.shape].rows }));
        // What surrounds the shapes. When the visual is too small for readable
        // boxes, the surroundings give way one by one: legend, counts, header,
        // titles, and the notes last.
        const show = { legend: view.legend !== 'off', summary: view.showSummary, header: true, title: view.showTitle, notes: view.notes.length > 0 };
        const giveWay: (keyof typeof show)[] = ['legend', 'summary', 'header', 'title', 'notes'];
        let scroller: HTMLElement, layout: Layout, reserved: number;
        let settled = false;
        for (;;) {
            while (this.root.firstChild) this.root.removeChild(this.root.firstChild);
            const context = show.title && !single ? this.contextTitle(view) : '';
            const header = show.header ? this.header(view, context) : null;
            const legend = show.legend ? this.legend(view) : null;
            const notes = show.notes ? this.notes(view) : null;
            scroller = el('div', 'scx-scroll');
            if (header) this.root.appendChild(header);
            if (legend && view.legend === 'top') this.root.appendChild(legend);
            this.root.appendChild(scroller);
            if (legend && view.legend !== 'top') this.root.appendChild(legend);
            if (notes) this.root.appendChild(notes);
            // These parts are in the page now, so their real heights decide
            // how much room the shapes get.
            reserved = [header, legend, notes].reduce((sum, part) => sum + (part ? part.offsetHeight : 0), 0);
            layout = computeLayout({
                width: view.width, height: view.height, reserved, panels: sizes,
                monthsPerGroup: model.groups.length > 1 && model.months.length > 1 ? model.months.length : 0,
                showTitle: show.title, showSummary: show.summary, perRow: view.perRow, fontSize: view.fontSize,
            });
            if (settled) break;
            const next = giveWay.find(part => show[part]);
            if (next) {
                // Legend, counts and header make way for readable boxes; titles
                // and notes only when the shapes would not fit at all.
                const needed = next === 'title' || next === 'notes' ? MIN_CELL : READABLE_CELL;
                if (!layout.scroll && layout.cell >= needed) break;
                show[next] = false;
                continue;
            }
            // Nothing left to give way. Many shapes that still do not fit will
            // scroll, so the surroundings cost no box size: bring them back
            // (titles and notes always, the rest when there is height for it).
            if (!layout.scroll || single) break;
            show.title = view.showTitle;
            show.notes = view.notes.length > 0;
            if (view.height >= 240) { show.legend = view.legend !== 'off'; show.summary = view.showSummary; show.header = true; }
            settled = true;
        }
        scroller.style.height = px(Math.max(0, view.height - reserved));
        scroller.classList.toggle('scx-scrolls', layout.scroll);
        const drawn: View = { ...view, showTitle: show.title, showSummary: show.summary };
        const panels = el('div', 'scx-panels');
        panels.style.gridTemplateColumns = `repeat(${layout.columns}, ${px(layout.panelWidth)})`;
        panels.style.gridAutoRows = px(layout.panelHeight);
        panels.style.gap = px(layout.panelGap);
        const monthLong = safeFormat(view.locale, { month: 'long', year: 'numeric' });
        const dayLong = safeFormat(view.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const anySelected = view.selected.size > 0;
        let today = '';
        for (const panel of model.panels) {
            const title = this.panelTitle(drawn, panel, layout, monthLong);
            panels.appendChild(this.panel(drawn, panel, layout, title, monthLong.format(noon(panel.month + '-01')), dayLong, anySelected));
            if (!today) { const now = panel.cells.find(cell => cell.today); if (now) today = cellKey(panel, now); }
        }
        scroller.appendChild(panels);

        // Roving focus: exactly one box is in the tab order.
        if (!this.nodes.has(this.current)) this.current = today && this.nodes.has(today) ? today : (this.nodes.keys().next().value as string | undefined) || '';
        const active = this.nodes.get(this.current);
        if (active) { active.tabIndex = 0; if (hadFocus) active.focus({ preventScroll: true }); }
    }

    private contextTitle(view: View): string {
        const { model } = view;
        if (model.months.length === 1) return capital(safeFormat(view.locale, { month: 'long', year: 'numeric' }).format(noon(model.months[0] + '-01')), view.locale);
        const first = model.months[0].slice(0, 4), last = model.months[model.months.length - 1].slice(0, 4);
        return first === last ? first : `${first}–${last}`;
    }
    private panelTitle(view: View, panel: Panel, layout: Layout, monthLong: Intl.DateTimeFormat): string {
        const { model, t } = view;
        const date = noon(panel.month + '-01');
        const oneYear = model.months[0].slice(0, 4) === model.months[model.months.length - 1].slice(0, 4);
        const group = panel.group === null ? t('Blank') : panel.group;
        if (model.panels.length === 1) {
            const month = monthLong.format(date);
            if (view.merged) return t('Title_allGroups', capital(month, view.locale));
            // One group left (for example after a slicer): keep its name.
            return panel.group !== null ? `${group} \u00b7 ${month}` : capital(month, view.locale);
        }
        const narrow = layout.panelWidth < 150;
        const month = safeFormat(view.locale, oneYear ? { month: narrow ? 'short' : 'long' } : { month: 'short', year: '2-digit' }).format(date);
        if (model.groups.length > 1 || panel.group !== null) return model.months.length === 1 ? group : `${group} · ${month}`;
        return capital(month, view.locale);
    }

    private header(view: View, context: string): HTMLElement | null {
        const { model, t } = view;
        const counter = view.showCounter ? model.counter : null;
        if (!context && !counter) return null;
        const header = el('div', 'scx-header');
        header.appendChild(el('div', 'scx-context', context));
        if (counter) {
            const one = counter.days === 1;
            const label = view.labels.bad;
            const caption = counter.since ? t(one ? 'Counter_since_one' : 'Counter_since', label) : t(one ? 'Counter_without_one' : 'Counter_without', label);
            const block = el('div', 'scx-counter');
            block.appendChild(el('span', 'scx-counter-number', String(counter.days)));
            block.appendChild(el('span', 'scx-counter-caption', caption));
            header.appendChild(block);
        }
        return header;
    }
    private swatch(view: View, level: Level, size: number): HTMLElement {
        const box = el('span', 'scx-swatch');
        box.style.width = px(size);
        box.style.height = px(size);
        paint(box, view.colours.level[level]);
        const mark = MARK[level];
        if (mark && (view.showMarks || view.colours.highContrast) && size >= 10) box.appendChild(this.mark(mark, Math.round(size * 0.6), true));
        return box;
    }
    private mark(kind: string, size: number, centred: boolean): HTMLElement {
        const mark = el('span', `scx-mark scx-mark-${kind}${centred ? ' scx-mark-centre' : ''}`);
        mark.style.width = px(size);
        mark.style.height = px(size);
        mark.setAttribute('aria-hidden', 'true');
        return mark;
    }
    private legend(view: View): HTMLElement {
        const { model } = view;
        const legend = el('div', 'scx-legend');
        legend.setAttribute('role', 'list');
        const levels: Level[] = ['good', 'warn', 'bad'];
        if (model.present.info) levels.push('info');
        if (model.present.off) levels.push('off');
        const size = Math.max(10, Math.round(view.fontSize * 1.05));
        for (const level of levels) {
            const item = el('span', 'scx-legend-item');
            item.setAttribute('role', 'listitem');
            item.appendChild(this.swatch(view, level, size));
            item.appendChild(el('span', 'scx-legend-label', view.labels[level]));
            legend.appendChild(item);
        }
        return legend;
    }
    private notes(view: View): HTMLElement {
        const notes = el('div', 'scx-notes');
        notes.setAttribute('role', 'status');
        for (const text of view.notes) {
            const line = el('div', 'scx-note', text);
            line.title = text;
            notes.appendChild(line);
        }
        return notes;
    }

    private panel(view: View, panel: Panel, layout: Layout, title: string, monthName: string, dayLong: Intl.DateTimeFormat, anySelected: boolean): HTMLElement {
        const { colours, t } = view;
        const shape = SHAPES[panel.shape];
        const section = el('section', 'scx-panel');
        const groupName = panel.group === null ? '' : panel.group;
        section.setAttribute('role', 'group');
        section.setAttribute('aria-label', groupName ? `${groupName}, ${monthName}` : monthName);
        section.style.padding = px(layout.pad);
        if (view.showTitle) {
            const heading = el('div', 'scx-title', title);
            heading.style.fontSize = px(layout.titleFont);
            heading.style.height = px(layout.titleHeight);
            heading.style.lineHeight = px(layout.titleHeight);
            heading.title = title;
            section.appendChild(heading);
        }
        const grid = el('div', 'scx-shape');
        grid.dataset.shape = panel.shape;
        grid.style.gridTemplateColumns = `repeat(${shape.cols}, ${px(layout.cell)})`;
        grid.style.gridAutoRows = px(layout.cell);
        grid.style.gap = px(layout.gap);
        const radius = px(Math.max(1, Math.min(4, Math.round(layout.cell * 0.09))));
        const marks = (view.showMarks || colours.highContrast) && layout.marks;
        const numbers = view.showNumbers && layout.numberFont > 0;
        for (const spot of shape.cells) {
            const cell = panel.cells[spot.day - 1];
            const box = el('div', `scx-cell scx-${cell.level}`);
            box.style.gridColumn = String(spot.col + 1);
            box.style.gridRow = String(spot.row + 1);
            box.style.borderRadius = radius;
            if (cell.level === 'outside' || cell.day === null) {
                paint(box, colours.outside);
                box.setAttribute('aria-hidden', 'true');
                grid.appendChild(box);
                continue;
            }
            const style = cell.level === 'none' ? colours.none : cell.level === 'pending' ? colours.pending : cell.level === 'future' ? colours.future : colours.level[cell.level as Level];
            paint(box, style);
            const key = cellKey(panel, cell);
            const selected = view.selected.has(key);
            const label = view.labels[cell.level as LabelKey] || '';
            const said = [dayLong.format(noon(cell.day)), label];
            if (cell.statuses.length && !(cell.statuses.length === 1 && cell.statuses[0] === label)) said.push(cell.statuses.slice(0, 3).join(', '));
            if (cell.today) said.push(t('Aria_today'));
            // A day with records can be selected (a toggle button); any other
            // day is a labelled picture of its status.
            const live = cell.rows.length > 0 && view.interactive;
            box.setAttribute('role', live ? 'button' : 'img');
            box.setAttribute('aria-label', said.join(', '));
            box.tabIndex = -1;
            box.dataset.key = key;
            if (live) { box.setAttribute('aria-pressed', selected ? 'true' : 'false'); box.classList.add('scx-live'); }
            if (cell.today) box.classList.add('scx-today');
            if (selected) box.classList.add('scx-selected');
            else if (anySelected) box.classList.add('scx-dim');
            if (numbers) {
                const number = el('span', 'scx-num', String(cell.box));
                number.style.fontSize = px(layout.numberFont);
                box.appendChild(number);
            }
            const mark = MARK[cell.level];
            if (mark && marks) box.appendChild(this.mark(mark, Math.max(5, Math.round(layout.cell * (numbers ? 0.22 : 0.5))), !numbers));
            this.refs.set(key, { panel, cell });
            this.nodes.set(key, box);
            grid.appendChild(box);
        }
        section.appendChild(grid);
        if (view.showSummary) {
            const summary = el('div', 'scx-summary');
            summary.style.fontSize = px(layout.summaryFont);
            summary.style.height = px(layout.summaryHeight);
            summary.style.lineHeight = px(layout.summaryHeight);
            const shown: Level[] = ['bad', 'warn'];
            if (panel.counts.info) shown.push('info');
            shown.push('good');
            const spoken: string[] = [];
            const size = Math.max(7, Math.round(layout.summaryFont * 0.85));
            for (const level of shown) {
                const item = el('span', 'scx-count');
                item.appendChild(this.swatch(view, level, size));
                item.appendChild(el('span', undefined, String(panel.counts[level])));
                item.setAttribute('aria-hidden', 'true');
                summary.appendChild(item);
                spoken.push(`${view.labels[level]}: ${panel.counts[level]}`);
            }
            summary.setAttribute('role', 'note');
            summary.setAttribute('aria-label', spoken.join(', '));
            summary.title = spoken.join(' · ');
            section.appendChild(summary);
        }
        return section;
    }

    // ---- interaction -------------------------------------------------------
    private keyOf(target: EventTarget | null): string {
        let node = target as HTMLElement | null;
        while (node && node !== this.root) {
            if (node.dataset && node.dataset.key) return node.dataset.key;
            node = node.parentElement;
        }
        return '';
    }
    private onClick(event: MouseEvent): void {
        if (!this.view || !this.view.interactive) return;
        const key = this.keyOf(event.target);
        const ref = this.refs.get(key);
        if (ref) this.setCurrent(key, false);
        if (ref && ref.cell.rows.length) this.hooks.select(ref, event.ctrlKey || event.metaKey || event.shiftKey);
        else if (this.view.selected.size) this.hooks.clear();
    }
    private onMenu(event: MouseEvent): void {
        event.preventDefault();
        event.stopPropagation();
        if (!this.view || !this.view.interactive) return;
        const ref = this.refs.get(this.keyOf(event.target)) || null;
        this.hooks.menu(ref && ref.cell.rows.length ? ref : null, event.clientX, event.clientY);
    }
    private onPointer(event: MouseEvent, touch: boolean): void {
        if (!this.view) return;
        // A touch is followed by a synthetic mouse move; do not answer twice.
        if (!touch && Date.now() < this.touchUntil) return;
        const ref = this.refs.get(this.keyOf(event.target)) || null;
        this.hooks.tooltip(ref, event.clientX, event.clientY, touch);
    }
    private onTouch(event: TouchEvent): void {
        if (!this.view || !event.touches.length) return;
        this.touchUntil = Date.now() + 800;
        const touch = event.touches[0];
        const ref = this.refs.get(this.keyOf(event.target)) || null;
        this.hooks.tooltip(ref, touch.clientX, touch.clientY, true);
    }
    private onFocus(event: FocusEvent): void {
        const key = this.keyOf(event.target);
        const node = this.nodes.get(key), ref = this.refs.get(key);
        if (!node || !ref) return;
        this.setCurrent(key, false);
        // Keyboard readers get the same tooltip as the mouse, at the box.
        if (node.matches(':focus-visible')) {
            const box = node.getBoundingClientRect();
            this.hooks.tooltip(ref, box.left + box.width / 2, box.top + box.height / 2, false);
        }
    }
    private setCurrent(key: string, focus: boolean): void {
        const next = this.nodes.get(key);
        if (!next) return;
        const before = this.nodes.get(this.current);
        if (before && before !== next) before.tabIndex = -1;
        this.current = key;
        next.tabIndex = 0;
        if (focus) next.focus();
    }
    private onKey(event: KeyboardEvent): void {
        if (!this.view) return;
        const key = this.keyOf(event.target);
        const ref = this.refs.get(key);
        if (!ref) return;
        const { panel, cell } = ref;
        const shape = SHAPES[panel.shape];
        const moveTo = (box: number): void => {
            const target = panel.cells[box - 1];
            if (!target || target.day === null) return;
            this.setCurrent(cellKey(panel, target), true);
        };
        const lastDay = panel.cells.filter(c => c.day !== null).length;
        const panels = this.view.model.panels;
        const at = panels.indexOf(panel);
        const jump = (step: number): void => {
            const other = panels[at + step];
            if (!other) return;
            const target = other.cells[cell.box - 1] && other.cells[cell.box - 1].day !== null ? other.cells[cell.box - 1] : other.cells.filter(c => c.day !== null).pop();
            if (target) this.setCurrent(cellKey(other, target), true);
        };
        switch (event.key) {
            // Shapes are never mirrored, so the arrows mean the same in every language.
            case 'ArrowRight': moveTo(neighbour(shape, cell.box, 1, 0)); break;
            case 'ArrowLeft': moveTo(neighbour(shape, cell.box, -1, 0)); break;
            case 'ArrowDown': moveTo(neighbour(shape, cell.box, 0, 1)); break;
            case 'ArrowUp': moveTo(neighbour(shape, cell.box, 0, -1)); break;
            case 'Home': moveTo(1); break;
            case 'End': moveTo(lastDay); break;
            case 'PageDown': jump(1); break;
            case 'PageUp': jump(-1); break;
            case 'Enter':
            case ' ':
                if (this.view.interactive && cell.rows.length) this.hooks.select(ref, event.ctrlKey || event.metaKey || event.shiftKey);
                break;
            case 'ContextMenu':
            case 'F10': {
                if (event.key === 'F10' && !event.shiftKey) return;
                const node = this.nodes.get(key);
                if (!node || !this.view.interactive) return;
                const box = node.getBoundingClientRect();
                this.hooks.menu(cell.rows.length ? ref : null, box.left + box.width / 2, box.top + box.height / 2);
                break;
            }
            // Escape is left alone: Power BI uses it to leave the visual.
            default: return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    destroy(): void {
        this.clear();
        if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
    }
}
