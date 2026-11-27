/** Small host-contract helpers with no SDK or DOM dependency. */

/** API 5.x reports the interaction policy in hostCapabilities (dashboard tiles
 * are not interactive). A legacy top-level flag is honoured if a host has one. */
export function interactionsAllowedBy(host: unknown): boolean {
    const h = host as { hostCapabilities?: { allowInteractions?: unknown }; allowInteractions?: unknown } | undefined;
    const flag = h?.hostCapabilities?.allowInteractions ?? h?.allowInteractions;
    return flag !== false;
}
