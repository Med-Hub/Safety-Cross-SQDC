/** The Format pane: one card per topic. Names are in the report language.
 * Property names match capabilities.json and core/options.ts. */
import type powerbi from 'powerbi-visuals-api';
import { formattingSettings } from 'powerbi-visuals-utils-formattingmodel';
import { LIMITS, Options } from './core/options';
import { Level } from './core/status';
import { StringKey, Translate } from './i18n/strings';

type Card = formattingSettings.Card;
type Slice = formattingSettings.Slice;
export const OBJECTS = ['layout', 'days', 'rules', 'colours', 'labels'] as const;

/** Flatten dataView.metadata.objects to plain values keyed by property name.
 * Colour properties ({ solid: { color } }) become their hex text. */
export function rawOptions(objects: unknown): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    if (!objects || typeof objects !== 'object') return out;
    for (const name of OBJECTS) {
        const object = (objects as Record<string, unknown>)[name];
        if (!object || typeof object !== 'object') continue;
        for (const [property, value] of Object.entries(object as Record<string, unknown>)) {
            const solid = value && typeof value === 'object' ? (value as { solid?: { color?: unknown } }).solid : undefined;
            out[property] = solid && typeof solid === 'object' ? solid.color : value;
        }
    }
    return out;
}

/** Numeric literals (ValidatorType.Min = 0, Max = 1) from the API's enum. */
function range(min: number, max: number): powerbi.visuals.NumUpDownFormat {
    return { minValue: { type: 0 as powerbi.visuals.ValidatorType.Min, value: min }, maxValue: { type: 1 as powerbi.visuals.ValidatorType.Max, value: max } };
}
function card(name: string, displayName: string, slices: Slice[]): Card {
    const made = new formattingSettings.Card();
    made.name = name;
    made.displayName = displayName;
    made.slices = slices;
    return made;
}

const SHAPE_ITEMS: [string, StringKey][] = [['cross', 'Shape_cross'], ['auto', 'Shape_auto'], ['S', 'Shape_S'], ['Q', 'Shape_Q'], ['D', 'Shape_D'], ['C', 'Shape_C'], ['P', 'Shape_P'], ['M', 'Shape_M'], ['I', 'Shape_I'], ['E', 'Shape_E']];
const LEVELS: Level[] = ['good', 'warn', 'bad', 'info', 'off'];

export function buildFormatModel(options: Options, raw: Readonly<Record<string, unknown>>, t: Translate, palette: Readonly<Record<Level, string>>): formattingSettings.Model {
    const dropdown = (name: string, label: StringKey, entries: [string, StringKey][], current: string, description?: StringKey): Slice => {
        const items = entries.map(([value, key]) => ({ value, displayName: t(key) }));
        return new formattingSettings.ItemDropdown({ name, displayName: t(label), description: description ? t(description) : undefined, items, value: items.find(item => item.value === current) || items[0] });
    };
    const toggle = (name: string, label: StringKey, value: boolean, description?: StringKey): Slice =>
        new formattingSettings.ToggleSwitch({ name, displayName: t(label), description: description ? t(description) : undefined, value });
    const number = (name: string, label: StringKey, value: number, limits?: powerbi.visuals.NumUpDownFormat, description?: StringKey): Slice =>
        new formattingSettings.NumUpDown({ name, displayName: t(label), description: description ? t(description) : undefined, value, options: limits });
    const typed = (name: string): string => (typeof raw[name] === 'string' ? (raw[name] as string) : '');
    const text = (name: string, label: StringKey, placeholder: string, description?: StringKey): Slice =>
        new formattingSettings.TextInput({ name, displayName: t(label), description: description ? t(description) : undefined, value: typed(name).slice(0, LIMITS.words), placeholder });
    const words = (name: string, label: StringKey): Slice =>
        new formattingSettings.TextArea({ name, displayName: t(label), description: t('Words_Desc'), value: typed(name).slice(0, LIMITS.words), placeholder: t('Words_Hint') });
    const colour = (level: Level): Slice =>
        new formattingSettings.ColorPicker({ name: 'colour_' + level, displayName: t(('Colour_' + level) as StringKey), value: { value: options.colours[level] || palette[level] }, defaultColor: { value: palette[level] } });

    const model = new formattingSettings.Model();
    model.cards = [
        card('layout', t('Card_Layout'), [
            dropdown('shape', 'Shape', SHAPE_ITEMS, options.shape, 'Shape_Desc'),
            dropdown('months', 'Months', [['latest', 'Months_latest'], ['all', 'Months_all']], options.months, 'Months_Desc'),
            number('perRow', 'PerRow', options.perRow, range(0, LIMITS.perRow)),
            text('groupOrder', 'GroupOrder', t('GroupOrder_Hint'), 'GroupOrder_Desc'),
            toggle('showTitle', 'ShowTitle', options.showTitle),
            toggle('showSummary', 'ShowSummary', options.showSummary),
            toggle('showCounter', 'ShowCounter', options.showCounter),
            dropdown('legend', 'Legend', [['bottom', 'Legend_bottom'], ['top', 'Legend_top'], ['off', 'Legend_off']], options.legend),
            number('fontSize', 'TextSize', options.fontSize, range(LIMITS.fontMin, LIMITS.fontMax)),
        ]),
        card('days', t('Card_Days'), [
            toggle('showNumbers', 'ShowNumbers', options.showNumbers),
            toggle('showMarks', 'ShowMarks', options.showMarks, 'Marks_Desc'),
            dropdown('emptyDays', 'EmptyDays', [['auto', 'Empty_auto'], ['good', 'Empty_good'], ['blank', 'Empty_blank']], options.emptyDays, 'EmptyDays_Desc'),
            dropdown('rest', 'RestDays', [['none', 'Rest_none'], ['satsun', 'Rest_satsun'], ['sun', 'Rest_sun'], ['frisat', 'Rest_frisat'], ['fri', 'Rest_fri']], options.rest, 'RestDays_Desc'),
        ]),
        card('rules', t('Card_Rules'), [
            words('badWords', 'BadWords'),
            words('warnWords', 'WarnWords'),
            words('goodWords', 'GoodWords'),
            words('offWords', 'OffWords'),
            dropdown('goal', 'Goal', [['low', 'Goal_low'], ['high', 'Goal_high']], options.goal),
            number('target', 'Target', options.target, undefined, 'Target_Desc'),
            number('band', 'Band', options.band, range(0, 1e12), 'Band_Desc'),
        ]),
        card('colours', t('Card_Colours'), [
            dropdown('palette', 'Palette', [['traffic', 'Palette_traffic'], ['theme', 'Palette_theme'], ['cvd', 'Palette_cvd']], options.palette),
            ...LEVELS.map(colour),
        ]),
        card('labels', t('Card_Labels'), LEVELS.map(level =>
            new formattingSettings.TextInput({ name: 'label_' + level, displayName: t(('Label_' + level) as StringKey), value: (options.labels[level] || '').slice(0, LIMITS.label), placeholder: t(('Level_' + level) as StringKey) }))),
    ];
    return model;
}
