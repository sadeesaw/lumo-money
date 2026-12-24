## Overview

Lumo Money is a personal finance tracker built for the practical reality of banking in Sri Lanka, where open-banking APIs are not commonly available to individual users. It turns compatible bank SMS alerts into transactions through an iPhone Shortcut and a configurable, no-regex template matcher.

**Platform support:** Automatic SMS capture currently works on iPhone through Apple Shortcuts. The web app itself can be opened on mobile or desktop, but Android SMS forwarding is not implemented.

The project is designed around low-friction capture: users configure a bank's SMS format once, then matching alerts are categorized and saved automatically. When a message does not match a saved format, Lumo Money preserves the original SMS in the review queue so it can be inspected later.

## Features

- **Dashboard:** Income, expenses, net balance, year, month, and bank filters, recent transactions, and category-colored spending by category. The month filter defaults to the last 12 months.
- **Transactions And Review:** Search transactions, update transaction details, categorize recognized activity, and inspect unrecognized SMS alerts.
- **Manual Entries:** Record cash purchases, ATM withdrawals, transfers, and other transactions when there is no bank SMS.
- **Bank Profiles And Templates:** Add, edit, and delete bank profiles. Credit and debit templates are configured independently and can be previewed with sample SMS text. Profiles can also store credit account endings and debit card endings to identify the bank.
- **Template Builder:** Describe SMS formats with readable placeholders such as `{amount}`, `{merchant}`, `{date}`, `{time}`, and `{account}`. No regex is required in the UI.
- **Categories And Rules:** Manage categories and merchant keyword rules, including retroactive application to existing transactions.
- **Authentication:** Email and password sign-in through Supabase Auth.
- **Responsive Interface:** A mobile-first web UI that also works on desktop.

## How SMS Automation Works

```text
Incoming bank SMS
        ↓
iPhone Shortcuts message automation
        ↓ HTTPS POST with Authorization: Bearer <webhook-secret>
https://lumo-money.vercel.app/api/sms
        ↓
Match against saved credit and debit templates
        ├─ Match → save a categorized transaction
        └─ No match → save the raw SMS for review
```

1. On the iPhone, a personal automation watches incoming Messages. Because bank sender IDs can be alphanumeric and unavailable in the Sender picker, leave Sender blank and filter by message text instead. Use separate triggers for `LKR` and `Rs.` if both formats need to be caught.
2. The automation sends the message content to `POST /api/sms` over HTTPS. It includes an `Authorization` header using the private `SMS_WEBHOOK_SECRET` and a JSON body containing the message.
3. The webhook checks the secret, loads the user's configured bank profiles, then compares the SMS against each profile's credit and debit templates.
4. For a match, the webhook stores the detected bank, transaction type, amount, account, merchant, configured default category, and any date or time fields included in the template.
5. For an unrecognized message, the webhook keeps the original SMS in a `Review` transaction and extracts basic amount, merchant, date, time, and card-ending details when those values can be recognized. The UI shows a concise summary and keeps the full SMS collapsed for reference. Card endings are stored as the last four digits only. Duplicate messages are ignored using a message fingerprint.

The webhook accepts this request shape:

```http
POST /api/sms
Authorization: Bearer <SMS_WEBHOOK_SECRET>
Content-Type: application/json
```

```json
{
  "message": "Purchase at Sample Shop for LKR 1,250.00 on 2026-12-24 10:35 has been authorised"
}
```

Do not put the real webhook secret in this README, source code, screenshots, issue reports, or a shared Shortcut. The Shortcut contains the bearer secret, so keep it private and do not share it publicly.

## Technology

- **Web App:** Next.js App Router, React, Tailwind CSS
- **Database And Authentication:** Supabase PostgreSQL and Supabase Auth
- **SMS Ingestion:** iOS Shortcuts personal automation and a Next.js Route Handler
- **Hosting:** Vercel
- **Source Control:** GitHub

## Local Development

### Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project with the Lumo Money tables configured

### Setup

1. Clone the repository and install packages:

   ```bash
   git clone https://github.com/sadeesaw/lumo-money.git
   cd lumo-money
   npm install
   ```

2. Create `.env.local` in the project root and add your own Supabase project values and webhook secret:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-secret-key
   SMS_WEBHOOK_SECRET=your-long-random-webhook-secret
   ```

   Keep `.env.local` private. Environment files are excluded from Git by `.gitignore`. Never use the service-role key as a `NEXT_PUBLIC_` variable.

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

### Available Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production build locally |
| `npm run lint` | Run ESLint |

## Supabase And Deployment

The app expects `banks`, `categories`, `rules`, and `transactions` tables in Supabase. The schema is currently managed in the Supabase project; a version-controlled migration for provisioning a fresh database has not been added yet. Each table includes a `user_id`; the current personal-use version stores records under the `default` user ID. The browser uses the Supabase publishable key for authentication. Server routes use the Supabase secret key for database operations.

For Vercel, configure the same five environment variables from `.env.local` in the project settings, then deploy the `main` branch. GitHub pushes to `main` trigger Vercel deployments.

The health endpoint can be used to check the production database connection:

```text
https://lumo-money.vercel.app/api/health
```

It returns connection status and a category count; it does not return credentials.

## Current Scope And Next Steps

This is an early, single-user version. Automatic SMS capture is iPhone-only and uses an iOS Shortcuts personal automation; Android SMS automation is not available. The web app can still be used from other devices for manual entries and transaction review. It does not yet provide multi-user data isolation, a shared bank-template library, or Google sign-in. The iPhone must be powered on and connected when a matching message arrives. SMS formats vary by bank and may change, so templates should be tested against real examples before relying on automatic categorization. Card suffixes can be captured, but named card aliases are not configurable yet. If a date is absent from an SMS, it must be entered manually.

## Privacy And Security Notes

- Bank SMS content is sent to the app's webhook and stored in Supabase, including the full raw text for review and troubleshooting.
- The SMS webhook is protected by a bearer secret. Keep that secret only in local environment settings, Vercel environment variables, and your private Shortcut.
- The Supabase service-role key is server-only and must never be exposed in browser code or committed to Git.
- The current schema and API use a shared `default` user ID. This is suitable only for the current personal-use setup and must be replaced with per-user authorization and row-level security before multi-user launch.

## License

No license has been added yet. All rights are reserved unless a license is added to this repository.
