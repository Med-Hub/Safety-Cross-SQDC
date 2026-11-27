/** Plain number formatting for tooltips, in the report language. Power BI
 * format strings are honoured as far as decimals and percent go. */
export function decimalsOf(format: string | null | undefined): number | null {
    if (!format) return null;
    const first = format.split(';')[0];
    if (!/[0#]/.test(first)) return null;
    const dot = first.indexOf('.');
    if (dot < 0) return 0;
    const match = /^[0#]+/.exec(first.slice(dot + 1));
    return match ? match[0].length : 0;
}
export function formatNumber(value: number, format: string | null | undefined, locale: string): string {
    if (!Number.isFinite(value)) return '';
    const percent = !!format && format.split(';')[0].includes('%');
    const decimals = decimalsOf(format);
    const options: Intl.NumberFormatOptions = decimals === null
        ? { maximumFractionDigits: percent ? 1 : 2 }
        : { minimumFractionDigits: Math.min(decimals, 6), maximumFractionDigits: Math.min(decimals, 6) };
    if (percent) options.style = 'percent';
    try { return new Intl.NumberFormat(locale || 'en', options).format(value); }
    catch { return new Intl.NumberFormat('en', options).format(value); }
}
