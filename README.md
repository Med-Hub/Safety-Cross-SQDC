# Safety Cross & SQDC for Power BI

A Power BI custom visual that draws one box for every day of the month and colours it by status: a **safety cross**, or the letters of an **SQDC board** (S, Q, D, C, and also P, M, I, E).

- **Free:** the safety cross for the latest month, with tooltips, cross-filtering, traffic-light colours (or your report theme, or a colour-blind-safe palette) and a days-since counter.
- **SQDC Pro (per-user licence through Microsoft):** letter shapes, every month in the data side by side (year view), and one shape per group (sites, teams or KPIs).

Publisher: Veilig Starten. Visual version 1.0.2, Power BI visuals API 5.11.0.

## Fields

| Field | What to put there |
| --- | --- |
| Date | One date per day or per event. Use the date itself, not the date hierarchy. |
| Status | Text such as *Injury*, *Near miss*, *Safe*, or *Green / Amber / Red*. A column or a measure. |
| Value | A number compared with the target (incidents per day, on-time delivery, first-pass yield). |
| Target | Optional target measure for Value. |
| Group | Site, team or KPI. One shape per group (Pro). |
| Tooltips | Extra measures for the tooltip. |

Use Status **or** Value. When several rows fall on one day, the worst status sets the colour. More in [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## Build

Requires Node.js 22.16 or later.

```
npm install
npm run package
```

`npm run package` runs, in order: release checks (`scripts/check.mjs`), ESLint with Microsoft's `eslint-plugin-powerbi-visuals`, the TypeScript type check, the unit tests, `npm audit`, and then `pbiviz package --certification-audit`. The package is written to `dist/SafetyCross_SQDC_<version>.pbiviz` exactly as the SDK produced it, with `dist/BUILD_REPORT.json` next to it.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests of the core logic (`tests/`). |
| `npm run eslint` | Lint with the Power BI rules. |
| `npm run preview:build` | Writes `preview/SafetyCross_SQDC_Preview_<version>.html`: the packaged visual in a simulated Power BI host, for trying it in a browser. |
| `npm run test:browser` | Browser tests of the packaged visual in that simulated host (needs Python 3 with Playwright). |
| `npm run strings` | Regenerates `stringResources/` from `src/i18n/strings.ts`. |

The simulated host is not Power BI. Testing in Power BI Desktop and the Power BI service is a separate step: see [docs/HOST_TEST_CHECKLIST.md](docs/HOST_TEST_CHECKLIST.md).

## Source layout

```
src/visual.ts            Power BI glue: data view, Format pane, selection, tooltips, licence, rendering events
src/settings.ts          Format pane model
src/ui/renderer.ts       Drawing (DOM only, no HTML strings)
src/core/                Pure logic with unit tests: shapes, dates, status rules, model, layout, colours, licence
src/licensing/           Licence Service ID and the host adapter
src/i18n/strings.ts      All texts, English and Dutch
capabilities.json        Fields and Format pane properties
config/licensing.json    Offer and plan IDs behind the Service ID
```

## Privacy and security

The visual makes no network requests, stores nothing in the browser, and requests no privileges in `capabilities.json`. Report data stays inside Power BI. The only host service it asks about the user is Microsoft's licence manager ("does the signed-in user hold the SQDC Pro plan?"). See [docs/product/PRIVACY.md](docs/product/PRIVACY.md).

## Support

See [docs/product/SUPPORT.md](docs/product/SUPPORT.md) or email mmohsine@veiligstarten.nl.

## Licence

Copyright (c) 2026 Veilig Starten. All rights reserved. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
