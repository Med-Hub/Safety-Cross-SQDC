/** Microsoft-managed "SQDC Pro" entitlement; independent of report data.
 * Licensing API: https://learn.microsoft.com/power-bi/developer/visuals/licensing-api
 * ServicePlanState values from Microsoft's visuals-api.d.ts:
 * Inactive=0, Active=1, Warning=2, Suspended=3, Unknown=4.
 * No report property, browser storage, URL flag, data value or email can
 * grant access: only the plan list returned by the Power BI host.
 */
export type LicenceState = 'unconfigured' | 'pending' | 'licensed' | 'unlicensed' | 'unavailable' | 'unsupported';
export interface LicenceTransport {
    getPlans(): PromiseLike<unknown>;
    /** Microsoft's persistent "licence required" icon (edit mode only). */
    notifyRequired?(): PromiseLike<unknown>;
    /** Microsoft's ten-second "feature blocked" banner. */
    notifyBlocked?(tooltip: string): PromiseLike<unknown>;
    clearNotification?(): PromiseLike<unknown>;
}
export function evaluateLicence(serviceId: string, raw: unknown): LicenceState {
    if (!serviceId.trim()) return 'unconfigured';
    if (!raw || typeof raw !== 'object') return 'unavailable';
    const value = raw as Record<string, unknown>;
    if (value.isLicenseUnsupportedEnv === true) return 'unsupported';
    if (value.isLicenseUnsupportedEnv !== false || value.isLicenseInfoAvailable !== true) return 'unavailable';
    if (value.plans !== undefined && value.plans !== null && !Array.isArray(value.plans)) return 'unavailable';
    const plans = (value.plans || []) as unknown[];
    const usable = plans.some(plan => {
        if (!plan || typeof plan !== 'object') return false;
        const p = plan as Record<string, unknown>;
        // Power BI returns only the plans the user holds for THIS visual
        // ("Licenses purchased for any other visuals aren't included in the
        // response", Microsoft's licensing API page), and this offer has one
        // paid plan. So any active plan is the SQDC Pro licence. The exact
        // Service ID string is not required to match, because Partner Center
        // shows it only after the offer is published; a paying customer must
        // never be locked out by a differently formatted ID.
        return typeof p.spIdentifier === 'string' && p.spIdentifier.length > 0 && (p.state === 1 || p.state === 2);
    });
    return usable ? 'licensed' : 'unlicensed';
}
/** One lookup per visual instance, as Microsoft recommends. The host caches
 * licence data for the Power BI session; reopen or refresh the report after a
 * licence is assigned. A timeout can never unlock the paid features, and a
 * late answer cannot override a timeout or a disposed visual.
 */
export class ProLicence {
    public state: LicenceState;
    private started = false;
    private disposed = false;
    private flight?: Promise<void>;
    private finish?: () => void;
    private lastBannerAt = -Infinity;
    private lastBannerText = '';
    private iconRequested = false;
    private notificationShown = false;
    constructor(
        private readonly serviceId: string,
        private readonly transport: LicenceTransport | undefined,
        private readonly changed: () => void,
        private readonly timeoutMs = 15_000,
        private readonly now: () => number = () => Date.now(),
    ) {
        this.state = serviceId.trim() ? 'pending' : 'unconfigured';
    }
    private emitChange(): void {
        // A renderer failure must not strand the licence promise or grant access.
        try { this.changed(); } catch { /* The consumer reports its own render errors. */ }
    }
    get allowed(): boolean { return !this.disposed && this.state === 'licensed'; }
    /** The lookup has an answer (or was never possible). */
    get settled(): boolean { return this.state !== 'pending'; }
    start(): Promise<void> {
        if (this.flight) return this.flight;
        if (this.started || this.disposed) return Promise.resolve();
        this.started = true;
        if (this.state === 'unconfigured') return Promise.resolve();
        if (!this.transport) { this.state = 'unsupported'; this.emitChange(); return Promise.resolve(); }
        this.flight = new Promise<void>(resolve => {
            let settled = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const settle = (state?: LicenceState): void => {
                if (settled) return;
                settled = true;
                if (timer !== undefined) clearTimeout(timer);
                this.finish = undefined;
                if (!this.disposed && state) { this.state = state; this.emitChange(); }
                resolve();
            };
            this.finish = () => settle();
            timer = setTimeout(() => settle('unavailable'), this.timeoutMs);
            try {
                const pending = this.transport!.getPlans();
                if (!pending || typeof pending.then !== 'function') { settle('unavailable'); return; }
                Promise.resolve(pending).then(raw => {
                    try { settle(evaluateLicence(this.serviceId, raw)); }
                    catch { settle('unavailable'); }
                }, () => settle('unavailable'));
            } catch { settle('unavailable'); }
        });
        return this.flight;
    }
    /** Tell the reader, through Microsoft's own notifications only, that the
     * report asks for a paid feature they have no licence for. The free safety
     * cross keeps working; nothing is drawn over it. "Not purchased" is only
     * reported when Microsoft said so: an unavailable or unsupported lookup is
     * never reported as a missing licence.
     */
    async notifyBlocked(tooltip: string): Promise<boolean> {
        if (this.disposed || this.state !== 'unlicensed' || !this.transport) return false;
        if (!this.iconRequested && this.transport.notifyRequired) {
            this.iconRequested = true;
            try { if ((await this.transport.notifyRequired()) === true) this.notificationShown = true; }
            catch { /* The icon is optional; the banner below is still tried. */ }
            if (this.disposed) return false;
        }
        if (!this.transport.notifyBlocked) return false;
        const text = tooltip.slice(0, 500);
        const now = this.now();
        // One banner per blocked configuration; never a banner on every redraw.
        if (text === this.lastBannerText || now - this.lastBannerAt < 10_000) return false;
        this.lastBannerAt = now;
        this.lastBannerText = text;
        try {
            const displayed = await this.transport.notifyBlocked(text);
            if (this.disposed) return false;
            if (displayed === true) this.notificationShown = true;
            return displayed === true;
        } catch { return false; }
    }
    /** The report no longer asks for a paid feature: remove Microsoft's notice. */
    async clearNotification(): Promise<void> {
        this.lastBannerText = '';
        if (this.disposed || (!this.notificationShown && !this.iconRequested) || !this.transport?.clearNotification) return;
        this.iconRequested = false;
        try { await this.transport.clearNotification(); if (!this.disposed) this.notificationShown = false; }
        catch { /* Host notifications must never break the free visual. */ }
    }
    dispose(): void { this.disposed = true; this.finish?.(); }
}
