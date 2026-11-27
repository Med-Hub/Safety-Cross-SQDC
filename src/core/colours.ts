/** Colours for the day boxes: report theme, fixed palettes, author overrides,
 * and Windows high-contrast mode. No DOM and no Power BI types. */
import { Level } from './status';

export type PaletteId = 'theme' | 'traffic' | 'cvd';
export interface Theme {
    foreground: string;
    background: string;
    secondary: string;
    tertiary: string;
    light: string;
    positive: string;
    neutral: string;
    negative: string;
    accent: string;
    highContrast: null | { foreground: string; background: string; selected: string; link: string };
}
/** Power BI's default theme, used only where the host gives no colour. */
export const DEFAULT_THEME: Readonly<Theme> = Object.freeze({
    foreground: '#252423', background: '#FFFFFF', secondary: '#605E5C', tertiary: '#B3B0AD', light: '#F3F2F1',
    positive: '#1AAB40', neutral: '#D9B300', negative: '#D64554', accent: '#118DFF', highContrast: null,
});

export function normaliseColour(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    let m = /^#([\da-f])([\da-f])([\da-f])$/i.exec(text);
    if (m) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
    m = /^#([\da-f]{6})([\da-f]{2})?$/i.exec(text);
    return m ? ('#' + m[1]).toUpperCase() : null;
}

/** The key under which this visual asks the theme for its first data colour. */
export const ACCENT_KEY = 'Safety cross other';

export function readTheme(palette: unknown): Theme {
    const p = (palette && typeof palette === 'object' ? palette : {}) as Record<string, unknown> & { getColor?: (key: string) => { value?: unknown } };
    const pick = (name: string, fallback: string): string => normaliseColour((p[name] as { value?: unknown } | undefined)?.value) || fallback;
    let accent: string | null = null;
    try { if (typeof p.getColor === 'function') accent = normaliseColour(p.getColor(ACCENT_KEY)?.value); } catch { accent = null; }
    const theme: Theme = {
        foreground: pick('foreground', DEFAULT_THEME.foreground),
        background: pick('background', DEFAULT_THEME.background),
        secondary: pick('foregroundNeutralSecondary', DEFAULT_THEME.secondary),
        tertiary: pick('foregroundNeutralTertiary', DEFAULT_THEME.tertiary),
        light: pick('backgroundLight', DEFAULT_THEME.light),
        positive: pick('positive', DEFAULT_THEME.positive),
        neutral: pick('neutral', DEFAULT_THEME.neutral),
        negative: pick('negative', DEFAULT_THEME.negative),
        accent: accent || DEFAULT_THEME.accent,
        highContrast: null,
    };
    if (p.isHighContrast === true) {
        theme.highContrast = { foreground: theme.foreground, background: theme.background, selected: pick('foregroundSelected', theme.foreground), link: pick('hyperlink', theme.foreground) };
    }
    return theme;
}

function rgb(hex: string): [number, number, number] {
    const h = normaliseColour(hex) || '#000000';
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function toHex(c: readonly number[]): string { return '#' + c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
/** weight of a in an sRGB mix of a over b. */
export function mix(a: string, b: string, weight: number): string {
    const x = rgb(a), y = rgb(b);
    return toHex(x.map((v, i) => v * weight + y[i] * (1 - weight)));
}
export function luminance(hex: string): number {
    const channel = (v: number): number => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const [r, g, b] = rgb(hex);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
export function contrast(a: string, b: string): number {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Readable text on a filled box. White or near-black, whichever contrasts
 * more; pure black where near-black would fall short of 4.5:1 (mid-tone fills
 * such as the default theme red). One of the three always reaches 4.5:1. */
export function textOn(fill: string): string {
    const white = contrast(fill, '#FFFFFF'), soft = contrast(fill, '#1B1B1B'), black = contrast(fill, '#000000');
    if (white >= black) return '#FFFFFF';
    return soft >= 4.5 ? '#1B1B1B' : '#000000';
}

/** Fixed palettes. 'traffic' is the classic green/amber/red and the default:
 * Power BI's own theme sentiment colours are pale tints (measured in Power BI
 * Desktop, November 2026: #9FD89F, #FDCFB4, #EEACB2), which makes warning and
 * problem days hard to tell apart at a glance. 'cvd' uses the
 * Okabe-Ito colours, chosen to stay distinct with colour-vision deficiency. */
const FIXED: Record<'traffic' | 'cvd', Record<Level, string>> = {
    traffic: { good: '#5BC47C', warn: '#F2C811', bad: '#C4314B', info: '#4F8FD6', off: '#E1DFDD' },
    cvd: { good: '#56B4E9', warn: '#F0E442', bad: '#D55E00', info: '#CC79A7', off: '#E1DFDD' },
};

export function paletteColours(id: PaletteId, theme: Theme): Record<Level, string> {
    if (id === 'traffic' || id === 'cvd') return { ...FIXED[id], off: mix(theme.foreground, theme.background, 0.12) };
    return { good: theme.positive, warn: theme.neutral, bad: theme.negative, info: theme.accent, off: mix(theme.foreground, theme.background, 0.12) };
}

/** Rest days read quieter: secondary text when it is still legible. */
function restStyle(style: BoxStyle, secondary: string): BoxStyle {
    return contrast(secondary, style.fill) >= 4.5 ? { ...style, text: secondary } : style;
}

export interface BoxStyle { fill: string; text: string; border: string; borderStyle: 'solid' | 'dashed' | 'dotted'; borderWidth: number }
export interface Colours {
    level: Record<Level, BoxStyle>;
    none: BoxStyle;
    pending: BoxStyle;
    future: BoxStyle;
    outside: BoxStyle;
    foreground: string;
    background: string;
    secondary: string;
    /** Ring around today and around selected boxes. */
    ring: string;
    highContrast: boolean;
}

export function resolveColours(theme: Theme, palette: PaletteId, overrides: Partial<Record<Level, string | null | undefined>>): Colours {
    const hc = theme.highContrast;
    if (hc) {
        // High contrast: system colours only. Status is carried by the fill
        // pattern and the status marks, never by hue.
        const line = (width: number): BoxStyle => ({ fill: hc.background, text: hc.foreground, border: hc.foreground, borderStyle: 'solid', borderWidth: width });
        return {
            level: {
                bad: { fill: hc.foreground, text: hc.background, border: hc.foreground, borderStyle: 'solid', borderWidth: 1 },
                warn: line(3), info: line(2), good: line(1),
                off: { fill: hc.background, text: hc.foreground, border: hc.foreground, borderStyle: 'dotted', borderWidth: 1 },
            },
            none: line(1), pending: line(1),
            future: { fill: hc.background, text: hc.foreground, border: hc.foreground, borderStyle: 'dashed', borderWidth: 1 },
            outside: { fill: 'transparent', text: hc.foreground, border: hc.foreground, borderStyle: 'dotted', borderWidth: 1 },
            foreground: hc.foreground, background: hc.background, secondary: hc.foreground, ring: hc.selected, highContrast: true,
        };
    }
    const base = paletteColours(palette, theme);
    const filled = (name: Level): BoxStyle => {
        const fill = normaliseColour(overrides[name]) || base[name];
        return { fill, text: textOn(fill), border: fill, borderStyle: 'solid', borderWidth: 1 };
    };
    // 3:1 against the background, the minimum for a box outline.
    const quiet = mix(theme.foreground, theme.background, 0.55);
    return {
        level: { bad: filled('bad'), warn: filled('warn'), info: filled('info'), good: filled('good'), off: restStyle(filled('off'), theme.secondary) },
        none: { fill: theme.background, text: theme.secondary, border: quiet, borderStyle: 'solid', borderWidth: 1 },
        pending: { fill: theme.background, text: theme.foreground, border: quiet, borderStyle: 'solid', borderWidth: 1 },
        future: { fill: theme.background, text: theme.secondary, border: quiet, borderStyle: 'dashed', borderWidth: 1 },
        outside: { fill: 'transparent', text: theme.secondary, border: mix(theme.foreground, theme.background, 0.25), borderStyle: 'dotted', borderWidth: 1 },
        foreground: theme.foreground, background: theme.background, secondary: theme.secondary, ring: theme.foreground, highContrast: false,
    };
}
