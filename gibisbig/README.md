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
3. Add the variables in `.env.example`.
4. Open the site, sign up with your admin number and setup key, then open **Team desk**.
5. Fill in your bank account and check every price tagged **confirm**. Until the bank account is set, invoices tell
   customers not to send money.

## How it fits together

| Part | Where |
| --- | --- |
| Prices, rates, election dates, accepted IDs | `shared/config.ts` |
| Quotes and booking rules, used by both browser and server | `shared/pricing.ts` |
| Every server operation | `server/app.ts` |
| The simulator | `src/scene.ts` |
| Animated icons | `src/icons.tsx` |

Money: the customer pays the invoice, the team confirms it, and only then do workers see the job. When the campaign is
finished, people who came are owed their pay, empty places become a refund, and the referring partner is owed 40% of the
profit. The team makes each bank transfer by hand and records it.

Profit is the service fee on people who worked, plus the print price less its cost. Delivery is treated as a cost.

## Not built yet

- **SMS check of phone numbers.** Sign-in is phone and 5 digit code, as asked, so nobody proves they own the number.
  Wrong codes lock a number for 15 minutes. A one-time SMS at sign-up needs an SMS provider.
- **Automatic face matching.** A team member compares the face photo with the ID by eye.
- **Code reset.** Someone who forgets their code needs the team's help.
- **Automatic payment matching and payouts.** These need a licensed payment partner.

Map boundaries: [geoBoundaries](https://www.geoboundaries.org) (CC BY 4.0). Street map: OpenStreetMap contributors.
People and street pictures were generated with Higgsfield and show nobody real.
