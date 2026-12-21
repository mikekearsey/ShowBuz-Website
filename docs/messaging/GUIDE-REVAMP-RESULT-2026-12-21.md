# Guide revamp — 21 Dec 2026

**Plain English.** The website guide is shorter, split into chair / dep / fixer, and follows the app as it is today. Sick and holiday now sit on Request off. Asks live under Messages → Requests. The bottom tab for deps is Invoices. Nothing was committed.

## 1. Branch + base

- Branch: `guide/revamp-2026-12-21`
- Base: `origin/main` at `81958ef` (Merge pull request #15, account-linking notices)
- App checked on `dep-booking` `cursor/initial-project-scaffold` at `48ff7d2e`

## 2. Sections and word count

1. Getting started
2. Your diary
3. Booking a dep
4. Days off, sick and holiday
5. Deps, Stats and the 09:00 check
6. Fees, invoices you receive, export
7. Covering
8. Invoices
9. For fixers
10. Settings, widget, messages

Visible guide words (titles, steps, captions, intro; alts left out): **4501 → 2220** (49%).

Homepage: `shots.ts` Requests alt no longer says Bookings. Chair/Dep cards already matched.

## 3. New features added, and where they were confirmed

| Feature | Confirmed from |
|---|---|
| Sick + Holiday on Request off (`as sick` / `as holiday`); holiday plane in the day corner | `RequestShowsOffSheet.swift`, `DiaryView.swift`; commit `1903747a` |
| Stats: Performances to date, holiday, limit bar, Actual attendance, Agreement settings | `DepsSoltStatsView.swift` |
| Payment & Invoicing; Create invoices for me; Review & Send; preview; credit notes; history; `{Name} via ShowBuz` | `SettingsView.swift`, `InvoiceReviewView.swift`, `InvoiceSendPreview.swift`, `player-app-email.ts` |
| Who is invoiced worked out from VAT + chair tickbox | `InvoiceShowList.swift` `InvoicePayerCopy`; commit `6c224425` |
| Export: chair Settings card with Data Type; dep-only Export on Invoices | `ShowDataExportService.swift`, `InvoiceShowsView.swift`; commit `1903747a` |
| One dep, two chairs: two invoice cards; diary label like Sinatra Trombone 1 | `InvoiceShowList.swift`, `DepOutstandingRequestsService.swift`; commits `25d89862`, `9623a5ff` |
| Settings Shows as posters; pad globe “Tap here for Pad & Videos” | `CoversShowsSettingsView.swift`, `CoversShowEditView.swift`, `DesignSystem.swift` |
| Dep card Edit/Save, Sat-in?, linked bee; call/message only on the day | `DepDetailView.swift`, `DepCardsView.swift`, `DepEmergencyContacts.swift`; commits `1907471d`, `edfe565b`, `f289f11a` |
| Email to fixer slot words + real-data example; Fixer phone | `FixerEmailTemplateSettingsView.swift`, `DayOffEmailRequest.swift`, `SettingsView.swift`; commits `d9f0c399`, `05878fcf` |
| Change Password | `SettingsView.swift`; commit `cc551607` |
| Fixer sign-in authenticator | `apps/web-master` `LoginVerifyClient.tsx`, `fixer-mfa-policy.ts` (`ENFORCE_FIXER_MFA = true`) |
| Today pill on every diary view; dep widget | `DiaryView.swift`; commit `8207fb03`. Widget “On hold for” gone: `5b0dcf25` |
| Account linking: Chairs connected; Privacy Disconnect/Reconnect | `ChairLinkNoticeService.swift`, `ConnectedChairsSettingsSection.swift`; commits `353978f6`, `03dfd72e` |
| Tabs: Invoices bottom tab; Requests under Messages; West-End look | `DepBookApp.swift`, `MessagesInboxView.swift`, `AppearanceScheme.swift`; commit `bb752aaf` |

## 4. Removed as out of date

- Bookings tab, Current / History / Invoices switcher
- Red case on the curtain time and the old “Off sick / Mark tonight off?” mark flow (removed 20 Dec)
- Manual Who is invoiced picker
- Export Invoice Data only in Settings
- Appearance name Stage
- Dep list Payments tab
- Old dep card (per-field Edit, Bank details)
- Face ID / tab-bar / sign-in walkthrough
- Widget “On hold for”
- Fixer iPhone app (removed `7457e9ed`)

## 5. Screenshots

**Kept** (still match a chair-only High Tides diary): `01-you`, `03-set-up`, `03-create-show`, `05-day`, `06-dates`, `07-key`, `08-month`, `09-list`, `10-clash`, `11-clash-card`, `12-choose-cover`, `13-options`, `14-confirm-line`, `15-send-card-ask`, `16-asked`, `17-free`, `18-dates-selected`, `19-send-card-poll`, `20-two-dots`, `22-send-card-hold`, `23-on-hold`, `24-dates-holding`, `26-confirming`, `27-confirmed`, `28-cant`, `29-reconfirming`, `30-chloe-confirmed`, `32-sit-in-card`, `33-sit-in-waiting`, `34-sitting-in`, `35-request-off`, `36-dates-off`, `39-withdraw`, `40-release-hold`, `41-release-booking`, `43-import-contact`, `51-messages`, `53-widget`, `54-settings-messaging`.

**Dropped from the guide, need retaking:**
- `02-sign-in.webp` — still usable, but the step was cut as obvious
- `25-todo-hold.webp` — Payments tab, now Stats. Homepage still uses this shot
- `37-day-off-waiting.webp` — caption no longer matches the picture
- `42-dep-list.webp` — Payments, old table
- `44-dep-card.webp` — old Contact / Bank details layout
- `45-dep-current.webp` — Current / History / Invoices, Requests bottom tab. Homepage still uses this shot
- `47-decline-confirm.webp` — same old Requests chrome
- `48-dep-diary.webp` — Requests bottom tab
- `55-settings-appearance.webp` — still says Stage

**New shots needed** (steps left text-only):
- `64-request-off-sick-holiday.webp` — Request off card with Sick case and Holiday plane
- `65-dep-list-cards.webp` — Dep list name cards, Stats in the picker, bee on a linked dep
- `66-dep-card-edit.webp` — dep page with Edit, Sat-in?
- `67-messages-requests.webp` — Messages | Requests, tick and ✕
- `68-invoices-posters.webp` — Invoices tab, poster cards, Export if dep-only
- `69-review-send.webp` — Review & Send, Preview before sending
- `70-stats.webp` — Stats charts and limit bar
- `71-settings-shows.webp` — poster cards
- `72-edit-show-pad.webp` — Edit show, globe pad link
- `73-email-to-fixer.webp` — CAPITAL slots and Example of new template
- `74-appearance-west-end.webp` — West-End / Paper / Contrast
- `75-chairs-connected.webp` — Chairs connected notice
- `76-fixer-mfa.webp` — ShowBuz Fixer authenticator screen

## 6. Not sure

- **Off sick by the curtain time:** you listed it; the code removed that button on 20 Dec. Guide follows Request off.
- **Export on the Invoices page:** true only for a dep who is not a chair. A chair still exports from Settings.
- **Globe icons on Edit show:** confirmed on the dep pad link. Chair Edit show shows the pad URL as text.
- **Type 1930 → 19:30:** Admin Tour times (`time-box.ts`), not the iPhone app or Fixer Schedule. Left out of this guide.
- **Fix reason / No show:** ShowBuz Admin (`fix-reason.ts`), not the player or fixer apps. Left out.
- Homepage still shows the old Requests and To Do pictures.

## 7. Lint + build

- `npm run lint` — PASSED
- `npm run build` — PASSED (Next.js 16.3.3, 26 pages, `/guide` static)

No commit, push, or PR.
