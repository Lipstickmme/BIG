# GIBISBIG

Hire verified people to hold your banner, wave your flag, wear your shirt, dance or talk to customers, and see the
campaign on a real street before you pay. Mobile first, works on laptops.

This folder is a separate app. It shares nothing with the betting platform in the rest of the repository.

## Run it

```bash
cd gibisbig
npm install
npm run dev          # http://localhost:5173, with a local database file in data/
npm test             # money, jobs, sign-in and verification rules
npm run build:demo   # a preview with sample people and jobs that needs no server
```

To open a team account locally, copy `.env.example` to `.env`, set `ADMIN_PHONES` and `ADMIN_SETUP_KEY`, then sign up
with that number.

## Put it online (Vercel)

1. Create a database at [turso.tech](https://turso.tech) and copy its URL and token.
2. In Vercel, add a **new** project from this repository with **Root Directory** set to `gibisbig`.
3. Under Settings, Environment Variables, add these and tick Production:

   | Name | Value |
   | --- | --- |
   | `APP_SECRET` | A random text of 32 characters or more, for example from `openssl rand -hex 32`. Never change it later: every code would stop working. |
   | `TURSO_DATABASE_URL` | The database URL, starting `libsql://` |
   | `TURSO_AUTH_TOKEN` | The database token |
   | `ADMIN_PHONES` | Your phone number, such as `08031234567`. Separate several with commas. |
   | `ADMIN_SETUP_KEY` | A long password only you know. It opens the team account, and lets you back in if you forget your code. |

4. Deploy, or redeploy if the project already exists. If something is missing, the site names it.
5. Open the site, sign up with your admin number and setup key, then open **Team desk**.
6. Follow "Before you open" there. Until a bank account or wallet is set, invoices tell customers not to send money.

Prices, pay, fees, bank account, Solana wallet, accepted IDs, election dates and what is on sale are all edited in
**Team desk, Prices and settings**. They are not environment variables, and need no redeploy.

## How it fits together

| Part | Where |
| --- | --- |
| Starting prices and settings, before the team edits them | `shared/config.ts` |
| Quotes and booking rules, used by both browser and server | `shared/pricing.ts` |
| Every server operation | `server/app.ts` |
| Phone notifications | `server/push.ts`, `src/alerts.ts`, `public/sw.js` |
| Team desk | `src/pages/Team.tsx`, `src/pages/TeamSettings.tsx` |
| The simulator | `src/scene.ts` |
| Animated icons | `src/icons.tsx` |

Money: the customer pays the invoice, the team confirms it, and only then do workers see the job. When the campaign is
finished, people who came are owed their pay, empty places become a refund, and the referring partner is owed 40% of the
profit. The team makes each bank transfer by hand and records it.

Job alerts: a worker chooses an area and a distance. When the team confirms a campaign's payment, everyone within that
distance gets an alert in the app, and on their phone if they allowed notifications. iPhones only allow this after
GIBISBIG is added to the Home Screen.

USDC on Solana: the customer pays the wallet set in the Team desk at the naira rate set there, then pastes the
transaction signature. The team opens it on Solscan to check the amount, coin and wallet before confirming. Central Bank
of Nigeria rules from November 2026 restrict pricing or settling naira bills in dollar stablecoins, so take legal advice
before adding a wallet.

Profit is the service fee on people who worked, plus the print price less its cost. Delivery is treated as a cost.

## Not built yet

- **SMS check of phone numbers.** Sign-in is phone and 5 digit code, as asked, so nobody proves they own the number.
  Wrong codes lock a number for 15 minutes. A one-time SMS at sign-up needs an SMS provider.
- **Automatic face matching.** A team member compares the face photo with the ID by eye.
- **Job alerts by SMS or WhatsApp.** These need a paid provider. Alerts go to the app and phone notifications for now.
- **Automatic payment matching and payouts.** Matching and paying need a licensed payment partner. Solana payments are also checked by hand.

Map boundaries: [geoBoundaries](https://www.geoboundaries.org) (CC BY 4.0). Street map: OpenStreetMap contributors.
People and street pictures were generated with Higgsfield and show nobody real.
