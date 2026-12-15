# Guide update: invoices and Stats — 15 Dec 2026

The website guide now follows the iPhone app as it is today. Invoices are made from Bookings, checked on Review & Send, previewed, then sent by ShowBuz. Chairs no longer have a New invoices list. They get the email, and they export from Settings. Chairs also have a Stats page under Deps. Sick and holiday days off are in the guide.

Branch: `guide/invoicing-stats-update` in `showbuz-website-code`. Nothing was committed. The app repo was only updated with `git pull` and was not edited.

## What changed

### Invoices (`src/components/AppGuide.tsx`)

- Dep setup: was Settings → Invoice details, then one Save. Now Settings → Payment & Invoicing, switch “Create invoices for me”, Payment Details (saves when you leave), then Invoice details and Save.
- Making one: was Generate Invoice, then Send. Now Generate invoice, Review & Send, edit Note, add line, Preview before sending, then Send on the PDF. Email is “{Name} via ShowBuz”.
- Starting again: was Close then Discard. Now going back before send throws the unsent invoice away with no question. A red ✕ on one curtain asks “Are you sure?”.
- History: was a list at the bottom, Approve & send, and a ZIP plus a Xero spreadsheet. Now date, number, amount, eye, download, gold CN, and “Issue full credit note for” the total. The credit note uses Review & Send. Bulk files are Export Invoice Data (CSV, PDF, or Xero).
- Chair: was a New invoice alert, then Deps → New invoices, with New and Opened. Now the PDF arrives by email from “{name} via ShowBuz”. Fees are Settings → the show → Invoicing. Files are Settings → Payment & Invoicing → Data Type (Depped Dates, Dep Invoices, and My Invoices when they also cover).
- Fixer: Who is invoiced is unchanged. The guide now names Fixer and Fixer email, and says the dep still gets a copy from “{name} via ShowBuz”. The old “no in-app alert” line is gone, because chairs no longer have that list either.

### Stats (new section, after Invoices)

How to open Deps → Stats, the start-date question, Performances to date, the deputy-limit bar, the holiday year, and Agreement settings.

### Days off

Added Off sick (red case on today’s day page) and Holiday (plane on the Request off card, and a plane on the day).

### For deps

The Bookings line no longer says Current, History, or Bookings-Invoices. It now says Requests, Bookings to accept, Request history, then Bookings → Invoices.

### Your Deps list

Was To Do, Dep list, New invoices. Now To Do, Dep list, and Stats if you chair.

### Settings

No invoice or export wording was in this section, so it was left as it was. Payment & Invoicing is explained under Invoices.

### Homepage

- Deps card: was “check it and press Send”. Now check it, preview the PDF, then tap Send.
- Chairs: a short Stats card was added, with no picture and no price. The “free for deps” line was not put back. The chair pricing card was left as it was (it only shows when pricing is switched on).

## Labels checked

Each line is the words on the screen, then where they are in the app.

### Deps menu

- To Do, Dep list, Stats — `apps/ios-v3/DepBook/Views/DepCardsView.swift` (`DepsViewMode.label`). Stats is only added when the person can chair (`pickerModes(canChair:)`).
- Page title Stats — same file, `pageTitle`.
- The old New invoices choice is stored as `payments` and now opens Stats — same file, `fromStored`. `DepsPaymentsView.swift` still has New, Opened, and Download, but nothing in the app opens that screen.

### Bookings

- Tab Bookings — `DepBookApp.swift` and `AuthViewModel.swift`.
- Title Bookings — `DepRequestsView.swift`.
- Tabs Requests and Invoices — `RequestsTab.label` in `DepRequestsView.swift`.
- Bookings to accept — `DepRequestsView.swift`.
- Request history — `DepRequestsView.swift`.
- No open requests — `DepRequestsView.swift`.

### Payment & Invoicing

- Settings row Payment & Invoicing, subtitle “Bank details · invoice details” — `SettingsView.swift`.
- Payment Details — `PaymentDetailsEditor` in `SettingsView.swift`.
- VAT Registered, VAT no. — same card.
- Individual / Company — same card (accessibility “Individual or Company”).
- Company Name, Company reg., Address, and “Use your registered office address if it is different.” — same card.
- UTR — same card, individual only.
- Account name, Sort Code, Account No. — same card.
- This card has no Save button. It saves when you leave the page (`enqueueSaveIfNeeded`).
- Invoice details — `InvoiceDetailsCard` in `SettingsView.swift`.
- Create invoices for me — same card. Caption: “Starts from your next curtain. Curtains already finished are not included.”
- Prefix, Next number, Digits, Pay within, days, Next invoice number, Save — same card.
- Export Invoice Data — dep only, `ExportDataCopy.title` in `ShowDataExportService.swift`.
- Export Show Data — chair who does not also dep.
- Export Data — chair who also deps.
- Data Type — `ShowDataExportView.swift` (the pill says Data Type until a choice is made).
- Depped Dates, Dep Invoices, My Invoices — `ExportDataKind.label`.
- Format: CSV, PDF, Xero — `ShowDataExportFormat.label`. Depped Dates has no Xero (`formatChoices`).
- Destination: Local, Email — `ShowDataExportDestination.label`.
- Start, Finish — `ShowDataExportView.swift`.
- Save export, Email export — same file.
- Saved to Files. — same file, alert titled Export.
- Email sent to {address} — same file, and `PlayerAppEmailService.sentConfirmation`.
- Depped Dates caption: “Every curtain a dep covered for you from Start through Finish, with the dep's name and the invoice number.” — `ExportDataCopy.caption`.
- Dep Invoices caption: “Every dep invoice and credit note sent to you from Start through Finish, oldest first.” Xero: “Dep invoices sent to you from Start through Finish, ready to import into Xero as bills. Includes the PDFs.”
- My Invoices captions — same `caption` function, kind `.sent`.
- File name for invoice data: `ShowBuz Invoice Data {day}-{month}-{year} to …` — `DepInvoiceDataExport.fileStem`. Example in the code comment: `ShowBuz Invoice Data 1-12-25 to 11-12-26`.
- Depped Dates file: `{show} data {date} to {date}` — `ChairCurtainExport.fileBaseName`.

### Show fees (chair)

- Invoicing — `SettingsView.swift`, `invoicingCard`.
- “Deps see this when they invoice you.”
- Fee per show, Onstage fee, Costume fee.
- The i is `info.circle`. VoiceOver says Show information. The note: “Sundays and bank holidays pay 2× the fee per show. Onstage and costume fees are not doubled.”
- Invoice to, Email, Address.
- For VAT-registered deps. Caption: “If different from details above.”
- Fixer, Fixer email, Fixer address — `teamEditContent` in `SettingsView.swift`. Invoice fixer becomes available when the show is linked, or when Fixer and Fixer email are both filled in — `DepInvoicePayerService` in `PlayerBillingSettingsService.swift`.

### Bookings → Invoices

- Invoices tab — `DepRequestsView.swift`. Shown when invoicing is on and the person can dep (`showsInvoicesTab`).
- Green show name and a count — `InvoiceShowsView.swift` (`hasUninvoiced`, accessibility “{n} uninvoiced”).
- Outstanding, Generate invoice — `InvoiceShowsView.swift`. The button text is “Generate invoice”, not “Generate Invoice”.
- Turn on Create invoices for me in Settings → Payment & Invoicing to make an invoice. — `InvoiceShowList.generateNote` in `InvoiceShowList.swift`.
- Sunday (2×), Bank holiday (2×) — `InvoiceShowList.swift`. The doubling is also in `invoice-draft-tick.ts`.
- Are you sure? Confirm, Cancel — removing one curtain, `InvoiceShowsView.swift`.
- Review & Send — `InvoiceReviewView.swift` (`navigationTitleText`, while it is still a draft).
- Subject, Note, Reset to default, Done — same file.
- Addressed to: — same file.
- add line (the words on the row). The card title is Add a line. Description, Amount (£), Cancel, Add — same file.
- A blank line under Subject, then the note — `payerLetterBlock` in `InvoiceReviewView.swift`.
- Subtotal, VAT, Total — same file. VAT is 20% in `vatPence`.
- Preview before sending — `InvoiceSendPrompt.beforePreview` in `InvoiceSendPreview.swift`.
- Send — `InvoiceSendPrompt.onPreview`, on the preview only.
- Invoice sent to {address} — `InvoiceSentConfirmation.message`.
- Credit note sent to {address} — same function.
- Open PDF, Issue a credit, Resend email — `InvoiceReviewView.swift`, on a sent invoice.
- Invoice history — `InvoiceShowsView.swift`. Columns are the date, the reference, and the total (`historyRow`). Empty line: “Invoices you send are kept here.”
- Eye: “View invoice {number}”. Download: “Download invoice {number}”. Credit icon: “Issue full credit note for {number}”.
- The shared file is named `Invoice {number}.pdf` — `InvoicePdfFile.write`. The email attachment is `{number}.pdf` — `sendOneInvoiceEmail` in `supabase/functions/_shared/invoice-render.ts`.
- Gold badge CN — `CreditNoteBadge` in `InvoiceShowsView.swift`.
- “Issue full credit note for {total}”, then Confirm — `choiceMessage` and `InvoiceChoiceCard`.
- Credit note number is the prefix, then CN, then the digits. The code example is `MK-` + 4 digits → `MK-CN0001` — `InvoiceNumberPreview.formatted` in `InvoiceReviewView.swift`.
- From name “{name} via ShowBuz” — `PlayerAppEmailService.fromDisplayName`, `onBehalfDisplayName` in `player-app-email.ts`, and `onBehalfFromHeader` in `delivery.ts`. Invoice emails use that same From header (`onBehalfOf` in `invoice-render.ts`).
- The payer and the dep each get an email — `invoice-render.ts` (“email it to the payer, and email the dep a copy”).

### Who is invoiced

- Who is invoiced, Invoice chair holder, Invoice fixer — `DepDetailView.swift`.
- “Add the fixer's details in Settings first.” — same file.

### Stats

- When did you start on this show? — `DepsSoltStatsView.swift`.
- “The last 26 weeks, and your holiday year, are counted from this date.”
- Start date, Deputy limit {n}%, Holiday year starts on my anniversary, Month, Day {n}, Save start date — same file. The percent starts at 40 (`SoltAttendanceMath.defaultLimitPercent`).
- Performances to date: Played, Deputy, Sick, Holiday, and Reason not set when that count is above zero.
- “Reason not set is a day off with no sick or holiday mark. It is not a deputy.”
- Empty: “No performances in the last 26 weeks yet” or “No performances yet”.
- Holiday chart: Taken, Booked, Remaining. Empty: “No holiday accrued yet”.
- Within limit, Approaching limit, Over limit — `SoltLimitStatus` in `SoltAttendanceMath.swift`.
- Actual attendance, Deputy, Most deputies allowed, Left under the limit.
- Holiday figures: the year’s dates, Entitlement, Accrued, Taken, Booked, Remaining.
- Agreement settings, Save settings — `DepsSoltStatsView.swift`.
- “You had not started on this show by this date.” — same file.
- There is no separate sick/holiday card on this page. Sick and Holiday are slices on Performances to date. Holiday for the year is the second chart and the figures under it.

### Sick and holiday off

- Off sick, “Mark tonight off?”, confirm Off sick — `OffSickConfirmCard` in `RequestShowsOffSheet.swift`. The red case is `cross.case` on today’s curtain time — `DiaryView.swift` (`offSickSymbol`, `showsOffSickButton`). VoiceOver: Off sick.
- Holiday plane on the Request off card, word Holiday, caption “as holiday” when it is on — `HolidayOffToggle` and `RequestOffEmailConfirmCard`.
- A holiday day shows `airplane` in the corner. VoiceOver: Holiday. If the night is not already off, the label is Remove holiday — `dayCardOffReasonCorner` in `DiaryView.swift`.

## Screenshots that are now out of date

The webp files could not be opened here, so this is from the captions, which were written to match the pictures.

- `public/guide/45-dep-current.webp` — the caption says “Bookings, on Current.” The tab is now Requests. The picture was left in place.
- `public/guide/35-request-off.webp` and `public/guide/36-dates-off.webp` — the captions describe Request off and do not mention the Holiday plane, which is now on that card. They were left in place.
- No guide picture shows the old New invoices list, Generate Invoice, or a ZIP download. Those screens were text only.

## New screenshots needed

Numbered on from 64. Text only was added this time. These are the screens worth shooting next.

1. `64-payment-invoicing.webp` — Settings → Payment & Invoicing, showing Payment Details, Invoice details with Create invoices for me, and the export card.
2. `65-invoices-list.webp` — Bookings → Invoices, one show in green with a count.
3. `66-outstanding.webp` — that show, Outstanding, and Generate invoice.
4. `67-review-send.webp` — Review & Send, with Subject, the blank line, Note, add line, and Preview before sending.
5. `68-invoice-preview.webp` — the PDF preview, with Send above the plane.
6. `69-invoice-sent.webp` — the words Invoice sent to, and the address.
7. `70-invoice-history.webp` — Invoice history: date, number, amount, a gold CN, and the eye, download, and credit icons.
8. `71-credit-note-ask.webp` — “Issue full credit note for” the total, with Confirm and Cancel.
9. `72-export-data-type.webp` — a chair’s export card, Data Type open, showing Depped Dates, Dep Invoices, and My Invoices.
10. `73-stats-charts.webp` — Stats, Performances to date and Holiday.
11. `74-stats-figures.webp` — the limit bar, Actual attendance, the holiday figures, and Agreement settings.
12. `75-request-off-holiday.webp` — the Request off card with the Holiday plane switched on, and the words “as holiday”.
13. `76-off-sick.webp` — today’s day page, with the red case by the curtain time, and the Off sick card.

## Lint and build

Both passed, run on 15 Dec 2026 from `showbuz-website-code`.

- `npm run lint` — passed (eslint, exit 0).
- `npm run build` — passed (Next.js 16.3.3, compiled and generated 26 pages, exit 0). `/guide` is in the static page list.

## Not sure

- A phone alert titled New invoice (or Credit note) is still in `notification-outbox.ts`, but the database switch `invoice_sent` was added as off (“Off until Mike turns it on”) in `supabase/migrations/20261207180000_invoice_send.sql`. Later migrations do not turn it on. The guide does not promise that alert. If it has been switched on in the live database, chairs would also get it. I could not see the live database.
- `DepsPaymentsView` (New / Opened / Download) is still in the project and is not opened from anywhere. The guide treats that list as gone.
- On a linked show, View booking can open a past cover and show Open invoice (`PerformanceDetailView.swift`, section “Cover & invoicing”). That is a narrow path. The guide tells chairs to use the email and the export instead.
- Holiday entitlement in the maths is 28 days until five complete years, then 30, 31, 32, 33, and 34 (`SoltAttendanceMath.holidayEntitlement`). The screen only shows the number next to Entitlement. The guide does not list that scale.
- Sick and holiday nights are not counted as deputies. They are included in the “given” total the percentage is worked out from (`SoltAttendanceMath.report`). The guide says they are not counted as a deputy, which matches the limit rule, and does not spell out the percentage maths.
- The Request off and Bookings pictures were not viewable as webp, so the “out of date” list is from their captions.
