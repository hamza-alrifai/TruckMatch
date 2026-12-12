# TruckMatch

TruckMatch compares a truck register or a master delivery list with one or more customer sheets. It works offline in English. It needs no Excel installation, subscription or login. Spreadsheet data stays on the computer.

## Download TruckMatch

Sign in to GitHub and open the [latest release](https://github.com/hamza-alrifai/TruckMatch/releases/latest). Under **Assets**, choose the file for your computer.

| Computer | Installer |
| --- | --- |
| Windows, 64-bit | [Download for Windows](https://github.com/hamza-alrifai/TruckMatch/releases/latest/download/TruckMatch-win-x64.exe) |
| Mac, Apple silicon or Intel | [Download for Mac](https://github.com/hamza-alrifai/TruckMatch/releases/latest/download/TruckMatch-mac-universal.dmg) |
| Linux, x86-64 | [Download for Linux](https://github.com/hamza-alrifai/TruckMatch/releases/latest/download/TruckMatch-linux-x86_64.AppImage) |

The installer contains the app. Reports and preferences stay on each computer. Installing on another computer starts with an empty dashboard.

## Opening the app

- On a Mac, open **TruckMatch-mac-universal.dmg** and drag TruckMatch to Applications. Then double-click **TruckMatch.app**.
- For a 64-bit Windows PC, open **TruckMatch-win-x64.exe** to install the app for the current user.
- For a compatible x86-64 Linux desktop, make **TruckMatch-linux-x86_64.AppImage** executable and open it. Some distributions need AppImage support.

The Windows installer is unsigned. The Mac application has a local ad hoc signature and has not been notarized. The operating system may warn about an unverified publisher.

## First match

1. **Try a sample** on the dashboard to practice. Sample data never enters the saved totals.
2. Choose **New match**. Add the master file and one or more customer files. Excel workbooks and CSV are supported.
3. Check the **Master file type**. Choose **Truck register** when the master identifies trucks and their transporters. Choose **Delivery list** when each row is a trip. The app suggests a type based on the column headings.
4. Check the selected sheet and example truck numbers. **Check columns** lets you select the header row and map columns. A single sheet can have many customers. Select the customer column or enter a name for the whole sheet. If an All sheet includes the invoice rows, use it once. To add a different customer sheet, choose the workbook again.
5. Choose **Match deliveries**. For a truck register, use the buttons above the totals to group by customer, transporter, material or truck. Select a group to see the tickets behind its total. Use **Review** to inspect unmatched rows, then open a row to see the original details. Only confirm a pair when the source records support it.
6. Choose **Save Excel report** and give the export a new name. The app saves the current report locally as well. Use **Saved reports** to rename, reopen or delete reports.

## Reading the figures

- In truck register mode, one plate can serve many delivery tickets. Quantities come from the delivery sheet. Gross weight limits and registration expiry dates are not trip quantities or delivery dates. Registered trucks without trips are listed with zero matches in the exported truck register.
- If a plate appears under several transporters, the app looks for one matching transporter name or one matching suffix code after a separator. The report links to these assignments. Check them before relying on transporter totals. A repeated truck and ticket combination goes to review after the first entry. Missing customer names and unresolved registrations are left for review.
- In delivery list mode, each master row is paired at most once. Repeated plates need unique ticket, date or quantity evidence. Conflicting details and unresolved repeats go to review. Each unpaired row counts separately.
- Use one row per delivery. Check columns before relying on totals. Matching ignores spaces, hyphens, common plate labels and leading zeros. An identifier must contain a digit. For formula-based workbooks, save a recalculated copy. Password-protected files need an unlocked copy.
- Customer labels are preserved without merging similar names. Known kilogram weights are converted to metric tonnes. For a plain Quantity or weight column on an aggregate delivery sheet with typical truck loads, TruckMatch suggests tonnes and displays “tonnes assumed”. Check **Weight unit** before matching. Select **As written** to leave the unit unknown. Commas formatted as in 31,250 indicate thousands. Ambiguous dates use day/month/year. Missing quantities do not contribute to sums.
- Only the selected sheets are used. Notes and adjustments on other sheets are not applied. Check exceptions in the original workbook separately.
- Each completed match saves its selected sheet values and manual choices on this computer. The dashboard combines all saved reports, including overlapping ones. Use **Edit files** to update a report. Changing files or columns resets manual decisions after confirmation.
- Keep backups of original files and exports. Deleting a saved report removes its local data from the app and leaves the source spreadsheets and exported workbooks alone.

## Material mix

On **Dashboard**, compare each customer’s 20 mm and 10 mm tonnage and percentages. **Edit target** changes the default 60% 20 mm and 40% 10 mm split for all customers on this computer. Change either number and the other updates automatically. Saving the target updates the comparison and future exports. Existing Excel files stay unchanged.

Select a single report to check one period, or view all saved reports together. The combined ratio uses the sum of the weights for each size. A report also has a **Material mix by customer** button and the Excel export includes a **Customer mix** worksheet.

Only matched deliveries with a known weight and a recognized 20 mm or 10 mm size count toward the split. In delivery-list mode the master weight takes priority when available. Other sizes, conflicting sizes and missing weights stay outside the calculation. A dash means there is no usable ratio. If a size was missed, use **Edit files** and **Check columns** to choose **Material or size**.

## Development

Use Node.js 24 with npm. Run `npm ci`, then `npm start`. The first installation needs internet access. Runtime files, fonts and spreadsheet processing are bundled with Electron.

- `npm test` runs the matching and Excel tests.
- `npm run test:ui` builds and runs the desktop workflow in an isolated temporary profile, including a restart and export.
- `npm run dist` creates a package for the current platform under `release/`.
- `npm run dist:all` on macOS creates the universal DMG, Windows x64 NSIS installer and Linux x86-64 AppImage.
- Set `TRUCKMATCH_BINARY` to the packaged executable to exercise that build with `node tests/browser.mjs`.

The Electron entry point is in `desktop/`. The app is written in React and TypeScript. Matching is in `src/data.ts`, spreadsheet I/O runs in `src/worker.ts` and `src/excel.ts`, and reports use IndexedDB in `src/storage.ts`. Third-party notices are bundled in the application.
