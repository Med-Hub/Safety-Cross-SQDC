# Sample report: how to build it

Microsoft asks for a sample `.pbix` with every submission. A `.pbix` can only be made in Power BI Desktop, so this folder holds everything to put in it. All data is made up (three invented sites, twelve months, 1 December 2025 to 30 November 2026).

Time needed: about 20 minutes.

## 1. Load the data

In Power BI Desktop, for each of the three files `Incidents.pq`, `SQDC.pq` and `Daily.pq`:

1. Home > Get data > Blank query.
2. Advanced Editor: replace everything with the content of the file, then Done.
3. Rename the query to **Incidents**, **SQDC** or **Daily**.

Then Close & Apply. The data is now stored inside the report, so it opens offline.

(The same data is in the `Sample_*.csv` files if you prefer Get data > Text/CSV.)

## 2. Add two measures

Select the Daily table, then Modeling > New measure, twice:

```
OTD = AVERAGE ( Daily[On-time delivery] )
OTD target = AVERAGE ( Daily[Target] )
```

Format both as Percentage with 1 decimal.

## 3. Import the visual

Visualizations pane > ... > Import a visual from a file > `SafetyCross_SQDC_1.0.2.pbiviz`.

## 4. Build the pages

Give each visual a Power BI title as shown. For the Date field always choose the date itself: open the field's menu in the Visualizations pane and tick **Date** instead of **Date Hierarchy**.

**Page 1: Safety cross (free)**

- Safety Cross & SQDC, title "Safety, all sites": Date = Incidents[Date], Status = Incidents[Incident type], Tooltips = Incidents[Cost (k)] (Sum).
- A slicer on Incidents[Site].
- A table with Incidents[Date], Site, Incident type, Cost (k).

**Page 2: SQDC board (Pro)**

- Safety Cross & SQDC, title "SQDC": Date = SQDC[Date], Group = SQDC[KPI], Status = SQDC[Status].
- Format > Layout > Shape = *Letter from group name*. Format > Days > Rest days = *Saturday and Sunday*.

**Page 3: Year view (Pro)**

- Safety Cross & SQDC, title "Safety, twelve months": Date = Incidents[Date], Status = Incidents[Incident type].
- Format > Layout > Months = *All months in the data*.

**Page 4: Sites (Pro)**

- Safety Cross & SQDC, title "Safety by site": Date = Incidents[Date], Group = Incidents[Site], Status = Incidents[Incident type].

**Page 5: Delivery against target**

- Safety Cross & SQDC, title "On-time delivery": Date = Daily[Date], Value = [OTD], Target = [OTD target].
- Format > Status rules > A value is good when it is = *At or above the target*; Warning margin = 0.02.
- Format > Days > Rest days = *Sunday*. Format > Layout > Shape = *D* (Pro). Format > Colours > Palette = *Colour-blind safe*.

**Page 6: Hints**

A text box with:

> Safety Cross & SQDC shows one box per day of the month, coloured by status.
> Fields: Date (the date itself, not the hierarchy), then Status (text) or Value (number). Group gives one shape per site, team or KPI.
> Free: the safety cross for the latest month. SQDC Pro (per-user licence): letters, all months, groups.
> Hover a day for details. Click a day to filter the page; click it again to clear. Right-click for the Power BI menu.
> All data in this report is made up.
> Support: mmohsine@veiligstarten.nl

## 5. What you should see

These come from `Expected_Results.json`, and the automated browser tests check the same numbers with the same data. Open the report on or after 1 December 2026 so that November is complete.

Without a licence, pages 2, 3 and 4 show the free safety cross and Power BI's licence notice, and page 5 shows a cross instead of the letter D. The colours and numbers below still apply to page 1 and page 5.

| Page | Expected |
| --- | --- |
| 1 Safety cross | November 2026. Red: 12. Amber: 3, 9, 18, 26. Blue (Other, "Property damage"): 24. All other days green. Counter: 18 days since last Lost time injury. |
| 1, slicer on Plant South | Red: 12. Amber: 18. Clicking day 12 in the cross filters the table to the one Lost time injury row of 12 November. |
| 2 SQDC board | Four letters S, Q, D, C. Safety: red 12, amber 3 and 18. Quality: red 5, amber 19. Delivery: red 10, amber 11 and 25. Cost: amber 17. Weekends grey. |
| 3 Year view | Twelve crosses, December 2025 to November 2026. |
| 4 Sites | Three crosses for November 2026: Plant North, Plant South, Warehouse. Plant South has red on 12. |
| 5 Delivery | November 2026. Problem: 10 (91.8%). Warning: 11 (94.1%) and 25 (93.6%). Sundays grey. Tooltip on 10 November shows 91.8% and target 95.0%. |

Save as `Safety Cross SQDC sample.pbix`.
