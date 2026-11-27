import type powerbi from 'powerbi-visuals-api';
import { LicenceTransport } from '../core/licence';
type Host = powerbi.extensibility.visual.IVisualHost;
/** LicenseNotificationType.General in Microsoft's visuals-api.d.ts: the
 * "licence required" icon with the Upgrade option (report editing only). */
const GENERAL_NOTIFICATION = 0;
/** Adapt Power BI's IPromise to a native Promise, keeping the host receiver. */
export function licenceTransport(host: Host): LicenceTransport | undefined {
    const manager = host.licenseManager;
    if (!manager || typeof manager.getAvailableServicePlans !== 'function') return undefined;
    return {
        getPlans: () => new Promise((resolve, reject) => { manager.getAvailableServicePlans().then(resolve, reject); }),
        notifyRequired: () => new Promise((resolve, reject) => {
            if (typeof manager.notifyLicenseRequired !== 'function') { resolve(false); return; }
            manager.notifyLicenseRequired(GENERAL_NOTIFICATION as powerbi.LicenseNotificationType).then(resolve, reject);
        }),
        notifyBlocked: tooltip => new Promise((resolve, reject) => {
            if (typeof manager.notifyFeatureBlocked !== 'function') { resolve(false); return; }
            manager.notifyFeatureBlocked(tooltip).then(resolve, reject);
        }),
        clearNotification: () => new Promise((resolve, reject) => {
            if (typeof manager.clearLicenseNotification !== 'function') { resolve(false); return; }
            manager.clearLicenseNotification().then(resolve, reject);
        }),
    };
}
