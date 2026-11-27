/** Every text the visual shows, in English and Dutch. This file is the single
 * source: scripts/build-strings.mjs writes stringResources/<locale>/
 * resources.resjson from it for the names Power BI itself displays (field
 * wells), and scripts/check.mjs fails the build when the two differ.
 * Month and weekday names come from the browser (Intl) in the report's
 * language, so they are not listed here.
 */
export const EN = {
    // Field wells
    Role_Date: 'Date',
    Role_Date_Desc: 'One date per day or per event. Use the date itself, not the date hierarchy.',
    Role_Status: 'Status',
    Role_Status_Desc: 'Text such as Injury, Near miss or Safe. The worst status of a day sets its colour.',
    Role_Value: 'Value',
    Role_Value_Desc: 'A number compared with the target, such as incidents per day or on-time delivery.',
    Role_Target: 'Target',
    Role_Target_Desc: 'Optional target for Value. Without it, the target in the Format pane is used.',
    Role_Group: 'Group',
    Role_Group_Desc: 'Site, team or KPI. One shape per group (SQDC Pro).',
    Role_Tooltips: 'Tooltips',
    Role_Tooltips_Desc: 'Extra values to show in the tooltip.',

    // Format pane: Layout
    Card_Layout: 'Layout',
    Shape: 'Shape',
    Shape_cross: 'Safety cross',
    Shape_auto: 'Letter from group name (Pro)',
    Shape_S: 'S – Safety (Pro)',
    Shape_Q: 'Q – Quality (Pro)',
    Shape_D: 'D – Delivery (Pro)',
    Shape_C: 'C – Cost (Pro)',
    Shape_P: 'P – People (Pro)',
    Shape_M: 'M – Morale (Pro)',
    Shape_I: 'I – Inventory (Pro)',
    Shape_E: 'E – Environment (Pro)',
    Months: 'Months',
    Months_latest: 'Latest month',
    Months_all: 'All months in the data (Pro)',
    PerRow: 'Shapes per row (0 = automatic)',
    GroupOrder: 'Group order',
    GroupOrder_Hint: 'Safety, Quality, Delivery, Cost',
    ShowTitle: 'Titles',
    ShowSummary: 'Counts under each shape',
    ShowCounter: 'Days-since counter',
    Legend: 'Legend',
    Legend_bottom: 'Below',
    Legend_top: 'Above',
    Legend_off: 'Hidden',
    TextSize: 'Text size',

    // Format pane: Days
    Card_Days: 'Days',
    ShowNumbers: 'Day numbers',
    ShowMarks: 'Status marks',
    EmptyDays: 'Days without data',
    Empty_auto: 'Automatic',
    Empty_good: 'Show as good',
    Empty_blank: 'Leave blank',
    RestDays: 'Rest days',
    Rest_none: 'None',
    Rest_satsun: 'Saturday and Sunday',
    Rest_sun: 'Sunday',
    Rest_frisat: 'Friday and Saturday',
    Rest_fri: 'Friday',

    // Format pane: Status rules
    Card_Rules: 'Status rules',
    BadWords: 'Words that mean a problem',
    WarnWords: 'Words that mean a warning',
    GoodWords: 'Words that mean good',
    OffWords: 'Words that mean no work',
    Words_Hint: 'Separate words with commas',
    Goal: 'A value is good when it is',
    Goal_low: 'At or below the target',
    Goal_high: 'At or above the target',
    Target: 'Target (when no Target field)',
    Band: 'Warning margin',

    // Format pane: Colours
    Card_Colours: 'Colours',
    Palette: 'Palette',
    Palette_theme: 'Report theme',
    Palette_traffic: 'Traffic light',
    Palette_cvd: 'Colour-blind safe',
    Colour_good: 'Good',
    Colour_warn: 'Warning',
    Colour_bad: 'Problem',
    Colour_info: 'Other',
    Colour_off: 'No work',

    // Format pane: Names
    Card_Labels: 'Names',
    Label_good: 'Name for good',
    Label_warn: 'Name for warning',
    Label_bad: 'Name for problem',
    Label_info: 'Name for other',
    Label_off: 'Name for no work',

    // Levels
    Level_good: 'Good',
    Level_warn: 'Warning',
    Level_bad: 'Problem',
    Level_info: 'Other',
    Level_off: 'No work',
    Level_none: 'No data',
    Level_pending: 'Today, no data yet',
    Level_future: 'Not yet',

    // Counter
    Counter_since_one: 'day since last {0}',
    Counter_since: 'days since last {0}',
    Counter_without_one: 'day without {0}',
    Counter_without: 'days without {0}',

    // Titles and tooltips
    Title_allGroups: '{0} · all groups',
    Blank: '(Blank)',
    Tip_status: 'Status',
    Tip_value: 'Value',
    Tip_target: 'Target',
    Tip_records: 'Records',
    More: '+{0} more',
    Aria_visual: 'Status by day',
    Aria_today: 'today',

    // Getting started
    Hint_title: 'Safety Cross & SQDC',
    Hint_lead: 'One box per day of the month, coloured by status.',
    Hint_step1: 'Add a Date.',
    Hint_step2: 'Add a Status (text) or a Value (number).',
    Hint_step3: 'Choose the shape under Format, Layout.',
    Hint_free: 'The safety cross is free. Letters, all months and side-by-side groups need the SQDC Pro licence.',

    // Notices
    Note_needDate: 'Add a Date field.',
    Note_needStatus: 'Add a Status or a Value field to colour the days.',
    Note_hierarchy: 'Date is a date hierarchy. Open the Date field menu and choose the date itself.',
    Note_dateType: 'The Date field has no dates. Use a Date or Date/time column.',
    Note_empty: 'No rows for this selection. Tip: take Date from a calendar table and turn on "Show items with no data", so quiet months still draw.',
    Note_skipped: '{0} rows without a valid date were left out.',
    Note_hidden: '{0} more shapes are not shown. Filter the report or show fewer months.',
    Note_truncated: 'Only the first 30,000 rows were read. Filter the report for a complete picture.',

    // Format pane descriptions
    Shape_Desc: 'Letters need the SQDC Pro licence. "Letter from group name" picks S, Q, D, C, P, M, I or E from the first letter of each group.',
    Months_Desc: 'Latest month shows the current month when the data has it, otherwise the most recent one.',
    GroupOrder_Desc: 'Group names in the order you want them, separated by commas. Other groups follow.',
    EmptyDays_Desc: 'Automatic: with a Status column, past days without a record count as good. With measures they stay blank.',
    RestDays_Desc: 'Rest days without a record are shown as no work.',
    Words_Desc: 'Your words win over the built-in words. Separate them with commas.',
    Target_Desc: 'Used when the Target field is empty.',
    Band_Desc: 'How far past the target still counts as a warning. 0 means no warning level.',
    Marks_Desc: 'Small marks on warning and problem days, so status does not depend on colour alone.',
    Error_draw: 'The visual could not be drawn.',

    // Licence
    Lic_blocked: 'This report uses SQDC Pro features (letters, all months or side-by-side groups), which need a licence. The free safety cross for the latest month is shown instead.',
    Lic_unavailable: 'Pro layout is off: the licence could not be checked. Sign in to Power BI, then reopen the report.',
    Lic_unsupported: 'Pro layout is off: licences are not supported in this environment.',
    Lic_unconfigured: 'Pro layout is off: licensing is not set up in this build.',
} as const;

export type StringKey = keyof typeof EN;

export const NL: Record<StringKey, string> = {
    Role_Date: 'Datum',
    Role_Date_Desc: 'Eén datum per dag of per gebeurtenis. Gebruik de datum zelf, niet de datumhiërarchie.',
    Role_Status: 'Status',
    Role_Status_Desc: 'Tekst zoals Ongeval, Bijna-ongeval of Veilig. De ergste status van een dag bepaalt de kleur.',
    Role_Value: 'Waarde',
    Role_Value_Desc: 'Een getal dat met het doel wordt vergeleken, zoals incidenten per dag of leverbetrouwbaarheid.',
    Role_Target: 'Doel',
    Role_Target_Desc: 'Optioneel doel voor Waarde. Zonder dit veld geldt het doel uit het deelvenster Opmaak.',
    Role_Group: 'Groep',
    Role_Group_Desc: 'Locatie, team of KPI. Eén vorm per groep (SQDC Pro).',
    Role_Tooltips: 'Knopinfo',
    Role_Tooltips_Desc: 'Extra waarden voor in de knopinfo.',

    Card_Layout: 'Indeling',
    Shape: 'Vorm',
    Shape_cross: 'Veiligheidskruis',
    Shape_auto: 'Letter uit groepsnaam (Pro)',
    Shape_S: 'S – Veiligheid (Pro)',
    Shape_Q: 'Q – Kwaliteit (Pro)',
    Shape_D: 'D – Levering (Pro)',
    Shape_C: 'C – Kosten (Pro)',
    Shape_P: 'P – Mensen (Pro)',
    Shape_M: 'M – Moraal (Pro)',
    Shape_I: 'I – Voorraad (Pro)',
    Shape_E: 'E – Milieu (Pro)',
    Months: 'Maanden',
    Months_latest: 'Laatste maand',
    Months_all: 'Alle maanden in de gegevens (Pro)',
    PerRow: 'Vormen per rij (0 = automatisch)',
    GroupOrder: 'Volgorde van groepen',
    GroupOrder_Hint: 'Veiligheid, Kwaliteit, Levering, Kosten',
    ShowTitle: 'Titels',
    ShowSummary: 'Aantallen onder elke vorm',
    ShowCounter: 'Teller dagen sinds',
    Legend: 'Legenda',
    Legend_bottom: 'Onder',
    Legend_top: 'Boven',
    Legend_off: 'Verborgen',
    TextSize: 'Tekstgrootte',

    Card_Days: 'Dagen',
    ShowNumbers: 'Dagnummers',
    ShowMarks: 'Statustekens',
    EmptyDays: 'Dagen zonder gegevens',
    Empty_auto: 'Automatisch',
    Empty_good: 'Als goed tonen',
    Empty_blank: 'Leeg laten',
    RestDays: 'Rustdagen',
    Rest_none: 'Geen',
    Rest_satsun: 'Zaterdag en zondag',
    Rest_sun: 'Zondag',
    Rest_frisat: 'Vrijdag en zaterdag',
    Rest_fri: 'Vrijdag',

    Card_Rules: 'Statusregels',
    BadWords: 'Woorden die een probleem betekenen',
    WarnWords: 'Woorden die een waarschuwing betekenen',
    GoodWords: 'Woorden die goed betekenen',
    OffWords: 'Woorden die geen werk betekenen',
    Words_Hint: 'Scheid woorden met komma\'s',
    Goal: 'Een waarde is goed als die',
    Goal_low: 'Op of onder het doel ligt',
    Goal_high: 'Op of boven het doel ligt',
    Target: 'Doel (zonder veld Doel)',
    Band: 'Waarschuwingsmarge',

    Card_Colours: 'Kleuren',
    Palette: 'Palet',
    Palette_theme: 'Rapportthema',
    Palette_traffic: 'Verkeerslicht',
    Palette_cvd: 'Geschikt voor kleurenblinden',
    Colour_good: 'Goed',
    Colour_warn: 'Waarschuwing',
    Colour_bad: 'Probleem',
    Colour_info: 'Overig',
    Colour_off: 'Geen werk',

    Card_Labels: 'Namen',
    Label_good: 'Naam voor goed',
    Label_warn: 'Naam voor waarschuwing',
    Label_bad: 'Naam voor probleem',
    Label_info: 'Naam voor overig',
    Label_off: 'Naam voor geen werk',

    Level_good: 'Goed',
    Level_warn: 'Waarschuwing',
    Level_bad: 'Probleem',
    Level_info: 'Overig',
    Level_off: 'Geen werk',
    Level_none: 'Geen gegevens',
    Level_pending: 'Vandaag, nog geen gegevens',
    Level_future: 'Nog niet',

    Counter_since_one: 'dag sinds laatste {0}',
    Counter_since: 'dagen sinds laatste {0}',
    Counter_without_one: 'dag zonder {0}',
    Counter_without: 'dagen zonder {0}',

    Title_allGroups: '{0} · alle groepen',
    Blank: '(Leeg)',
    Tip_status: 'Status',
    Tip_value: 'Waarde',
    Tip_target: 'Doel',
    Tip_records: 'Records',
    More: '+{0} meer',
    Aria_visual: 'Status per dag',
    Aria_today: 'vandaag',

    Hint_title: 'Safety Cross & SQDC',
    Hint_lead: 'Eén vakje per dag van de maand, gekleurd op status.',
    Hint_step1: 'Voeg een Datum toe.',
    Hint_step2: 'Voeg een Status (tekst) of een Waarde (getal) toe.',
    Hint_step3: 'Kies de vorm onder Opmaak, Indeling.',
    Hint_free: 'Het veiligheidskruis is gratis. Letters, alle maanden en groepen naast elkaar vragen de licentie SQDC Pro.',

    Note_needDate: 'Voeg een veld Datum toe.',
    Note_needStatus: 'Voeg een veld Status of Waarde toe om de dagen te kleuren.',
    Note_hierarchy: 'Datum is een datumhiërarchie. Open het menu van het veld Datum en kies de datum zelf.',
    Note_dateType: 'Het veld Datum bevat geen datums. Gebruik een kolom van het type Datum of Datum/tijd.',
    Note_empty: 'Geen rijen voor deze selectie. Tip: neem Datum uit een kalendertabel en zet "Items zonder gegevens weergeven" aan, zodat rustige maanden toch getekend worden.',
    Note_skipped: '{0} rijen zonder geldige datum zijn weggelaten.',
    Note_hidden: '{0} vormen worden niet getoond. Filter het rapport of toon minder maanden.',
    Note_truncated: 'Alleen de eerste 30.000 rijen zijn gelezen. Filter het rapport voor een volledig beeld.',

    Shape_Desc: 'Letters vragen de licentie SQDC Pro. "Letter uit groepsnaam" kiest S, Q, D, C, P, M, I of E uit de eerste letter van elke groep.',
    Months_Desc: 'Laatste maand toont de huidige maand als die in de gegevens zit, anders de meest recente.',
    GroupOrder_Desc: 'Groepsnamen in de gewenste volgorde, gescheiden door komma\'s. Andere groepen volgen daarna.',
    EmptyDays_Desc: 'Automatisch: met een kolom Status tellen voorbije dagen zonder record als goed. Met metingen blijven ze leeg.',
    RestDays_Desc: 'Rustdagen zonder record worden als geen werk getoond.',
    Words_Desc: 'Uw woorden gaan voor op de ingebouwde woorden. Scheid ze met komma\'s.',
    Target_Desc: 'Wordt gebruikt als het veld Doel leeg is.',
    Band_Desc: 'Hoe ver voorbij het doel nog als waarschuwing telt. 0 betekent geen waarschuwingsniveau.',
    Marks_Desc: 'Kleine tekens op waarschuwings- en probleemdagen, zodat status niet alleen van kleur afhangt.',
    Error_draw: 'De visual kon niet worden getekend.',

    Lic_blocked: 'Dit rapport gebruikt functies van SQDC Pro (letters, alle maanden of groepen naast elkaar), waarvoor een licentie nodig is. Het gratis veiligheidskruis van de laatste maand wordt getoond.',
    Lic_unavailable: 'Pro-indeling is uit: de licentie kon niet worden gecontroleerd. Meld u aan bij Power BI en open het rapport opnieuw.',
    Lic_unsupported: 'Pro-indeling is uit: licenties worden in deze omgeving niet ondersteund.',
    Lic_unconfigured: 'Pro-indeling is uit: licenties zijn in deze build niet ingesteld.',
};

export type Translate = (key: StringKey, ...values: (string | number)[]) => string;

export function tableFor(locale: string | null | undefined): Record<StringKey, string> {
    return typeof locale === 'string' && /^nl(\b|[-_])/i.test(locale) ? NL : EN;
}
/** "{0} rows" with values put in; a missing value leaves its placeholder. */
export function fill(text: string, values: readonly (string | number)[]): string {
    return values.length ? text.replace(/\{(\d+)\}/g, (whole, index) => (Number(index) < values.length ? String(values[Number(index)]) : whole)) : text;
}
/** lookup: Power BI's localization manager (stringResources). The built-in
 * tables answer when the host has no text for a key, and for every Dutch
 * locale (the host only knows nl-NL). */
export function translator(locale: string | null | undefined, lookup?: (key: string) => string | null | undefined): Translate {
    const table = tableFor(locale);
    return (key, ...values) => {
        let text: string | null | undefined;
        if (lookup && table === EN) { try { text = lookup(key); } catch { text = undefined; } }
        if (typeof text !== 'string' || !text || text === key) text = table[key] ?? EN[key] ?? key;
        return fill(text, values);
    };
}
