import { naira } from '../../shared/pricing.ts';
import { useApp } from '../ui.tsx';

export function Rules() {
  const { settings: s } = useApp();
  return (
    <main className="page prose">
      <h1>How it works, and the rules</h1>
      <p>GIBISBIG supplies the people and the items your campaign needs: verified workers, banners, flags, posters, shirts and more, on one invoice.</p>
      <h2>If you are hiring</h2>
      <ul>
        <li>You pay the full invoice before the campaign is shown to workers.</li>
        <li>After the campaign you mark who came. Only those workers are paid.</li>
        <li>If a place was empty, or someone did not come, their pay and its {s.serviceFeePercent}% service fee are refunded to you. Prints already made are not refunded.</li>
        <li>With the small business package, you get the full price back if nobody came{s.cover.on && ', apart from the no-show cover'}.</li>
        {s.cover.on && <li>Every campaign includes a no-show cover fee of {naira(s.cover.fee)}. If a worker does not come, tell us from your invoice once the campaign has started, and we offer the place to workers nearby. The fee goes to the first standby worker who comes. We cannot promise that someone is free. If nobody comes, you still get that worker’s pay and service fee back, but not the cover fee. If we cancel your campaign, you get everything back.</li>}
        <li>You need the right permits for the place you choose. Many states and local governments charge for outdoor advertising.</li>
      </ul>
      <h2>If you are working</h2>
      <ul>
        <li>You must be 18 or older. Jobs are {naira(s.rates.hold)} an hour or more.</li>
        <li>You can join jobs right away, but you are paid only after your international ID and face are checked.</li>
        <li>Your ID photo and full ID number are deleted as soon as the check is done. We keep the last four digits and your face photo.</li>
        <li>Turn on job alerts and we tell you when a campaign is posted within the distance you choose. We keep only your rough area, and you can stop alerts at any time.</li>
        {s.pass.on && <li>Joining jobs and job alerts are always free. The Next Job Pass is optional: it books the next nearby job that needs people to hold, wave or wear, when it is your turn. If none comes within {s.pass.days} days, you get your money back. If you are booked and do not turn up, the pass is used.</li>}
        <li>If you join a job and do not come, you are not paid and your place goes to someone else.</li>
        <li>If a hirer marks you absent and you were there, contact us before the campaign is closed.</li>
      </ul>
      <h2>Political campaigns</h2>
      <ul>
        <li>Campaigning must stop 24 hours before polling day. The app will not let you book after that.</li>
        <li>No masquerades or mascots, and no campaigning at places of worship, police stations or public offices.</li>
        <li>Nobody may be paid, pushed or threatened to vote for anyone. Buying votes is a crime.</li>
      </ul>
      {(s.company.phone || s.company.email) && <><h2>Contact us</h2><p>{[s.company.phone, s.company.email].filter(Boolean).join(' or ')}</p></>}
      <h2>What we do not allow</h2>
      <p>Hate speech, threats, adult content, anything illegal, and work that puts people in danger. The team can refuse or stop a campaign and refund it.</p>
    </main>
  );
}
