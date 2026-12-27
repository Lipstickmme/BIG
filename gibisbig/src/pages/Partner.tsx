import { useEffect, useState } from 'react';
import { quoteCampaign, naira } from '../../shared/pricing.ts';
import { api, DEMO } from '../api.ts';
import { Icon } from '../icons.tsx';
import { copy, niceDate, useAction, useApp } from '../ui.tsx';

export function Partner() {
  const app = useApp(); const { settings, user } = app; const [act] = useAction();
  const [data, setData] = useState<{ people: number; earnings: { amount: number; status: string; created_at: string; title: string }[] } | null>(null);
  const [crew, setCrew] = useState(20);
  useEffect(() => { setData(null); if (user) api('partner').then(setData, (e) => app.toast(e.message, true)); }, [user?.id]);
  const q = quoteCampaign({ title: '', kind: 'business', people: crew, banners: 1, bannerW: 10, bannerH: 4, flags: 0, flagSize: 'big', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0, shirts: true, caps: false, bandanas: false, flyerPacks: 0, food: 0, djs: 0, cakes: 0, balloons: 0, saxes: 0, violins: 0, bands: 0, charity: 0, bouncers: 0, creators: 0, cars: 0, supercars: 0, trucks: 0, buses: 0, paint: false, hours: 4, date: '', start: '', area: '', state: 'Lagos', lat: 0, lng: 0, meeting: '' }, settings);
  const link = user && (DEMO ? user.ref_code : `${location.origin}/?ref=${user.ref_code}`);
  const earned = data?.earnings.reduce((a, e) => a + e.amount, 0) ?? 0;
  return (
    <main className="partner">
      <section className="partner-hero">
        <Icon name="megaphone" size={96} />
        <h1>Bring a campaign. Take {settings.referralPercent}% of the profit.</h1>
        <p>Share your link with any business, party, school or association. When they complete a campaign, {settings.referralPercent}% of what GIBISBIG makes on it is yours. It counts on every campaign they complete.</p>
        {link ? <div className="share"><label className="sr" htmlFor="ref">Your partner {DEMO ? 'code' : 'link'}</label><input id="ref" readOnly value={link} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => act(() => copy(link), 'Copied. Go and share it!')}>Copy my {DEMO ? 'code' : 'link'}</button></div>
          : <button className="btn dark" onClick={() => app.signedIn(() => {})}>Get my partner link</button>}
      </section>
      {user && data && <section className="band">
        <div className="nums"><div><strong>{data.people}</strong>{data.people === 1 ? 'person' : 'people'} joined with your link</div><div><strong>{naira(earned)}</strong>earned so far</div><div><strong>{naira(data.earnings.filter((e) => e.status === 'due').reduce((a, e) => a + e.amount, 0))}</strong>on its way to you</div></div>
        {data.earnings.length > 0 && <table className="bill"><tbody>{data.earnings.map((e, i) => <tr key={i}><td>{e.title}<small>{niceDate(e.created_at.slice(0, 10))} · {e.status === 'paid' ? 'paid' : 'to be paid'}</small></td><td>{naira(e.amount)}</td></tr>)}</tbody></table>}
        {!user.account_number && <p className="note">Add your bank details under <a href="#account">Me</a> so we can pay you.</p>}
      </section>}
      <section className="band yellow">
        <h2>What could one campaign be worth?</h2>
        <label className="field" htmlFor="p-crew">A crew of <strong>{crew} people</strong> in printed shirts with one 10 × 4 ft banner, 4 hours in Lagos<input id="p-crew" type="range" min={2} max={200} value={crew} onChange={(e) => setCrew(+e.target.value)} /></label>
        <div className="nums"><div><strong>{naira(q.total)}</strong>the customer pays</div><div><strong>{naira(q.profit)}</strong>GIBISBIG’s estimated profit</div><div className="big"><strong>{naira(q.referral)}</strong>your share</div></div>
        <p className="small">An example at today’s prices, not a promise. Your real share is worked out when the campaign is completed, from the people who actually worked.</p>
      </section>
    </main>
  );
}
