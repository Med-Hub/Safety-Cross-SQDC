# From this package to Microsoft Marketplace

What is ready, and what only the publisher can do. Steps 1 to 7 are yours; nothing has been created or submitted on your behalf.

While Microsoft is still certifying **Filter & Search**, leave that offer, its `certification` branch and the Visual Tester account's password as they are. Creating this new offer does not touch them.

## 1. Try it

- Open `SafetyCross_SQDC_Preview_1.0.2.html` in a browser to try every option, including the Pro layouts, with made-up data. This is a simulation, not Power BI.
- Import `SafetyCross_SQDC_1.0.2.pbiviz` into Power BI Desktop and build the sample report (`sample/README.md`, about 20 minutes). The free cross works at once; the Pro layouts need the licence from step 5.
- Go through the Desktop part of `docs/HOST_TEST_CHECKLIST.md`.

## 2. Decide four things

| Decision | Prepared default |
| --- | --- |
| Name | Safety Cross & SQDC |
| Price of SQDC Pro, billing term, trial | yours to set in Partner Center |
| What is free and what is paid | Free: cross, latest month. Paid: letters, all months, groups |
| Source licence | All rights reserved, source published for review (file `LICENSE`) |

The name inside the package and the visual's ID are fixed once the visual is published. Changing the name or the free/paid split before publishing needs a new build; ask for it.

## 3. Create the GitHub repository

The package points to these addresses, so use exactly this name:

- Repository: `Med-Hub/Safety-Cross-SQDC`, public.
- Upload the content of `SafetyCross_SQDC_1.0.2_Source.zip` to the `main` branch.
- Check that these two pages open: `docs/product/SUPPORT.md` and `docs/product/PRIVACY.md`.

Microsoft's certification later needs a branch called `certification` with the same source (step 7).

## 4. Create the offer and the plan in Partner Center

Marketplace offers > New offer > Power BI visual.

1. **Offer ID:** `safety-cross-sqdc` (exactly; it cannot be changed). Alias: Safety Cross SQDC.
2. **Offer setup:** choose that the visual has paid features and that Microsoft manages the licences and the selling, the same choice as for Filter & Search.
3. **Plan overview > Create new plan:** Plan ID `sqdc-pro` (exactly), plan name SQDC Pro. Set the price, markets and trial. Start with the plan **private**, restricted to your test tenant, as you did for Date Filter Pro.
4. **Service ID.** Partner Center shows the plan's Service ID only after the offer is published, so it cannot be compared beforehand. From version 1.0.2 the visual does not depend on its exact text: Power BI only reports the plans a user holds for this visual, and any active plan unlocks SQDC Pro. If you ever add a second paid plan with different features, the visual needs an update first.
5. **Offer listing, properties, legal:** copy the texts from `docs/product/LISTING.md`. Upload `marketplace/logo-300.png` and the five screenshots.
6. **Technical configuration:** upload `SafetyCross_SQDC_1.0.2.pbiviz` and the sample `.pbix`.
7. **Notes for certification / review:** see `docs/CERTIFICATION_NOTES.md`.

## 5. Publish privately and test the licence

1. Review and publish with the private plan.
2. When it is live for your tenant, get the SQDC Pro licence for the test user (as you did for Date Filter Pro) and assign it in the Microsoft 365 admin center.
3. In the Power BI service, go through the service part of `docs/HOST_TEST_CHECKLIST.md` with the licensed test user and with an unlicensed user.

## 6. Go public

Make the plan public, publish again, and wait for Microsoft's review.

## 7. Certification (optional, afterwards)

1. Create the `certification` branch from the commit that matches the published package.
2. In Offer setup tick **Request Power BI certification**.
3. Paste the note from `docs/CERTIFICATION_NOTES.md`, with the test user's password filled in. Microsoft rejects a request for a licensed visual without working test credentials.

What Microsoft's reviewers run is what this repository already runs: `npm install`, `npm audit`, ESLint with `eslint-plugin-powerbi-visuals`, and `pbiviz package`.

Known point they may raise: the SDK lists "Highlight data" as a recommended feature that the visual does not use. It is a recommendation, not a requirement. The visual is cross-filtered by other visuals instead, which suits a status picture: a highlighted subset of a day's status has no meaning.
