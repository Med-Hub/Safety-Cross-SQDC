/** Safety Cross & SQDC: one box per day of the month, coloured by status.
 *
 * This file is the Power BI glue: it reads the host's table view and Format
 * pane values, asks the core for the model, and wires tooltips, selection
 * (cross-filtering), the context menu, rendering events and the licence.
 * The visual makes no network calls and stores nothing.
 */
import powerbi from 'powerbi-visuals-api';
import { FormattingSettingsService } from 'powerbi-visuals-utils-formattingmodel';
import './style/visual.less';

import { Colours, paletteColours, readTheme, resolveColours } from './core/colours';
import { localDay, noon } from './core/days';
import { formatNumber } from './core/format';
import { interactionsAllowedBy } from './core/hostPolicy';
import { ProLicence } from './core/licence';
import { buildModel, Model } from './core/model';
import { applyLicence, LIMITS, normaliseOptions, Options, proRequested, REST_DAYS } from './core/options';
import { readTable, ReadResult } from './core/reader';
import { RenderCompletion, RenderLifecycle } from './core/renderLifecycle';
import { Level } from './core/status';
import { Translate, translator } from './i18n/strings';
import { PRO_SERVICE_ID } from './licensing/config';
import { licenceTransport } from './licensing/hostTransport';
import { buildFormatModel, rawOptions } from './settings';
import { cellKey, CellRef, LabelKey, Renderer } from './ui/renderer';

import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import ISelectionId = powerbi.visuals.ISelectionId;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import VisualTooltipDataItem = powerbi.extensibility.VisualTooltipDataItem;

/** The licence answer normally arrives at once. A slow host is treated as
 * "could not check" well before the rendering watchdog (15 s) would fire. */
const LICENCE_TIMEOUT_MS = 8000;

export class Visual implements IVisual {
    private readonly host: IVisualHost;
    private readonly renderer: Renderer;
    private readonly rendering: RenderLifecycle<VisualUpdateOptions>;
    private readonly licence: ProLicence;
    private readonly selection: ISelectionManager;
    private readonly formatting = new FormattingSettingsService();
    private readonly locale: string;
    private readonly t: Translate;

    private table: powerbi.DataViewTable | undefined;
    private read: ReadResult = readTable(null);
    private raw: Record<string, unknown> = {};
    private options: Options = normaliseOptions(null);
    private width = 0;
    private height = 0;
    private hasFields = false;
    private truncated = false;
    private model: Model | null = null;
    /** Row position -> selection id, built only when a row is first needed. */
    private readonly ids = new Map<number, ISelectionId | null>();
    /** Keys of the selected day boxes. */
    private selected = new Set<string>();
    /** An update that waits for the licence answer before it can draw. */
    private waiting: RenderCompletion | undefined;
    private drawn = false;
    private destroyed = false;
    private tipKey = '';

    // Optional because the SDK's generated plugin declares it that way.
    constructor(options?: VisualConstructorOptions) {
        if (!options) throw new Error('Power BI did not provide the visual host.');
        this.host = options.host;
        this.locale = typeof this.host.locale === 'string' && this.host.locale ? this.host.locale : 'en-US';
        // Texts come from Power BI's localization manager (stringResources),
        // with the built-in tables as the fallback.
        let lookup: ((key: string) => string) | undefined;
        try { const manager = this.host.createLocalizationManager(); lookup = key => manager.getDisplayName(key); } catch { lookup = undefined; }
        this.t = translator(this.locale, lookup);
        this.rendering = new RenderLifecycle<VisualUpdateOptions>(this.host.eventService);
        this.selection = this.host.createSelectionManager();
        this.renderer = new Renderer(options.element, {
            select: (ref, multi) => this.onSelect(ref, multi),
            clear: () => this.onClear(),
            menu: (ref, x, y) => this.onMenu(ref, x, y),
            tooltip: (ref, x, y, touch) => this.onTooltip(ref, x, y, touch),
        });
        // Bookmarks and other visuals can set this visual's selection.
        this.selection.registerOnSelectCallback(ids => this.onHostSelection(ids as ISelectionId[]));
        this.licence = new ProLicence(PRO_SERVICE_ID, licenceTransport(this.host), () => this.onLicence(), LICENCE_TIMEOUT_MS);
        void this.licence.start();
    }

    public update(options: VisualUpdateOptions): void {
        // A newer update replaces one that was still waiting for the licence;
        // the older one ends first, so events never interleave.
        if (this.waiting) { this.waiting.finish(); this.waiting = undefined; }
        const cycle = this.rendering.begin(options);
        try {
            const dataView = options.dataViews && options.dataViews[0];
            this.width = Math.max(0, Math.floor(options.viewport?.width || 0));
            this.height = Math.max(0, Math.floor(options.viewport?.height || 0));
            this.table = dataView?.table;
            this.ids.clear();
            this.raw = rawOptions(dataView?.metadata?.objects);
            this.options = normaliseOptions(this.raw);
            this.read = readTable(this.table, this.locale);
            this.hasFields = !!(dataView?.metadata?.columns && dataView.metadata.columns.length);
            this.truncated = !!dataView?.metadata?.segment;
            // The host clears this visual's selection when another visual is
            // clicked; by the next update its answer is final.
            if (this.selected.size) { try { if (!this.selection.hasSelection()) this.selected = new Set(); } catch { this.selected = new Set(); } }
            // A report that asks for paid features is drawn once the licence
            // answer is in, so an export never captures the wrong layout.
            if (!this.licence.settled && proRequested(this.options, this.read.bound.group).length) {
                this.waiting = cycle;
                void this.licence.start();
                return;
            }
            this.draw(cycle);
        } catch {
            cycle.fail(this.t('Error_draw'));
        }
    }

    private onLicence(): void {
        if (this.destroyed) return;
        if (this.waiting) {
            const cycle = this.waiting;
            this.waiting = undefined;
            this.draw(cycle);
        } else if (this.drawn) this.draw();
    }

    private draw(cycle?: RenderCompletion): void {
        try {
            this.paint();
            this.drawn = true;
            cycle?.finish();
        } catch {
            try { this.renderer.message({ kind: 'message', text: this.t('Error_draw') }, this.frame(this.colours())); } catch { /* Nothing more can be shown. */ }
            cycle?.fail(this.t('Error_draw'));
        }
    }

    private colours(): Colours {
        return resolveColours(readTheme(this.host.colorPalette), this.options.palette, this.options.colours);
    }
    private frame(colours: Colours): { width: number; height: number; colours: Colours; t: Translate; locale: string; fontSize: number } {
        return { width: this.width, height: this.height, colours, t: this.t, locale: this.locale, fontSize: this.options.fontSize };
    }

    private paint(): void {
        const { t, read } = this;
        const colours = this.colours();
        const frame = this.frame(colours);
        this.model = null;
        this.hideTooltip();
        if (!this.hasFields || !read.bound.date) {
            void this.licence.clearNotification();
            this.renderer.message({ kind: 'landing', note: this.hasFields ? t('Note_needDate') : undefined }, frame);
            return;
        }
        if (read.dateProblem === 'hierarchy' || read.dateProblem === 'type') {
            void this.licence.clearNotification();
            this.renderer.message({ kind: 'message', text: t(read.dateProblem === 'hierarchy' ? 'Note_hierarchy' : 'Note_dateType') }, frame);
            return;
        }

        const gate = applyLicence(this.options, read.bound.group, this.licence.allowed);
        const o = gate.options;
        const model = buildModel(read.rows, {
            today: localDay(new Date()),
            hasStatus: read.bound.status, statusIsMeasure: read.statusIsMeasure, hasValue: read.bound.value,
            keywords: o.keywords, goal: o.goal, target: o.target, band: o.band,
            emptyDays: o.emptyDays, restDays: REST_DAYS[o.rest], months: o.months, split: gate.split,
            shape: o.shape, groupOrder: o.groupOrder, maxPanels: LIMITS.maxPanels,
        });
        if (model.empty) {
            void this.licence.clearNotification();
            this.renderer.message({ kind: 'message', text: t('Note_empty') }, frame);
            return;
        }
        this.model = model;

        const notes: string[] = [];
        if (!read.bound.status && !read.bound.value) notes.push(t('Note_needStatus'));
        if (gate.blocked.length) {
            // A missing licence is reported by Microsoft's own notification
            // only. The other states are not "not purchased", so they get a
            // plain note instead.
            const state = this.licence.state;
            if (state === 'unlicensed') void this.licence.notifyBlocked(t('Lic_blocked'));
            else if (state === 'unsupported') notes.push(t('Lic_unsupported'));
            else if (state === 'unconfigured') notes.push(t('Lic_unconfigured'));
            else notes.push(t('Lic_unavailable'));
        } else void this.licence.clearNotification();
        if (model.rowsSkipped) notes.push(t('Note_skipped', model.rowsSkipped));
        if (model.hiddenPanels) notes.push(t('Note_hidden', model.hiddenPanels));
        if (this.truncated) notes.push(t('Note_truncated'));

        // Boxes may have gone with new data or another layout.
        if (this.selected.size) {
            const alive = new Set<string>();
            for (const panel of model.panels) for (const cell of panel.cells) { const key = cellKey(panel, cell); if (this.selected.has(key) && cell.rows.length) alive.add(key); }
            this.selected = alive;
        }

        this.renderer.render({
            ...frame, model,
            showTitle: o.showTitle, showSummary: o.showSummary, showCounter: o.showCounter && (read.bound.status || read.bound.value),
            showNumbers: o.showNumbers, showMarks: o.showMarks, legend: read.bound.status || read.bound.value ? o.legend : 'off', perRow: o.perRow,
            labels: this.labels(model, o),
            merged: read.bound.group && !gate.split,
            selected: this.selected,
            interactive: interactionsAllowedBy(this.host),
            notes,
        });
    }

    /** The name of each level: the author's name, else the status text when
     * the data has exactly one for that level, else the generic name. */
    private labels(model: Model, o: Options): Record<LabelKey, string> {
        const t = this.t;
        const name = (level: Level, generic: string): string => {
            const own = o.labels[level];
            if (own) return own;
            const seen = model.seen[level];
            return seen.length === 1 && seen[0].length <= 28 ? seen[0] : generic;
        };
        return {
            good: name('good', t('Level_good')), warn: name('warn', t('Level_warn')), bad: name('bad', t('Level_bad')),
            info: name('info', t('Level_info')), off: name('off', t('Level_off')),
            none: t('Level_none'), pending: t('Level_pending'), future: t('Level_future'),
        };
    }

    // ---- selection ---------------------------------------------------------
    private idFor(row: number): ISelectionId | null {
        const known = this.ids.get(row);
        if (known !== undefined) return known;
        let id: ISelectionId | null = null;
        try { if (this.table) id = this.host.createSelectionIdBuilder().withTable(this.table, row).createSelectionId(); } catch { id = null; }
        this.ids.set(row, id);
        return id;
    }
    private idsFor(rows: readonly number[], limit = Infinity): ISelectionId[] {
        const out: ISelectionId[] = [];
        for (const row of rows) {
            if (out.length >= limit) break;
            const id = this.idFor(row);
            if (id) out.push(id);
        }
        return out;
    }
    private onSelect(ref: CellRef, multi: boolean): void {
        if (!this.model || !interactionsAllowedBy(this.host)) return;
        const key = cellKey(ref.panel, ref.cell);
        let next: Set<string>;
        if (multi) {
            next = new Set(this.selected);
            if (next.has(key)) next.delete(key); else next.add(key);
        } else next = this.selected.size === 1 && this.selected.has(key) ? new Set() : new Set([key]);
        const rows: number[] = [];
        if (next.size) for (const panel of this.model.panels) for (const cell of panel.cells) if (next.has(cellKey(panel, cell))) rows.push(...cell.rows);
        const ids = this.idsFor(rows);
        if (next.size && !ids.length) return;       // the host gave no row identity: nothing to select
        this.selected = next;
        try {
            if (ids.length) void this.selection.select(ids, false);
            else void this.selection.clear();
        } catch { /* Selection is optional; the drawing stays correct. */ }
        this.draw();
    }
    private onClear(): void {
        if (!this.selected.size) return;
        this.selected = new Set();
        try { void this.selection.clear(); } catch { /* See onSelect. */ }
        this.draw();
    }
    /** A bookmark (or another host action) set the selection: find its boxes. */
    private onHostSelection(ids: ISelectionId[]): void {
        if (this.destroyed) return;
        const next = new Set<string>();
        if (this.model && Array.isArray(ids) && ids.length) {
            const wanted = new Set<string>();
            for (const id of ids) { try { wanted.add(id.getKey()); } catch { /* Skip an id the host cannot name. */ } }
            for (const panel of this.model.panels) for (const cell of panel.cells) {
                if (cell.rows.some(row => { const id = this.idFor(row); try { return !!id && wanted.has(id.getKey()); } catch { return false; } })) next.add(cellKey(panel, cell));
            }
        }
        this.selected = next;
        if (this.drawn) this.draw();
    }
    private onMenu(ref: CellRef | null, x: number, y: number): void {
        const id = ref ? this.idsFor(ref.cell.rows, 1)[0] : undefined;
        try { void this.selection.showContextMenu(id || ({} as ISelectionId), { x, y }); } catch { /* No menu in this host. */ }
    }

    // ---- tooltips ----------------------------------------------------------
    private hideTooltip(): void {
        if (!this.tipKey) return;
        this.tipKey = '';
        try { this.host.tooltipService.hide({ immediately: true, isTouchEvent: false }); } catch { /* No tooltips in this host. */ }
    }
    private onTooltip(ref: CellRef | null, x: number, y: number, touch: boolean): void {
        const service = this.host.tooltipService;
        if (!service) return;
        try {
            if (!ref || !this.model) {
                if (this.tipKey) { this.tipKey = ''; service.hide({ immediately: false, isTouchEvent: touch }); }
                return;
            }
            if (typeof service.enabled === 'function' && !service.enabled()) return;
            const key = cellKey(ref.panel, ref.cell);
            const identities = this.idsFor(ref.cell.rows, 50);
            const args = { coordinates: [x, y], isTouchEvent: touch, dataItems: this.tooltipItems(ref), identities };
            if (key === this.tipKey) service.move(args);
            else { this.tipKey = key; service.show(args); }
        } catch { /* A tooltip must never break the visual. */ }
    }
    private tooltipItems(ref: CellRef): VisualTooltipDataItem[] {
        const { t, read, locale } = this;
        const { panel, cell } = ref;
        const model = this.model as Model;
        const labels = this.labels(model, this.options);
        const colours = this.colours();
        const level = cell.level;
        const isLevel = level === 'good' || level === 'warn' || level === 'bad' || level === 'info' || level === 'off';
        let dateText = cell.day || '';
        try { dateText = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(noon(cell.day as string)); } catch { /* Keep the ISO day. */ }
        const label = labels[level as LabelKey] || '';
        const items: VisualTooltipDataItem[] = [{ header: dateText, displayName: t('Tip_status'), value: label, color: isLevel ? colours.level[level as Level].fill : undefined }];
        const texts = cell.statuses.filter(text => text !== label);
        if (texts.length) {
            const shown = texts.slice(0, 4).join(', ') + (texts.length > 4 ? ' ' + t('More', texts.length - 4) : '');
            items.push({ displayName: read.names.status || t('Tip_status'), value: shown });
        }
        if (read.bound.group && panel.group !== null) items.push({ displayName: read.names.group || t('Role_Group'), value: panel.group });
        if (read.bound.value && cell.value !== null) items.push({ displayName: read.names.value || t('Tip_value'), value: formatNumber(cell.value, read.formats.value, locale) });
        if (read.bound.value && cell.target !== null && cell.rows.length) items.push({ displayName: read.bound.target && read.names.target ? read.names.target : t('Tip_target'), value: formatNumber(cell.target, read.formats.target || read.formats.value, locale) });
        if (cell.rows.length > 1) items.push({ displayName: t('Tip_records'), value: String(cell.rows.length) });
        const lead = cell.lead !== null && this.table && this.table.rows ? this.table.rows[cell.lead] : undefined;
        if (lead) for (const column of read.tooltips) {
            const value = lead[column.index] as unknown;
            if (value === null || value === undefined || value === '') continue;
            let shown: string;
            if (typeof value === 'number') shown = formatNumber(value, column.format, locale);
            else if (Object.prototype.toString.call(value) === '[object Date]') {
                try { shown = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(value as Date); } catch { shown = String(value); }
            } else shown = String(value);
            if (shown) items.push({ displayName: column.name, value: shown.slice(0, 300) });
        }
        return items;
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        const palette = paletteColours(this.options.palette, readTheme(this.host.colorPalette));
        return this.formatting.buildFormattingModel(buildFormatModel(this.options, this.raw, this.t, palette));
    }

    public destroy(): void {
        this.destroyed = true;
        this.waiting = undefined;
        this.rendering.destroy();
        this.licence.dispose();
        this.renderer.destroy();
    }
}
