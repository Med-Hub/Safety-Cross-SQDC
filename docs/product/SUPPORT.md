# Safety Cross & SQDC support

Safety Cross & SQDC is a Power BI visual that draws one box per day of the month and colours it by status. The safety cross is free. Letter shapes, all months side by side, and one shape per group need an SQDC Pro licence assigned to the signed-in user.

## Set up the visual

1. Add the visual to your report.
2. Put a date in **Date**. Choose the date itself, not the date hierarchy.
3. Put a text status in **Status** (for example Injury, Near miss, Safe, or Green, Amber, Red), or put a number in **Value** and set the target under Format > Status rules.
4. Choose the shape under Format > Layout.

The full guide is in [USER_GUIDE.md](../USER_GUIDE.md).

## Common questions

**Why are all my days green?**
With a Status column, days without a record count as good. Check that the Status field holds the incident type, or set Format > Days > Days without data to *Leave blank*.

**Why is a status blue ("Other")?**
Its text matched none of the known words. Add the word under Format > Status rules. Your words win over the built-in ones.

**Why does a month without incidents disappear?**
Your table has no rows for it. Take Date from a calendar table and turn on *Show items with no data* for the Date field, or use a measure that returns a value for every day.

**The visual says Date is a date hierarchy.**
Open the Date field's menu in the Visualizations pane and choose the date itself instead of *Date Hierarchy*.

**I chose a letter but still see the cross.**
Letters, all months and the Group field need the SQDC Pro licence for the person viewing the report. Your administrator assigns it to your Microsoft account. Sign in to Power BI with that account and reopen the report. If the visual says the licence could not be checked, check your sign-in and connection.

**Where do Pro features not work?**
Where Microsoft does not support visual licences: Publish to web, reports embedded for your customers, Power BI Report Server, some national clouds, and exports made through the REST API. The free safety cross works everywhere.

**The colours look pale.**
That is the *Report theme* palette: Power BI's theme colours for good, neutral and bad are light tints. Choose *Traffic light* under Format > Colours > Palette, or set your own colours there.

**Does the visual send my data anywhere?**
No. It makes no network requests and stores nothing. See the [privacy notice](PRIVACY.md).

## Contact support

Email **mmohsine@veiligstarten.nl** with the subject **Safety Cross & SQDC support**. Please include the visual version, whether you use Power BI Desktop or the browser, what you expected and what happened, and the steps to reproduce it. For licence questions, say whether an SQDC Pro licence is assigned to your account.

Use a small made-up example when you share a report or screenshot. Remove personal, customer and employer information. Never send passwords, verification codes, access tokens or payment details.

## Contact and availability

Support is provided by Veilig Starten, Groenewoudseweg 173, 5621 BG Eindhoven, Netherlands, at **mmohsine@veiligstarten.nl**. Support covers installation, field setup, product faults and SQDC Pro licence troubleshooting. There is no guaranteed response or resolution time. Power BI outages, your report model and your organisation's permissions may need help from Microsoft or your administrator.

Subscription terms are described in [Licensing and terms](TERMS.md).
