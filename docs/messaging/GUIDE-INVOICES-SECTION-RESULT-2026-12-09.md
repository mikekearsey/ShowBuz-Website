# Guide: Invoices section — result

**Date:** 9 Dec 2026

**Plain English.** The website guide now has an Invoices section, after For deps. The old “tick Invoiced / tick Paid” wording is gone, and so are the two old pictures of those ticks. The homepage now says ShowBuz builds the invoice and you press Send. That card has no picture yet, on purpose, until you take a new one. Nothing in the app was changed.

## Links

- Pull request: https://github.com/mikekearsey/ShowBuz-Website/pull/6
- Vercel preview: https://show-buz-website-git-guide-invoices-section-show-buz.vercel.app
- Guide on the preview: https://show-buz-website-git-guide-invoices-section-show-buz.vercel.app/guide#invoices
- App facts were read from `cursor/initial-project-scaffold` at `bd446a6d` (merge of pull request 57). That repo was not edited and nothing was pushed from it.

## The new section, in plain English

**Invoices** (under Bookings)

1. If you are a dep, invoices stay off until you turn them on. Open Settings, then Invoice details, and turn on “Create invoices for me”.
2. Payment Details is the name and the bank on the invoice. Choose Individual or Company. A company adds Company Name, Address, and Company reg. An individual can add a UTR. Everyone adds Bank Name, Account name, Sort Code, and Account No. Turn on VAT Registered, and fill in VAT no., if you charge VAT.
3. Still on Invoice details: Prefix, Next number, and Digits make the invoice number. Next number starts at 1, and Digits at 4. Pay within is how many days you ask to be paid, and it starts at 14. Tap Save.
4. Play the show. When that cover is finished and confirmed, open Bookings, then Invoices. Shows are listed A to Z, with the chair’s name underneath. The same show is listed twice when two people chair it. A green name and a number are curtains not yet on an invoice you have sent. A show with nothing to invoice stays the normal colour, and a tap does nothing.
5. Tap a green show. The curtains are listed, oldest first, then Generate Invoice. A red Close on that row folds the list back up, and does not make an invoice. Review & send shows the number, the lines, and the total. The fee is the show fee. A Sunday or a bank holiday is twice that fee, and the line says Sunday (2×) or Bank holiday (2×). An onstage fee and a costume fee stay as their own lines, and they are not doubled. If you are VAT registered, 20% VAT is added. If you are not, there is no VAT.
6. The + is Add a line. Use it for an extra, such as travel or accommodation. Type a description and an amount, then Add. The blue Send asks “Send PDF to” that person “by app & email”. Send sends the PDF. The chair gets an alert titled New invoice, and an email with the PDF. You get an email copy. Its subject starts “Your copy of invoice”, then the number. Their subject is your full name, then Invoice and the number, then the show.
7. The red Close asks “Discard this invoice?”. Discard throws it away, and those curtains go back on the list. Extra lines you typed are lost. Cancel keeps the invoice open. Cancel on the send question does the same: the invoice stays.
8. Past invoices is at the bottom of Invoices. Each sent invoice shows its number. Open it, then Open PDF. Issue a credit starts a credit note. Approve & send sends that note. Download saves a ZIP of the PDFs, plus a spreadsheet laid out for Xero.
9. If you chair a show, the dep’s invoice arrives as an alert titled New invoice, and as an email with the PDF. ShowBuz does not mark it as paid. You pay them from your bank.
10. Deps opens on To Do, then Dep list, then New invoices. New is invoices you have not opened. Opened is the rest. Tap a row to open the PDF. Download on that page saves a ZIP for Xero bills.
11. On the dep’s card, Who is invoiced is Invoice chair holder or Invoice fixer. Invoice fixer needs the fixer’s details in Settings first. That invoice is emailed to the fixer. They do not get an in-app alert, and the confirm on the dep’s phone says “by email”. The dep still gets an email copy.

There are no pictures in this section yet.

## Other lines changed or deleted

- Getting started: “Along the bottom: Diary, Deps, Requests if you cover, Messages, and Settings.” → “Along the bottom: Diary, Deps if you chair, Bookings if you cover, Messages, and Settings.”
- Booking a dep: “People with the app answer in Requests” → “People with the app answer in Bookings”.
- Your Deps list: “Deps opens on To Do, then Dep list, then Payments.” → “Deps opens on To Do, then Dep list, then New invoices.”
- Your Deps list: deleted the whole step “Payments is for finished covers that have been invoiced, until you mark them Paid.” and its picture `50-payments.webp`.
- For deps, the small label above the title: “Requests” → “Bookings”.
- For deps: “With the app, the ask is in Requests, and you also get a phone alert. Current holds asks that are still open, and bookings waiting for you to accept. History is what is finished. Invoices is after you have played. Tap the circle under “Invoiced?”.” → the same sentence, with Bookings instead of Requests, and the last two sentences replaced by “Go to Bookings-Invoices after you have covered a show to generate and send an invoice.” The picture `49-dep-invoices.webp` was removed from that step.
- For deps, picture caption alt: “Requests, on Current…” → “Bookings, on Current…”.
- For deps: “the asks stay under Requests” → “the asks stay under Bookings”.
- Messages and alerts: “The Requests tab shows a count…” → “The Bookings tab shows a count…”.
- Guide page description: added “send an invoice”.
- Homepage For deps card: “Past shows are listed for you, so you can tick off the ones you've invoiced.” → “ShowBuz builds the invoice for you after each show. You check it and press Send.” The picture on that card was removed. The card is words only, in the same text-card layout the page already uses when a feature has no picture. There is no empty gap.
- Homepage picture alt for the bookings list: “Requests. A booking to accept…” → “Bookings. A booking to accept…”.

## Files deleted

- `public/guide/49-dep-invoices.webp`
- `public/guide/50-payments.webp`

`invoicesShot` in `src/components/mockup/shots.ts` was deleted with them, so nothing still points at the old file.

## Search: the old tick-box process is gone

Searched the website repo for Invoiced, invoiced, Paid, paid, Payments, Requests, “tick off”, “mark them”, `49-dep-invoices`, and `50-payments`.

Nothing left about ticking Invoiced or Paid, the old Payments tab, or those two file names.

The only remaining hits are the new sentences, plus the Terms line that was left alone:

- “Pay within is how many days you ask to be paid” (the Invoice details field).
- “ShowBuz does not mark it as paid.”
- “Who is invoiced” (that is the heading on the dep’s card in the app).
- `src/components/TermsOfUseDocument.tsx` around the “Pricing and In-App Purchases” section. That is about Apple’s App Store payment system. It was not changed.

There is no “Requests” left in the website source. Two old pictures still have the word on the phone itself. See the screenshot list.

## Where the code disagreed with the summary

Checked against the app on `cursor/initial-project-scaffold` at `bd446a6d`. The guide follows the code.

1. **Which curtains are included.** The summary said only curtains that finish after “Create invoices for me” is turned on are added to a running draft. Settings does say, under the switch: “Starts from your next curtain. Curtains already finished are not included.” The automatic background job follows that. The Invoices list and Generate Invoice do not. They include every finished, confirmed cover that is not already on a sent invoice, including ones from before the switch. An old “I’ve invoiced” mark stays off the list. The guide describes the list and Generate Invoice, because that is what the dep taps.
2. **There is no running draft on screen.** The background job can still add a curtain to an open draft. The dep sees a list of shows and presses Generate Invoice, which builds or reuses that draft. It is not a draft that sits there on its own for them to open.
3. **Cancel does not throw the draft away.** The red Close asks “Discard this invoice?”. Discard throws it away and the curtains go back. Cancel on that question, and Cancel on the send question, keep the invoice open.
4. **Add a line is not a menu.** It is a + button. The card is titled “Add a line” and asks for a description and an amount. Travel and accommodation are examples of what you might type. They are not buttons.
5. **The credit button is “Issue a credit”.** Sending it is “Approve & send”.
6. **The chair chooses Invoice fixer, not the dep.** It is on the dep’s card, under “Who is invoiced”: “Invoice chair holder” or “Invoice fixer”. Invoice fixer stays off until the chair has added the fixer’s details in Settings.
7. **Download is all of them, not a picked few.** The iPhone has one Download button. It saves every sent invoice. The server could take a chosen list, but the app does not show ticks for that. The dep’s spreadsheet is Xero’s customer-invoice layout. The chair’s is Xero’s bills layout. Credit notes are PDFs in the ZIP and are left out of the spreadsheet.
8. **The dep’s email subject is shorter.** The person being paid gets “{full name} - Invoice {number} - {show}”. A blank name, number, or show is left out. The dep’s own copy is “Your copy of invoice {number}”. It does not repeat the whole payer subject.
9. **The in-app alert goes to the chair only.** The title is “New invoice”. A fixer invoice is email only, and the confirm says “by email”. A chair invoice says “by app & email”.
10. **Payment Details has more boxes than the summary.** Also on the card: Bank Name, Sort Code, Account No., and a UTR when Individual is selected. VAT no. shows only when VAT Registered is on. Company name, address, and company registration show only when Company is on. The card title is “Payment Details”.
11. **VAT is 20% of the whole total, not a 20% written on each line.** The screen says “incl. VAT”. The PDF says “Total VAT 20%”. If the chair stored a different onstage or costume amount for someone who is VAT registered, that amount is used. Those two fees are still not doubled on a Sunday or a bank holiday.
12. **The chair’s third Deps tab is “New invoices”.** Payments is not a label any more. Inside it, New is invoices not opened yet, and Opened is the rest. Tapping a row opens the PDF. There is no Paid control.
13. **The bottom bar.** The old Requests tab is labelled Bookings. Deps shows only if you chair. Bookings shows only if you cover. Muse is switched off, so it is not on the bar.
14. **Switches that can hide the buttons.** If making invoices is off for everyone, the list says “Making invoices is switched off.” If the dep’s own switch is off, it says “Turn on Create invoices for me in Settings to make an invoice.” and there is no Generate Invoice button. If sending is off, the blue Send is replaced by “Sending invoices is switched off.” The guide describes the feature when those are on.
15. **Only a finished confirmed cover is invoiced.** A sit-in is not. The curtain has to have ended.

## Screenshots to take

The new steps are text only. Do not use `49-dep-invoices.webp` or `50-payments.webp`. Suggested names, what should be on the phone, and the alt text:

| File | Screen | What should be on it | Alt text |
|---|---|---|---|
| `public/guide/56-invoice-details.webp` | Settings → Invoice details | “Create invoices for me” on. Prefix, Next number (1), Digits (4), Pay within (14), and Save. | Invoice details. Create invoices for me is on. Prefix, Next number, Digits, and Pay within. |
| `public/guide/57-payment-details.webp` | Settings → Payment Details | Individual or Company, VAT Registered, and the bank fields (Bank Name, Account name, Sort Code, Account No.). | Payment Details. Individual or Company, VAT Registered, and the bank. |
| `public/guide/58-invoices-shows.webp` | Bookings → Invoices | Shows A to Z. Chair’s name under each. One green name with a number. One normal name with no number. Past invoices at the bottom. | Invoices. A green show name and a number mean curtains not yet invoiced. |
| `public/guide/59-generate-invoice.webp` | One show opened | Curtains, oldest first, such as “9th December 14:30”, then Generate Invoice, and a red Close. | Curtains for one show, and Generate Invoice. |
| `public/guide/60-review-send.webp` | Review & send | Invoice number, lines, total, the + for Add a line, and the blue Send. | Review & send. The number, the lines, the total, and Send. |
| `public/guide/61-past-invoices.webp` | Past invoices | Invoice numbers, and Download. | Past invoices. Each sent invoice shows its number, and Download. |
| `public/guide/62-new-invoices.webp` | Deps → New invoices | New and Opened, and Download. | New invoices. Ones not opened yet are under New. |
| `public/guide/63-who-is-invoiced.webp` | The dep’s card | Who is invoiced, with Invoice chair holder and Invoice fixer. | Who is invoiced. Invoice chair holder or Invoice fixer. |

Homepage: the “Keep track of your invoices” card has no picture. When you have `58-invoices-shows.webp` (or a closer shot of Review & send), it can go back on that card. Say so and I can wire it in. I did not leave a broken picture.

Two pictures already on the site still show the old tab name **Requests** on the phone, even though the words around them now say Bookings:

- `public/guide/01-you.webp` — the Dep choice still says “Diary and Requests”.
- `public/guide/45-dep-current.webp` — the tab bar still says Requests. The homepage uses this picture for “All your work in one list.”

Those two were not deleted. A new shot of each, with the tab labelled Bookings, would match the app.

## Checks

- Lint (`npm run lint`): passed. ESLint finished with no errors.
- Typecheck (`npx tsc --noEmit`): passed. Exit code 0.
- Build (`npm run build`): passed. Next.js 16.3.3 compiled, TypeScript finished, and `/guide` was generated as a static page.
- Local page: opened `http://localhost:3010/guide`. “On this page” includes Invoices, straight after For deps. Opening `#invoices` shows the new section. The homepage For deps card shows the new sentence in a text card, with no empty picture slot.
- Vercel: the check passed (“Deployment has completed”) for the guide commit. The preview guide page contains “Create invoices for me”, “Generate Invoice”, and “New invoices”. It does not contain “tick off”, “Invoiced?”, or the old picture file names. The preview asks you to sign in with Vercel before it shows the page. That is how this site is set up.
