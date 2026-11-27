# Safety Cross & SQDC 1.0.2

27 November 2026. Built for Veilig Starten. Version 1.0.0 was the first build; 1.0.1 and 1.0.2 follow the publisher's first test in Power BI Desktop and the start of the Partner Center offer.

## Changed in 1.0.2

- **The licence check no longer depends on the exact Service ID text.** Partner Center does not show a plan's Service ID while the offer is a draft, so it could not be compared before the first, public, publication. Power BI reports only the plans a user holds for this visual, and the offer has one paid plan, so any active (or grace-period) plan now unlocks SQDC Pro. Adding a second paid plan later needs a visual update first.

## Changed in 1.0.1

- **Default colours are now the classic traffic-light colours** (green, amber, red). In Power BI Desktop the *Report theme* palette turned out pale, with warning and problem days hard to tell apart, because Power BI's theme colours for good, neutral and bad are light tints (#9FD89F, #FDCFB4, #EEACB2 with the default theme). *Report theme* is still a choice under Format > Colours > Palette. A report that never chose a palette changes to the traffic-light colours when the visual is updated.
- The simulated host used by the browser tests now uses those measured theme colours.

## Confirmed by the publisher in Power BI Desktop (27 November 2026, version 1.0.0)

- The visual imports and draws November 2026 from the sample incident data as expected: red on 12, amber on 3, 9, 18 and 26, blue on 24, today ringed, later days dashed, counter 15.
- Power BI's tooltip shows the date and the status.
- Clicking a day filters a table on the page, with Date as a plain date and with Date left as a date hierarchy.
- A date hierarchy (Year, Quarter, Month, Day) draws correctly.
- Choosing the letter S without a licence keeps the cross and shows Power BI's notice "License required by visual publisher" with Learn more and Upgrade.
- The Format pane shows the five cards.

## What it is

A Power BI custom visual: one box per day of the month, coloured by status.

- Free: the safety cross for the latest month, tooltips, click-to-filter, context menu, keyboard use, report-theme colours, traffic-light and colour-blind-safe palettes, status marks, rest days, your own status words and names, a days-since counter, English and Dutch.
- SQDC Pro (Microsoft-managed per-user licence): letter shapes S, Q, D, C, P, M, I, E; a letter per group taken from the group name; all months in the data side by side; one shape per group.

Visual ID (never changes): `safetyCrossSqdcC8527B4EA0D08623C50937964D4C36E5`. API 5.11.0. Service ID expected for the plan (informational since 1.0.2): `bb7a616c-775c-4bd6-9907-a16c1d9b5e8d.safety-cross-sqdc.sqdc-pro`.

## What was checked, and how

| Check | Result |
| --- | --- |
| Release checks (`scripts/check.mjs`): licensing config, metadata, GUID lock, icon, capabilities, texts, source scan | passed |
| ESLint with Microsoft's `eslint-plugin-powerbi-visuals` | 0 errors, 0 warnings |
| TypeScript, strict mode | passed |
| Unit tests of the core logic | 88 of 88 |
| `npm audit` (all dependencies) | 0 vulnerabilities |
| `pbiviz package --certification-audit` (SDK 7.2.1) | package created; "No external requests found in the visual" |
| Scan of the finished bundle for network calls, dynamic code, storage and raw HTML | none found |
| Browser tests of the packaged visual in a simulated Power BI host, in Europe/Amsterdam, America/New_York and Asia/Tokyo | 201 of 201 in each |
| Sample data against `sample/Expected_Results.json` | matches (part of the browser tests) |
| Rebuild from the source zip in an empty folder | same JavaScript and CSS as the delivered package |

The SDK's remaining recommendation is "Highlight data", which this visual does not use on purpose (see docs/PUBLISHING_STEPS.md).

## What was not checked

The automated tests use a simulated host; version 1.0.2 itself has not yet been opened in Power BI (the publisher re-imported 1.0.1 and confirmed the colours). Apart from the points the publisher confirmed above, these depend on the real Power BI and are still to be confirmed with `docs/HOST_TEST_CHECKLIST.md`:

- the Pro layouts with a real licence (first possible once the offer is live);
- the Power BI service (licensed and unlicensed user), bookmarks;
- Power BI's context menu, keyboard entry and high-contrast colours;
- export to PDF and PowerPoint.

The marketplace screenshots were drawn from the packaged visual with the sample data in the simulated host, not captured in Power BI.

## Known limits

- An incident table has no rows for a month without incidents, so that month is not drawn unless Date comes from a calendar table with "Show items with no data", or a measure returns a value for every day.
- One status rule set per visual. A one-visual SQDC board therefore works best with a Green/Amber/Red status per KPI; number-against-target KPIs with different directions need one visual each.
- The counter looks across all groups.
- Up to 30,000 rows and 72 shapes.
- Pro features do not work where Microsoft does not support visual licences (Publish to web, embedded for your customers, Report Server, some national clouds, REST API export).
- Languages: English and Dutch.

## Files

- `SafetyCross_SQDC_1.0.2.pbiviz`: the visual, to import into Power BI or upload to Partner Center.
- `SafetyCross_SQDC_Preview_1.0.2.html`: browser preview with simulated Power BI, including the Pro layouts.
- `SafetyCross_SQDC_1.0.2_Source.zip`: the source for the GitHub repository.
- `SafetyCross_SQDC_1.0.2_Marketplace_Pack.zip`: logo, screenshots, listing texts, sample data and sample-report guide, publishing steps, certification note, test checklist.
