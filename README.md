# NGO Accounting & Donation Management System

A real Next.js project, not a mockup — every file here runs real Prisma
queries against Postgres, posts real double-entry journal entries, and calls
the real WhatsApp Graph API. Nothing in the modules listed under "Built" is a
dummy/hardcoded stand-in.

## Stack actually used (verified against current releases, Dec 2026)

| Layer | Choice | Note |
|---|---|---|
| Framework | Next.js 16.5 | "17" doesn't exist yet; 16.5 is current stable |
| Styling | Tailwind CSS v4.3 | v5/v6 don't exist; v4's CSS-first `@theme` is used in `src/app/globals.css` |
| ORM | Prisma ORM 7.10 | Prisma 8 is still an RC as of mid-Dec 2026 — too risky to pin a financial app to an RC. Swap later with `npx prisma@latest orm init --from-prisma7-schema` once 8 is GA. |
| Auth | Better Auth (phoneNumber plugin) | OTP delivery is wired to WhatsApp via a custom `sendOTP` (see `src/lib/whatsapp/otp.ts`) — Better Auth generates/stores/checks the code, WhatsApp only delivers it |
| DB | PostgreSQL | via `DATABASE_URL` |
| Forms | React Hook Form + Zod | |
| State | Zustand | sidebar/mobile-nav only — everything else is server data, per the brief |
| PDF | @react-pdf/renderer | `src/lib/pdf/receipt.tsx` |
| Excel/CSV | ExcelJS / Papa Parse | installed, not yet wired into a reconciliation UI (see Roadmap) |

## What's genuinely built and working end-to-end

- **Database schema** (`prisma/schema.prisma`) — every model the brief lists: users/roles, donors, funds, donations, receipts, chart of accounts, journal entries/lines, expenses, cash/bank transactions, bank reconciliation records, WhatsApp message log, activity/audit log. All money fields are `Decimal(14,2)`, never float.
- **Auth** — WhatsApp-OTP sign-in via Better Auth's `phoneNumber` plugin, with role (`ADMIN` / `ACCOUNTANT` / `DATA_ENTRY_OPERATOR`) carried on the `User` row and enforced server-side in `src/lib/rbac.ts` (not just hidden buttons).
- **Double-entry accounting core** (`src/lib/accounting/ledger.ts`) — `postJournalEntry()` rejects any entry where debits ≠ credits (checked at integer-paisa precision), `reverseJournalEntry()` posts an equal-and-opposite entry instead of ever editing/deleting a posted one, and `getAccountBalance()` derives balances from `JournalEntryLine` rows, not a cached total.
- **Donation recording → receipt → WhatsApp**, fully wired: `recordDonation()` posts a balanced journal entry (Debit Cash/Bank, Credit Donation Income) inside one DB transaction, generates a branded PDF receipt, stores it, and (if the donor has opted in) sends a WhatsApp thank-you message plus the receipt as a document attachment — with every send logged to `WhatsAppMessage`, success or failure.
- **Donation cancellation** — reverses the journal entry rather than deleting the donation.
- **Dashboard** (`src/app/(dashboard)/dashboard/page.tsx`) — every number (total donations/expenses, cash/bank balance, monthly trend, recent activity) is a live Prisma query. No hardcoded figures.
- **Donor management** — add/edit/search, donation history per donor, all through RBAC-checked server actions with Zod validation and activity logging.
- **WhatsApp webhook** (`src/app/api/whatsapp/webhook/route.ts`) — verification handshake + signature-verified delivery-status updates + basic STOP/unsubscribe handling.
- **Responsive shell** — collapsible desktop sidebar, mobile drawer nav, mobile-first dashboard/tables, using the Phase 1 "Clarity Enterprise" tokens as Tailwind v4 CSS variables (light/dark).

## What is deliberately NOT built yet (be clear-eyed about this)

This is the honest part: a full NGO accounting system is months of work, not
one response. These are real gaps, not hidden behind vague language:

- **Financial reports** (Receipts & Payments, Income & Expenditure, Balance Sheet, donor-/fund-wise reports) — the ledger data they need exists and is query-able, but the report pages/PDF-Excel export layer isn't written yet.
- **Bank reconciliation UI** — the schema (`BankTransaction`, `BankReconciliation`) and ExcelJS/Papa Parse are in place; the import parser and the matching screen are not.
- **Expense entry UI** — the `Expense` model and its journal-posting shape mirror `recordDonation`, but no form/page calls it yet.
- **User Management screen** — Admins currently must create users via `prisma studio` or a seed script; no in-app "invite a user" UI yet.
- **Reminder/appeal/festival-greeting sending UI** — the WhatsApp client (`src/lib/whatsapp/client.ts`) and template registry support all five message types the brief lists; only OTP, thank-you and receipt are actually triggered by the app so far.
- **Activity log viewer** — logging happens on every write; there's no `/audit-log` page to browse it yet.
- **Receipt/document storage** — `src/lib/storage/receipts.ts` writes to local disk, which is fine for development but **will not work in production**: WhatsApp's Graph API fetches the receipt PDF over a public HTTPS URL, so you must swap this for S3/R2/Blob storage with a real domain before going live.

None of the above is marked "done" anywhere in the code — treat this list as the actual backlog.

## Setting up WhatsApp Business Cloud API from zero

1. Create a Meta Developer account at developers.facebook.com and a new **Business** type app.
2. In the app dashboard, add the **WhatsApp** product.
3. Under **WhatsApp > API Setup** you'll see a test phone number and temporary token — fine for first tests, but:
   - Go to **Business Settings > Users > System Users**, create a system user, assign it to the WhatsApp app with "manage" access, and generate a **permanent token** with `whatsapp_business_messaging` + `whatsapp_business_management` scopes. Put this in `WHATSAPP_ACCESS_TOKEN`.
   - Under **Business Settings > Accounts > WhatsApp Accounts**, add and verify your real business phone number; note its Phone Number ID for `WHATSAPP_PHONE_NUMBER_ID` and the WABA ID for `WHATSAPP_BUSINESS_ACCOUNT_ID`.
4. Under **WhatsApp Manager > Message Templates**, create and submit for approval each template this app uses (`src/lib/whatsapp/templates.ts`): `ngo_login_otp`, `ngo_donation_receipt`, `ngo_donation_thank_you`, `ngo_donation_reminder`, `ngo_donation_appeal`, `ngo_festival_greeting`. Nothing sends until Meta approves a template — this cannot be skipped or faked locally.
5. Deploy the app (or tunnel it, e.g. with a reverse proxy, for local testing) to a public HTTPS URL, then under **WhatsApp > Configuration > Webhook** set the Callback URL to `https://<your-domain>/api/whatsapp/webhook` and the Verify Token to whatever you put in `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. Subscribe to the `messages` field.
6. Copy your app's **App Secret** (App Dashboard > Settings > Basic) into `WHATSAPP_APP_SECRET` — this is what the webhook handler uses to verify Meta's request signature.
7. Only send template messages to numbers that have opted in (`Donor.whatsappOptIn`) — this is enforced in `recordDonation()`, but you are responsible for how consent is actually collected (e.g. a checkbox at donation intake, or an opt-in keyword flow).

## Running it locally

```bash
npm install
cp .env.example .env   # fill in DATABASE_URL and the WhatsApp variables
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

The seed creates an ADMIN user row (`admin@example.org`) but **not** a
password/phone link — the very first sign-in needs either a Better Auth
admin-API call to set a credential, or linking a phone number to that user
row directly via `prisma studio`, before OTP sign-in will find an account to
attach to. This is intentionally manual for a first production deploy: there
is no public sign-up form, by design.

## Suggested next steps (in priority order)

1. Expense entry UI (mirrors donation recording almost exactly — fastest win).
2. Financial reports (Receipts & Payments, Income & Expenditure, Balance Sheet) with PDF/Excel export.
3. Bank statement import + reconciliation screen.
4. User Management UI + activity log viewer.
5. Swap local-disk receipt storage for S3/R2 before any production deploy.
