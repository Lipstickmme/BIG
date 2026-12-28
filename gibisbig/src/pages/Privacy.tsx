import type { ReactNode } from 'react';
import { useApp, WhatsApp } from '../ui.tsx';

const UPDATED = '28 December 2026';

/** Says what the app really does with people's details. Change it whenever that changes: what is kept in server/db.ts, and who it goes to. */
export function Privacy() {
  const { settings: s, emails } = useApp(), c = s.company, named = c.name && c.name !== 'GIBISBIG';
  const table = (label: string, rows: [string, ReactNode][]) => (
    <dl className="kept" aria-label={label}>{rows.map(([what, why]) => <div key={what}><dt>{what}</dt><dd>{why}</dd></div>)}</dl>
  );
  return (
    <main className="page prose">
      <h1>Privacy</h1>
      <p>This page says what we collect about you, why, who sees it and how long we keep it. We do not sell your details, show you other companies’ adverts or follow you around the internet.</p>
      <p className="small">Last changed on {UPDATED}.</p>

      <h2>Who we are</h2>
      <p>{named ? `GIBISBIG is run by ${c.name}` : 'GIBISBIG runs this app'}{c.address && `, ${c.address}`}. We decide how your details are used, and we follow the Nigeria Data Protection Act 2023.</p>

      <h2>What we collect, and why</h2>
      {table('What we collect, and why', [
        ['Your account', 'Your name, phone number and 5 digit code. The code is scrambled, so our team cannot read it. If you joined with a partner’s link, we note which partner.'],
        ['What you book', 'Your design and any picture you add, the place, date and meeting point, your invoice, how you paid and any refund. If you pay in USDC, also your wallet address and the transaction.'],
        ['Gifts', 'The name you give for the person, your message and, for a full surprise, the phone number you ask us to call. We use that number only to agree the gift. Please give it only if they would not mind.'],
        ['Your ID check', 'The type of ID, its number, a photo of it and a photo of your face. A person on our team compares them to see that it is you and that you are 18 or older. No computer makes that decision.'],
        ['Work', 'Your crew application, training answers, the jobs you join, when you check in, photos you send from a job, and what we owe or paid you. Bank details are only for paying you or sending a refund.'],
        ['Your location', 'Only when you allow it. “Jobs near me” uses it on your phone and does not save it. Job alerts save a rough area. With a job photo we save how far you were from the campaign, not the exact spot.'],
        ['Messages and reviews', 'What you write to our team in the app, and the review you leave after a campaign.'],
        ['Your internet address', 'Used for a short time to stop people from guessing codes or flooding the app.'],
      ])}

      <h2>Why the law allows it</h2>
      <ul>
        <li>We need most of it to do what you asked: run your account, your booking, your job and your payment.</li>
        <li>We ask your permission first for your ID and face photo, your location, phone notifications, and showing you on the public crew list or your review on our home page. You can take that permission back at any time.</li>
        <li>We must keep payment records by law.</li>
        <li>We also have a fair reason to keep the app safe from fraud and misuse.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li><strong>Our team</strong> sees what it needs to check IDs, run campaigns, answer you and pay people. Each time someone opens an ID photo or number, it is written down.</li>
        <li><strong>Customers</strong> see the names of the workers on their campaign, if their ID is checked, and the photos they send. They never see a worker’s phone number, ID or bank details.</li>
        <li><strong>Workers</strong> see the campaign’s name, picture, time and place. They do not see the customer’s phone number.</li>
        <li><strong>Everyone</strong> can see the public crew list, for workers who chose to be on it: first name, photo, area and skills. Reviews and one photo go on our home page only if the customer agrees.</li>
        <li><strong>People you send a gift card to</strong> see the names, message, campaign and photos on it, and so does anyone else who has the link.</li>
        <li><strong>Printers and performers</strong> get only what they need for your order, such as your design and the meeting point.</li>
        <li><strong>Partners</strong> see the name of a campaign they earned from and how many people joined with their link, but not who.</li>
        <li><strong>The police, a court or a regulator</strong>, only when the law says we must.</li>
      </ul>

      <h2>Companies that help us run the app</h2>
      <ul>
        <li>Vercel runs the website and Supabase holds the database. We use their servers in Europe, so your details leave Nigeria. They are encrypted on the way.</li>
        {emails === 'on' && <li>Resend sends our emails, if you add an email address. It is optional, and every email has a link to stop them.</li>}
        <li>OpenStreetMap supplies the street map. When you open a map, it sees your internet address and the part of the map you look at.</li>
        <li>If you turn on job alerts on your phone, they come through Google, Apple or whoever makes your browser.</li>
        {s.solana.address && <li>USDC payments are on the public Solana network. Anyone can see them there, and nobody can delete them.</li>}
        {c.whatsapp && <li>If you write to us on WhatsApp, WhatsApp’s own privacy rules apply there too.</li>}
      </ul>

      <h2>How long we keep it</h2>
      {table('How long we keep it', [
        ['ID photo and full ID number', 'Deleted as soon as the check is done.'],
        ['Last four digits of your ID and your face photo', 'For as long as you have an account, or until you ask us to delete them. Without them we cannot give you ID checked work.'],
        ['Orders, invoices and payments', 'Six years, for our company records.'],
        ['Your account, applications, photos and messages', 'For as long as you have an account, or until you ask us to delete them.'],
        ['Staying signed in', '30 days.'],
      ])}

      <h2>On your phone or computer</h2>
      <p>We use one cookie, to keep you signed in. We also keep your design, the last prices, tips you have seen and a partner’s code on your device, so the app works well. We have no advertising or tracking cookies, so there is nothing to accept or refuse.</p>

      <h2>Your rights</h2>
      <ul>
        <li>Ask what we have about you, and get a copy.</li>
        <li>Ask us to correct it, delete it, stop using it or send it to someone else. We may have to keep payment records.</li>
        <li>Take back a permission. You can stop alerts, emails and the public crew list yourself in the app. For anything else, tell us.</li>
        <li>Complain to the <a href="https://ndpc.gov.ng" target="_blank" rel="noreferrer">Nigeria Data Protection Commission</a> if you are not happy with what we do.</li>
      </ul>
      <p>We reply within 30 days, and it is free. We may ask you to show that the account is yours.</p>

      <h2>Only for adults</h2>
      <p>GIBISBIG accounts are for people aged 18 or older. If you think a child has an account or is in a photo here, tell us and we will remove it.</p>

      <h2>If something goes wrong</h2>
      <p>We protect your details with encryption and limits on who can open them, but no app is perfectly safe. If a leak puts you at risk, we tell you and the Commission quickly.</p>

      <h2>Ask us about your details</h2>
      <p>{[c.email, c.phone].filter(Boolean).join(' or ')}{(c.email || c.phone) && '. You can also '}{c.email || c.phone ? <a href="#support">write to us in the app</a> : <a href="#support">Write to us in the app</a>}.</p>
      <WhatsApp />
      <p className="small">If we change this page in a way that matters to you, we say so in the app first.</p>
    </main>
  );
}
