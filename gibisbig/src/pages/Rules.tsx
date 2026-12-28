import { naira } from '../../shared/pricing.ts';
import { useApp, WhatsApp } from '../ui.tsx';

export function Rules() {
  const { settings: s, emails } = useApp();
  return (
    <main className="page prose">
      <h1>How it works, and the rules</h1>
      <p>GIBISBIG supplies the people and the items your campaign needs: verified workers, banners, flags, posters, shirts, music, food and more, on one invoice.</p>
      <h2>If you are hiring</h2>
      <ul>
        <li>You pay the full invoice before the campaign is shown to workers.</li>
        <li>After the campaign you mark who came. Only those workers are paid.</li>
        <li>If a place was empty, or someone did not come, their pay and its {s.serviceFeePercent}% service fee are refunded to you. Prints already made, and food, music, cake, paint and decoration already booked, are not refunded.</li>
        <li>You can add a tip for your crew when you book. It is optional, every worker gets it in full, and we take no fee from it. If a place stays empty, you get that tip back.</li>
        {s.solana.address && <li>USDC is for customers outside Nigeria. You tell us which wallet you pay from before you send, and each payment counts for one invoice only.</li>}
        {s.solana.address && <li>If you pay in USDC, your refund comes back in USDC, at the rate you paid. You tell us which wallet to send it to on your invoice. Workers are still paid in naira.</li>}
        {s.sell.creator && <li>A content creator films your campaign and posts one video on their own TikTok, marked as paid promotion. Nobody can promise views. If they do not come, you get the full price for them back. You must get any approval the advert needs from ARCON before you say yes to posting. TikTok does not allow paid posts for things such as alcohol, gambling, tobacco, medicine and most money products.</li>}
        <li>On the day, workers can send you photos. You see the time, and how far from your area they were taken when the worker shares it.</li>
        <li>Reviews come only from customers with a finished order. We put yours on our home page only if you tick the box.</li>
        <li>Birthday and celebration bookings show on the job map as “Surprise celebration”, without the name or the picture.</li>
        <li>You can gift a campaign. The person you send the card to picks the day, the spot and the words, at least {s.express.on ? `${s.express.hours} hours` : 'a day'} ahead, and no worker sees the job before they do. If it is a full surprise, we call to agree it first.</li>
        <li>If a gift is not welcome, or nobody has picked a day yet, contact us and we cancel it and give the buyer all their money back.</li>
        <li>A gift card shows the names, the message, the campaign and its photos to anyone who has the link. It never shows the price or your phone number.</li>
        <li>With the small business package, you get the full price back if nobody came{s.cover.on && ', apart from the no-show cover'}.</li>
        {s.sell.limo && <li>A limo comes registered and insured, with a licensed driver. Everyone inside sits with a seat belt on while it moves.</li>}
        {s.sell.biker && <li>Bikers have a rider’s licence, insurance, a helmet and a bike of 200cc or more. They do not race or do stunts on public roads. If a group ride needs permission from the police or the state, you arrange it.</li>}
        {s.sell.exotic && <li>Exotic dancers are for adults only. You must be 18 or older with an ID we have checked, and so must every guest. They perform clothed, at a nightclub, an event hall or a hotel event room, and never at a home, on a campus or at an event with children. Nobody may touch, film or photograph them, and nothing else may be asked of them. We stop the booking if a rule is broken.</li>}
        {s.express.on && <li>A campaign that starts within {s.express.hours} hours of booking has a {s.express.percent}% express fee. It is its own line on the invoice.</li>}
        {s.cover.on && <li>Every campaign includes a no-show cover fee of {naira(s.cover.fee)}. If a worker does not come, tell us from your invoice once the campaign has started, and we offer the place to workers nearby. The fee goes to the first standby worker who comes. We cannot promise that someone is free. If nobody comes, you still get that worker’s pay and service fee back, but not the cover fee. If we cancel your campaign, you get everything back.</li>}
        <li>You need the right permits for the place you choose. Many states and local governments charge for outdoor advertising, and loud music often needs permission. Branded vehicles in Lagos need a Mobile Advert Permit from LASAA, which the vehicle’s owner gets.</li>
      </ul>
      <h2>If you are working</h2>
      <ul>
        <li>You must be 18 or older. Jobs are {naira(Math.min(...Object.values(s.rates)))} an hour or more.</li>
        <li>You can join jobs right away, but you are paid only after your ID and face are checked.</li>
        <li>Your ID photo and full ID number are deleted as soon as the check is done. We keep the last four digits and your face photo.</li>
        <li>Applying to the crew is free. We call someone vetted only after our team has checked their ID and face.</li>
        <li>If you agree to be on the public crew list, customers see your first name, photo, area and skills, never your phone number. Untick the box at any time and we take you off and delete that photo.</li>
        <li>Turn on job alerts and we tell you when a campaign is posted within the distance you choose. We keep only your rough area, and you can stop alerts at any time.</li>
        {s.pass.on && <li>Joining jobs and job alerts are always free. The Next Job Pass is optional: it books the next nearby job that needs people to hold, wave or wear, when it is your turn. If none comes within {s.pass.days} days, you get your money back. If you are booked and do not turn up, the pass is used.</li>}
        <li>Some crews wear paint on the face and arms. The job says so before you join, and nobody is painted without agreeing.</li>
        <li>Photos you send from a job go to the customer, and can appear on our home page if the customer agrees. Contact us if you are in one and want it removed.</li>
        {s.sell.creator && <li>Content creators post one public video, after the customer says yes, with TikTok’s “Branded content” label on, and keep it up for at least 30 days. Ask people before you film their faces. You are paid once you share the link, or a week after the campaign if the customer never says yes.</li>}
        {s.sell.exotic && <li>Exotic dancing is only for people who choose it themselves. You see those jobs only if you are 18 or older, your ID is checked and you ticked it in your crew application. It never shows on the public crew list. You can stop and leave at any time, and tell us at once if a customer breaks the rules.</li>}
        <li>If you join a job and do not come, you are not paid and your place goes to someone else.</li>
        <li>If a hirer marks you absent and you were there, contact us before the campaign is closed.</li>
      </ul>
      {emails === 'on' && <><h2>Emails</h2><p>Adding an email address is optional. We use it only for payments, refunds, cancellations, a new time or meeting point for a job you joined, your ID check and changes to your account, and we send it through a service called Resend. Every email has a link to stop them.</p></>}
      <h2>Political campaigns</h2>
      <ul>
        <li>Campaigning must stop 24 hours before polling day. The app will not let you book after that.</li>
        <li>No masquerades or mascots, and no campaigning at places of worship, police stations or public offices.</li>
        <li>Nobody may be paid, pushed or threatened to vote for anyone. Buying votes is a crime. At a political campaign food packs are for your own crew only, and charity food packs and bouncers cannot be booked.</li>
        <li>Charity food drives are paid for by the person who books them. We do not collect donations. No party or candidate can be named on one or use one to ask for votes.</li>
      </ul>
      {(s.company.phone || s.company.email || s.company.whatsapp) && <><h2>Contact us</h2><p>{[s.company.phone, s.company.email].filter(Boolean).join(' or ')}</p><WhatsApp /></>}
      <h2>What we do not allow</h2>
      <p>Hate speech, threats, adult content, anything illegal, and work that puts people in danger. The team can refuse or stop a campaign and refund it.</p>
    </main>
  );
}
