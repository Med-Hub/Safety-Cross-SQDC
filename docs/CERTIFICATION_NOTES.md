# Notes for Microsoft's reviewers (template)

Paste this into "Notes for certification" in Partner Center. Replace the three items in square brackets. Keep the password out of GitHub: type it only in Partner Center.

---

Safety Cross & SQDC, version 1.0.2.0, API 5.11.0.

Purpose: draws one box per day of the month, coloured by status (a safety cross, or the letters of an SQDC board).

Source code for certification:
https://github.com/Med-Hub/Safety-Cross-SQDC/tree/certification

Build: `npm install`, then `npm run package` (runs ESLint with eslint-plugin-powerbi-visuals, the TypeScript check, unit tests, npm audit and `pbiviz package --certification-audit`).

The visual makes no network requests, uses no external resources and no browser storage, requests no privileges, and builds its DOM with createElement and textContent only (no innerHTML).

Free features: the safety cross for the latest month, tooltips, selection, colours, rules.
Paid features (plan "SQDC Pro", Microsoft-managed licences): letter shapes, all months side by side, one shape per group. The visual shows no purchase UI of its own; it uses the licensing API (notifyLicenseRequired and notifyFeatureBlocked).

Test account with the SQDC Pro licence assigned:
User: [TEST USER, for example visualtest@veiligstarten.onmicrosoft.com]
Password: [PASSWORD]
The account signs in without multi-factor prompts and without a forced password change.

Sample report: [NAME OF THE SAMPLE .pbix], all data is synthetic.

Test steps:
1. Page "Safety cross" (free, no licence needed): the cross shows November 2026. Day 12 is red; days 3, 9, 18 and 26 are amber; day 24 is blue ("Property damage"); the counter shows 18 days since last Lost time injury. Hover day 12 for the tooltip. Click day 12: the table on the page is filtered to that day; click again to clear.
2. Page "SQDC board", signed in as the test user: four letters S, Q, D, C. Safety has red on 12 and amber on 3 and 18; Delivery has red on 10 and amber on 11 and 25.
3. Page "Year view", signed in as the test user: twelve crosses, December 2025 to November 2026.
4. The same pages with a user without the licence: the free safety cross for November 2026 is shown with the notice "License required by visual publisher".

Notes:
- supportsHighlight is false on purpose: the visual is cross-filtered by other visuals, because a partly highlighted day status has no meaning.
- Report data never leaves Power BI; privacy notice: https://github.com/Med-Hub/Safety-Cross-SQDC/blob/main/docs/product/PRIVACY.md

Contact: mmohsine@veiligstarten.nl
