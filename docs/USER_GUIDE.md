# Safety Cross & SQDC: user guide

One box per day of the month. Each box takes the colour of that day's status. Box 1 is the 1st, box 31 is the 31st; months with fewer days leave the last boxes empty.

## 1. Add the fields

**Date** is required. Then add **Status** or **Value**.

### A. From an incident log (text status)

A table with one row per event, for example `Incidents[Date]`, `Incidents[Incident type]`.

- Date: `Incidents[Date]` (choose the date itself; see "Date hierarchy" below)
- Status: `Incidents[Incident type]`

Days with an event take its colour. Days without an event are shown as good, because for a log "no record" means "nothing happened". If that is not true for your data, set **Format > Days > Days without data** to *Leave blank*.

When a day has several events, the worst one decides: problem beats warning, warning beats other, other beats good.

### B. From a status measure

Write a measure that returns the status text, and take Date from your calendar table:

```
Safety status =
SWITCH ( TRUE (),
    [Lost time injuries] > 0, "Red",
    [Near misses] + [First aid cases] > 0, "Amber",
    "Green" )
```

- Date: `Calendar[Date]`
- Status: `[Safety status]`

### C. From a number and a target

- Date: `Calendar[Date]`
- Value: `[On-time delivery]`
- Target: `[OTD target]` (optional; otherwise use Format > Status rules > Target)

Under **Format > Status rules** choose whether a value is good *at or below* the target (incident counts, defects, cost) or *at or above* it (delivery, yield). **Warning margin** is how far past the target still counts as a warning: with target 95% and margin 2%, 93% to 95% is a warning and below 93% is a problem. Enter percentages as fractions (0.95, 0.02) when the measure is a fraction.

With the default settings (good at or below the target, target 0) a count of incidents works at once: 0 is good, 1 or more is a problem.

## 2. Which words mean what

Status text is matched against built-in English and Dutch words. Some of them:

| Level | Examples |
| --- | --- |
| Problem | injury, accident, lost time, LTI, recordable, medical treatment, red, failed, late, ongeval |
| Warning | near miss, first aid, incident, hazard, unsafe, amber, yellow, bijna-ongeval, EHBO |
| Good | safe, no incident, no injury, OK, green, on target, on time, veilig |
| No work | holiday, closed, weekend, shutdown, no work, feestdag |

The longest matching phrase wins, so "No injury" is good and "Lost time incident" is a problem. Text that matches nothing is shown as **Other** in its own colour, so an unknown status is never silently counted as good.

Add your own words under **Format > Status rules**, separated by commas. Your words always win over the built-in ones. Example: put `minor injury` under *Words that mean a warning*.

## 3. Format pane

| Card | Setting | Notes |
| --- | --- | --- |
| Layout | Shape | Safety cross (free), a letter, or *Letter from group name* (Pro) |
| Layout | Months | Latest month (free) or all months in the data (Pro) |
| Layout | Shapes per row | 0 lets the visual decide |
| Layout | Group order | For example `Safety, Quality, Delivery, Cost` |
| Layout | Titles, counts, counter, legend, text size | Show or hide the parts around the shapes |
| Days | Day numbers, status marks | Marks keep status readable without colour |
| Days | Days without data | Automatic, show as good, or leave blank |
| Days | Rest days | Weekdays without work are grey unless something was recorded |
| Status rules | Words, good when, target, warning margin | See sections 1 and 2 |
| Colours | Palette | Traffic light (the default), report theme, or colour-blind safe |
| Colours | Good, Warning, Problem, Other, No work | Your own colours; reset returns to the palette |
| Names | Name for each level | Shown in the legend, tooltips and the counter |

**Latest month** shows the current month when your data has it, otherwise the most recent month. Use a month slicer to look at another month.

Small visuals drop the legend, counts, header and titles in that order, so the boxes stay readable.

## 4. SQDC Pro

Three things need the SQDC Pro licence: letter shapes, all months, and the Group field.

- **Letters:** pick S, Q, D, C, P, M, I or E as the shape.
- **A whole board in one visual:** put the KPI name in **Group** (Safety, Quality, Delivery, Cost) and choose *Letter from group name*. Each group gets the letter of its first letter; other names get the cross. Use a Status column or measure that says Green, Amber or Red for each KPI.
- **Sites or teams side by side:** put the site in **Group**.
- **Year view:** set Months to *All months in the data*.

Licences are per user and are bought and assigned through Microsoft. Without a licence the visual shows the free safety cross for the latest month and Power BI shows its "licence required" notice; nothing else changes. After a licence is assigned, reopen the report.

Pro features are not available where Microsoft does not support visual licences: Publish to web, reports embedded for your customers, Power BI Report Server, some national clouds, and exports made through the REST API. The free safety cross works everywhere.

## 5. Interaction

- Hover or focus a day for the tooltip: date, status, value and target, and your Tooltips fields.
- Click a day to filter the other visuals to that day's records. Ctrl+click adds days. Click the day again, or empty space, to clear.
- Right-click for Power BI's own menu.
- Keyboard: Tab into the visual, arrow keys move between days, Home and End go to the first and last day, Page Up and Page Down change month or group, Enter or Space selects, Shift+F10 opens the menu.

## 6. Good to know

**Date hierarchy.** When you drag a date column, Power BI may add Year, Quarter, Month and Day. The visual rebuilds the dates from them when the Day level is there, but the plain date is better: in the Date field's menu choose the date itself instead of *Date Hierarchy*.

**Quiet months.** An incident table has no rows for a month without incidents, so Power BI sends the visual nothing to draw for it. To always show the month, take Date from a calendar table and turn on **Show items with no data** in the Date field's menu, or use a measure that returns 0 or a status for every day.

**Today.** Today's box has a ring. Until it has a record it stays uncoloured, and later days are dashed.

**The counter.** "Days since last ..." counts from the last problem day in the data to today, or to the end of the last month in the data when that is in the past. It looks at all the data the visual receives, across groups.

**Limits.** Up to 30,000 rows, 72 shapes, and 24 shapes per row. The visual tells you when rows or shapes are left out.

**Languages.** English and Dutch. Month and weekday names follow the report language.
