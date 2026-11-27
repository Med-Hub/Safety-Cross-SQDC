# Test checklist for Power BI Desktop and the Power BI service

The automated tests run the packaged visual in a simulated host. They cannot show how the real Power BI behaves, so these checks are done by hand, by the publisher, before publishing. Tick each one and note the Power BI Desktop version and the date.

Use the sample report from `sample/README.md`.

## In Power BI Desktop (no licence needed)

- [ ] The visual imports from the file and its icon appears in the Visualizations pane.
- [ ] An empty visual shows the getting-started page.
- [ ] Page 1 matches the expected results in `sample/README.md` (red 12; amber 3, 9, 18, 26; blue 24; counter 18).
- [ ] Hovering a day shows the Power BI tooltip with date, status and cost.
- [ ] Clicking day 12 filters the table; clicking it again clears the filter. Ctrl+click selects two days.
- [ ] Choosing a site in the slicer changes the cross.
- [ ] Right-click on a day opens the Power BI menu; right-click on empty space too.
- [ ] Dragging Incidents[Date] as a **Date Hierarchy** still draws the cross (or shows the instruction to choose the date itself). Note which.
- [ ] Format pane: all five cards appear (Layout, Days, Status rules, Colours, Names) and each setting changes the visual. "Reset to default" works.
- [ ] With Format > Colours > Palette set to *Report theme*, changing the report theme (View > Themes) changes the colours.
- [ ] Keyboard: Ctrl+F6 to the canvas, Tab to the visual, Enter to go inside, arrow keys move between days, Enter selects, Esc leaves.
- [ ] Windows high-contrast mode: boxes, numbers and marks are visible.
- [ ] File > Export > Export to PDF shows the visual as on screen.
- [ ] Pages 2 to 4 show the free cross, with either Power BI's licence notice or the note that the licence could not be checked (there is no licence yet). Page 5 shows a cross instead of the letter D. Note which message you see.
- [ ] Resizing the visual very small and very large keeps it tidy.

## In the Power BI service, after the offer is published privately

With the licensed test user:

- [ ] Pages 2 to 5 show the letters, the year view, the sites and the letter D, and match `sample/README.md`.
- [ ] No licence notice appears.
- [ ] A bookmark that includes a selected day restores the selection.
- [ ] Export to PDF and to PowerPoint shows the Pro layouts.

With a user without the licence (for example your own account):

- [ ] Pages 2 to 4 show the free cross for November 2026 with Power BI's "License required by visual publisher" notice and the Upgrade option.
- [ ] Page 1 works exactly as for the licensed user.

Record the result here before submitting:

| Check | Power BI version | Date | Result |
| --- | --- | --- | --- |
| Desktop | | | |
| Service, licensed user | | | |
| Service, unlicensed user | | | |
