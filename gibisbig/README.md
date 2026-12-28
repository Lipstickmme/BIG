# GIBISBIG

Hire verified people to hold your banner, wave your flag, wear your shirt, dance or talk to customers, and see the
campaign on a real street before you pay. Mobile first, works on laptops.

## Run it

```bash
cd gibisbig
npm install
npm run dev          # http://localhost:5173, with a local database in data/
npm test             # the rules, on a local Postgres. DB=sqlite and TEST_DATABASE_URL=… run them on others
npm run build:demo   # a preview with sample people and jobs that needs no server
```

To open a team account locally, copy `.env.example` to `.env`, set `ADMIN_PHONES` and `ADMIN_SETUP_KEY`, then sign up
with that number.

## Put it online (Vercel)

1. In [Supabase](https://supabase.com/dashboard), make a **new** project for GIBISBIG and keep its database password.
2. Press **Connect** at the top of the project and copy the **Transaction pooler** address (port 6543). Put the
   database password in place of `[YOUR-PASSWORD]`. If the password has symbols, make one with only letters and numbers.
   The app makes its own tables on the first visit, so there is nothing else to set up in Supabase, and it does not use the
   Supabase API keys. Row level security is on for every table, so those keys cannot read the data either.
3. In Vercel, add a **new** project from this repository with **Root Directory** set to `gibisbig`. Under Settings,
   Environment Variables, add these and tick Production:

   | Name | Value |
   | --- | --- |
   | `APP_SECRET` | A random text of 32 characters or more, for example from `openssl rand -hex 32`. Never change it later: every code would stop working. |
   | `DATABASE_URL` | The address from step 2. Not needed if you connected Supabase through Vercel's Storage tab, which adds `POSTGRES_URL` by itself. |
   | `ADMIN_PHONES` | Your phone number, such as `08031234567`. Separate several with commas. |
   | `ADMIN_SETUP_KEY` | A long password only you know. It opens the team account, and lets you back in if you forget your code. |

   Optional, for emails: `RESEND_API_KEY`, and `EMAIL_FROM` once your own domain is verified in Resend. See Emails below.

4. Deploy, or redeploy if the project already exists. If something is missing, the site names it.
5. Open the site, sign up with your admin number and setup key, then open **/team**. Nothing public links to that page; the check that you are on the team is on the server.
6. Follow "Before you open" there. Until a bank account or wallet is set, invoices tell customers not to send money.

Prices, pay, fees, bank account, Solana wallet, accepted IDs, election dates and what is on sale are all edited in
**Team desk, Prices and settings**. They are not environment variables, and need no redeploy.

## How it fits together

| Part | Where |
| --- | --- |
| Starting prices and settings, before the team edits them | `shared/config.ts` |
| Quotes and booking rules, used by both browser and server | `shared/pricing.ts` |
| Every server operation | `server/app.ts` |
| Database: Supabase online, a local Postgres in development, SQLite in the preview | `server/postgres.ts`, `server/pglite.ts`, `server/sqlite.ts` |
| Phone notifications | `server/push.ts`, `src/alerts.ts`, `public/sw.js` |
| Emails | `server/mail.ts`, `src/Emails.tsx` |
| Team desk | `src/pages/Team.tsx`, `src/pages/TeamSettings.tsx` |
| Ready-made packages | `shared/packages.ts`, `src/pages/Packages.tsx` |
| The simulator | `src/scene.ts` |
| Animated icons | `src/icons.tsx` |
| Privacy page. Change it whenever what we keep, or who it goes to, changes | `src/pages/Privacy.tsx` |

Money: the customer pays the invoice, the team confirms it, and only then do workers see the job. When the campaign is
finished, people who came are owed their pay, empty places become a refund, and the referring partner is owed 40% of the
profit. The team makes each bank transfer by hand and records it.

Gifts: someone can pay for a campaign for another person's business (#gift). The order has `hold=1`, which keeps it from workers after payment. When the
person picks their own day, they open `#gift-<key>` without an account, choose the day, spot and words once, and that releases it. A full surprise is released
by the team, with "They said yes" in the Team desk, after calling the number the buyer gave. Workers see "Surprise gift" instead of the name. The key is the
only thing protecting the card, so it never shows a price or a phone number.

Sign-up limit: at most 40 new accounts in any 6 hours, about 160 a day. The next people see a message asking them to come back in a
few hours. Existing accounts and team numbers are not affected. The Team desk shows the live count, and the number, hours, message
and a pause box are under Prices and settings, Sign-up limit. How the 40 was worked out, assuming the free plans as of December 2026
and that newcomers get half of each allowance (measured on a laptop, not under load on the live site):

| What runs out | Allowance | One new person | Room for |
| --- | --- | --- | --- |
| Supabase database | 500 MB, half kept for campaigns and pictures | about 0.55 MB while an ID and face photo wait to be checked | 450 waiting ID checks, or 225 a day if the team takes two days |
| Vercel uploads (Fast Origin Transfer) | 10 GB a month | about 0.45 MB | 370 a day |
| Vercel function calls | 1,000,000 a month | about 100 in their first days, mostly the once a minute check for news (an estimate) | 165 a day, the lowest, so it sets the limit |
| Vercel processor time | 4 hours a month | about 0.5 seconds | 480 a day |

About 0.14 MB of each worker, the face photo, is kept for good, so the free database is half full at about 1,700 verified workers.
Paid plans lift most of this: raise the limit after upgrading. The limit is on new accounts, not on visitors. When the database
cannot take more visitors, they are told GIBISBIG is very busy (`overloaded` in `server/app.ts`).

First workers (`crew`): anyone can apply at #join with their state, skills and free days. There are 500 places, of which the team keeps 150 in
reserve (`recruit.reserve`, never sent to visitors), so the first 350 in line have a place and the rest wait (`CREW_LINE` in `server/app.ts` works out the line, so it is never stored). The team moves each person from applied to vetted, which needs
an approved ID, and then to trained. #crew lists vetted people who ticked the box and whose photo the team accepted, and opens to the public once
12 are on it. It never sends phone numbers, full names or ids. Each photo is a 320 dot JPEG of about 25 KB. At 160 new accounts a day (see Sign-up
limit), filling 500 places with new people takes at least four days.

First businesses (`early`): the first 50 see the crew before the list opens. Their first campaign has no no-show cover fee
(`earlyQuote`), and GIBISBIG pays the standby worker itself. The offer can be switched off in the Team desk. Places, the training questions and the
opening number are under Prices and settings.

Online training (`shared/training.ts`): one 2-minute video at #training for people who have a place, then a few questions that open when the video ends.
The starting questions are our draft, and the version saved in the Team desk wins. The team can mark someone as trained only after they have passed every
question. The video is `public/video/training-1.mp4` (4.4 MB, loaded only when someone taps play). To change it, add a file with a new name and update
`VIDEO`, including its words. Keep it small: every full view counts towards Vercel's monthly traffic.

Job alerts: a worker chooses an area and a distance. When the team confirms a campaign's payment, everyone within that
distance gets an alert in the app, and on their phone if they allowed notifications. iPhones only allow this after
GIBISBIG is added to the Home Screen.

The site's main address is https://www.gibisbig.xyz (`SITE` in `shared/config.ts`, repeated in `index.html` and `vercel.json`). The old
vercel.app address sends visitors there.

Emails: optional, through Resend, and only for things that matter. Customers: payment received, order cancelled, refund sent.
Workers: ID accepted or not, paid, job cancelled. Everyone: code, bank account or email changed. The team: a customer says they
paid, a new support conversation. People add their own address under Me; nothing is sent without one. New job alerts are not
emailed, because the free Resend plan allows 100 emails a day. With only `RESEND_API_KEY` set, just the team can try it.

The launch price stamp on the small business package says when its price goes up. The server switches to the new price on
that day in Lagos (`onDay` in `shared/config.ts`). The words, day and new price are in the Team desk.

Small business package: one 3 × 2 ft banner and one person for three rush hours at one price. The price, hours and what the
banner costs to make are in the Team desk. It is for Lagos only at first, because delivery elsewhere costs more than it earns.

Ready-made packages: `shared/packages.ts` holds business opening, product launch, campus, rally, birthday, special occasion
and charity. Each one only fills in the builder, so its price follows the prices in the Team desk. Its card picture is
`public/art/pack_<id>.webp`, redrawn with the customer's name once they have typed it.

Extras: DJ, musicians, bouncers, food, cake, balloons and face paint are bought from other suppliers. One percentage in the
Team desk says what they cost, for the profit figures. Vehicle branding is a print, for the customer's own vehicle;
`VEHICLE_NOTE` in `shared/config.ts` is the wording to change if that changes.

Special campaigns (`SPECIALS` in `shared/config.ts`): cultural troupe, party starter, limo with models, bikers and skaters. The team books
them by hand, like the musicians, and they can be ordered without any crew. A campaign of only these has no no-show cover fee. Prices are
drafts in the Team desk. In Lagos, bikes under 200cc are impounded and helmets are required (Transport Sector Reform Law 2018).

Exotic dancers (role `exotic`): the server refuses a booking unless the customer's ID was accepted with the date of birth checked
(`verifications.adult`), the event is a business event or adult celebration at a club, hall or hotel event room, and the customer ticked that every
guest is an adult. An address or name that mentions a campus, school, children or a place of worship is refused. They are booked without any
other crew. Only workers with an accepted ID who ticked the job in their crew application ever see it (`DANCERS` in `server/app.ts`), there are no
photos, and it never shows on the public crew list. Checks on the venue and the other guests are the customer's word, so the team should call.
IDs accepted before this was recorded have to be sent again for these bookings and jobs.

Express: a campaign that starts within 48 hours of booking pays a percentage more, set in the Team desk. The server's clock decides.

Food and politics: a political campaign can have food packs for its own crew only, no charity food and no bouncers. See
sections 96 and 125 of the Electoral Act 2026. Charity food drives are paid for by whoever books them.

Content creators: they take a place on a campaign like the rest of the crew (role `create`), but have their own price and pay in
the Team desk, no service fee, and no shirt or cap. The customer says when the video may go up (`approvePost`), the creator shares
the TikTok link (`sharePost`), and only then can they be paid, or a week after the campaign if the customer never answers. An empty
place is refunded at the full customer price. Political campaigns cannot book them: TikTok bans paid political posts. ARCON,
Nigeria's advertising regulator, says adverts by content creators need its approval first; the customer confirms they have it.

Rules to check with a lawyer: guarding needs a licence under the Private Guard Companies Act, so bouncers should come from
a licensed company. Branded vehicles in Lagos need a Mobile Advert Permit from LASAA.

Proof: a worker who has checked in can send photos of the crew. The customer sees them on the invoice. After a finished order
the customer can leave a review, and one they agree to share appears on the home page once the team approves it.

Surprise celebrations: workers see only "Surprise celebration" and the area until they join.

No-show cover: every campaign carries a fee that is not refunded (a draft of ₦2,000, set in the Team desk). Once the
campaign has started, the customer or the team can mark someone as not coming. The place is offered to workers nearby, by
alert, and the first standby worker to come is paid the fee on top of the normal pay. If nobody comes, that worker's pay and
service fee are refunded. The fee is refunded only when the team cancels the whole campaign. Have a lawyer check the wording.

Next Job Pass: a worker pays to be booked on the next holding, waving or wearing job near them, first come first served.
Passes can take only part of each job's places, alerts and joining stay free, and a pass that finds nothing in time is
refunded. **It is off until the team turns it on.** Section 71 of the Nigerian Labour Act requires the Minister's consent to
run a fee-charging employment agency, and ILO Convention 181, which Nigeria has ratified, says agencies should not charge
workers. Take legal advice first.

Support: customers and workers write from Help and support, and the team answers in the Team desk. Both sides see new
messages within seconds while the conversation is open, and by phone notification if they allowed it.

USDC on Solana: the customer pays the wallet set in the Team desk at the naira rate set there, then pastes the
transaction signature. The amount, rate and wallet are fixed for 24 hours (`pay_quote`). Customers with a Nigerian phone number
see bank transfer first, others see USDC first, and both can switch. With no bank account saved, USDC is the only way to pay.

Before the payment details show, the customer names the wallet they pay from, or says it is an exchange app (`pay_from`). Every
open invoice asks for its own exact amount, so a payment from an exchange's shared wallet can still be matched. The server then
looks the transaction up on Solana (`server/chain.ts`) and turns it down if it failed, went elsewhere, is older than the invoice's
payment details, came from another wallet or belongs to another invoice. What it cannot settle is flagged in the Team desk
(`pay_check`), and the team always confirms by hand. `SOLANA_RPC_URL` is optional: without it Solana's free public service is
used, which is not meant for heavy use. If it does not answer, the payment waits for "Check again" instead of being refused.

Tips: a customer can add an amount for each worker when booking. It sits apart from pay (`slots.tip`), carries no fee and no
express charge, and is refunded for places that stay empty.

Refunds go back in USDC as the same share of what was sent, to a wallet the customer names on the invoice (`refund_to`).
Workers and partners are still paid in naira by hand, so the team sells USDC first. Central Bank
of Nigeria rules from November 2026 restrict pricing or settling naira bills in dollar stablecoins, so take legal advice
before adding a wallet.

Profit is the service fee on people who worked, plus the print price less its cost. Delivery is treated as a cost. It starts at one price for
one person and one parcel and goes up with each further one (`deliveryPrice` in `shared/pricing.ts`, figures in the Team desk).

## Not built yet

- **SMS check of phone numbers.** Sign-in is phone and 5 digit code, as asked, so nobody proves they own the number.
  Wrong codes lock a number for 15 minutes. A one-time SMS at sign-up needs an SMS provider.
- **Automatic face matching.** A team member compares the face photo with the ID by eye.
- **Job alerts by SMS or WhatsApp.** These need a paid provider. Alerts go to the app and phone notifications for now.
- **Automatic payment matching and payouts.** Matching and paying need a licensed payment partner. Solana payments are also checked by hand.

Map boundaries: [geoBoundaries](https://www.geoboundaries.org) (CC BY 4.0). Street map: OpenStreetMap contributors.
People and street pictures were generated with Higgsfield and show nobody real.

## Keeping it fast

- Phones load the small pictures in `public/art/s/`. After adding or changing a picture in `public/art/`, run
  `python3 scripts/small-art.py` (needs Pillow). Without it, phones will not find a new picture.
- Browsers keep pictures for a week. To replace one sooner, save it under a new name.
- `vercel.json` runs the server in Dublin (`dub1`), beside the Supabase database in eu-west-1. If the database moves, move this too.
- The help tips are in `src/Guide.tsx`. Each one points at a CSS selector, and is left out when nothing matches it.
- The database driver sends one query at a time on each connection (`max_pipeline: 1`). Supabase's pooler can go silent otherwise, and every page then waits forever.
