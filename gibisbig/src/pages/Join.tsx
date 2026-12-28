import { useEffect, useRef, useState } from 'react';
import { DAYS, listOf, PUBLIC_SKILLS, SKILLS } from '../../shared/config.ts';
import { api, DEMO } from '../api.ts';
import { AreaSelect } from '../AreaMap.tsx';
import { Icon } from '../icons.tsx';
import { Loading, Picks, places, PrivacyLink, shortState, squarePhoto, useAction, useApp, WhatsApp } from '../ui.tsx';

interface Mine { state: string; area: string; skills: string; days: string; about: string; status: 'applied' | 'vetted' | 'trained' | 'declined'; note: string | null; show: number; photo: string | null; photo_ok: number; passed: number; questions: number; ahead: number | null; place: 'in' | 'waiting' | null }
type Drive = { crewLeft: number; earlyLeft: number; open: boolean; shown: number };

/** Where workers apply for the founding crew, and later see how far they have come. */
export function Join() {
  const app = useApp(); const { user, settings: { recruit } } = app; const [act, busy] = useAction();
  const [mine, setMine] = useState<Mine | null | undefined>(user ? undefined : null), [left, setLeft] = useState<number | null>(null), [edit, setEdit] = useState(false), [leave, setLeave] = useState(false), [failed, setFailed] = useState('');
  const count = () => api<Drive>('drive').then((d) => setLeft(d.crewLeft), () => {});
  // Someone who signs in by sending the form is looked up and saved at the same time. What was saved wins.
  const sent = useRef('');
  const load = () => { setFailed(''); if (!user) { setMine(null); return; } api('myCrew').then((r) => { if (sent.current !== user.id) setMine(r.mine); }, (e) => setFailed(e.message)); };
  useEffect(() => { void count(); }, []);
  useEffect(load, [user?.id]);
  const saved = (m: Mine) => { setMine(m); setEdit(false); void count(); scrollTo(0, 0); };
  const top = (
    <section className="partner-hero">
      <Icon name="people" size={96} />
      <h1>{mine ? 'Your crew application' : `First ${recruit.places.toLocaleString('en-NG')} workers across Nigeria`}</h1>
      {!mine && <p>Join the crew that brings campaigns to the street. We check you, train you, and then you are ready for paid work.</p>}
      {!mine && left != null && recruit.on && <p className="left"><strong>{left ? `${places(left)} open now` : 'No places are open right now'}</strong>{!left && ' You can still join the waiting list.'}</p>}
    </section>
  );
  return (
    <main className="join">
      {top}
      <div className="page">
        {failed || mine === undefined ? <Loading text="Opening your application…" error={failed} retry={load} /> : <>
          {mine && !edit && <Status m={mine} />}
          {mine && !edit && mine.status !== 'declined' && <div className="btns"><button className="btn ghost" onClick={() => setEdit(true)}>Change my answers</button>
            {!leave ? <button className="text" onClick={() => setLeave(true)}>Withdraw</button> : <><span>This gives up your place and deletes your answers and photo.</span><button className="btn small ghost" disabled={busy} onClick={() => act(async () => { await api('leaveCrew'); setLeave(false); setMine(null); void count(); }, 'You have withdrawn.')}>Yes, withdraw</button><button className="text" onClick={() => setLeave(false)}>Keep my place</button></>}</div>}
          {(!mine || edit) && (recruit.on || mine ? <Apply key={mine ? 'old' : 'new'} m={mine ?? null} onSaved={saved} onSend={(id) => { sent.current = id; }} onBack={mine ? () => setEdit(false) : undefined} /> : <><p className="empty">We are not taking applications right now. You can still <a href="#jobs">join jobs on the map</a>.</p><WhatsApp /></>)}
        </>}
      </div>
    </main>
  );
}

function Status({ m }: { m: Mine }) {
  const { user, settings: { recruit } } = useApp(), id = user?.verification?.status, wait = m.place === 'waiting';
  if (m.status === 'declined') return <section className="card"><h2>We could not offer you a place this time</h2>{m.note && <p>{m.note}</p>}<p>You can still <a href="#jobs">look for jobs on the map</a>. If you think this is a mistake, <a href="#support">write to us</a>.</p></section>;
  const vetted = m.status !== 'applied', trained = m.status === 'trained';
  const steps: [boolean, string, React.ReactNode][] = [
    [true, 'You applied', `${m.area}, ${shortState(m.state)}`],
    [vetted, 'We check you', vetted ? 'Our team has checked your ID and face.' : wait ? 'This starts once you have a place.' : id === 'approved' ? 'Your ID is accepted. Our team is going through your application.' : id === 'pending' ? 'We are checking your ID.' : <>Send your ID and a photo of your face, so we can check you. <a className="btn small" href="#account">Send my ID</a></>],
    [trained, 'You get trained online', trained ? 'You have finished your training.' : <>
      {wait ? 'A 2-minute video on your phone, then a few questions. It opens once you have a place.' : m.passed === m.questions ? 'You finished your training. Our team marks you as trained once you are vetted.' : m.passed ? `You have answered ${m.passed} of ${m.questions} questions.` : 'Watch a 2-minute video on your phone, then answer a few questions.'}
      {recruit.training && <p className="lines">{recruit.training}</p>}
      {!wait && m.passed < m.questions && <a className="btn small" href="#training">{m.passed ? 'Carry on' : 'Start the training'}</a>}</>],
    [trained, 'You are ready for work', <>{trained ? 'Welcome to the crew. ' : ''}Turn on job alerts, so you hear when a campaign near you needs people. <a href="#jobs">Set my alerts</a></>],
  ];
  return <>
    {wait && <p className="note"><strong>You are number {m.ahead} on the waiting list.</strong> We tell you here when a place opens.</p>}
    <ol className="path">{steps.map(([done, title, text]) => <li key={title} className={done ? 'done' : undefined}><h3>{title}{done && <span className="sr">, done</span>}</h3><div>{text}</div></li>)}</ol>
    <p className="small">{!m.show ? 'Customers cannot see you on the crew list. To be shown, tap Change my answers.' : m.photo_ok === 2 ? 'We cannot show the photo you sent. Tap Change my answers and add a clear one of your face.' : vetted && m.photo_ok === 1 ? 'Customers can see your first name, photo, area and skills on the crew list.' : 'You agreed to be on the crew list. Customers see you there once you are vetted and we have looked at your photo.'}</p>
  </>;
}

function Apply({ m, onSaved, onSend, onBack }: { m: Mine | null; onSaved: (m: Mine) => void; onSend: (user: string) => void; onBack?: () => void }) {
  const app = useApp(); const [act, busy] = useAction();
  const [at, setAt] = useState<{ state: string; area: string; lat: number; lng: number } | null>(m ? { state: m.state, area: m.area, lat: 0, lng: 0 } : null);
  const [skills, setSkills] = useState(m ? listOf(m.skills) : []), [days, setDays] = useState(m ? listOf(m.days) : []), [about, setAbout] = useState(m?.about ?? ''), [show, setShow] = useState(!!m?.show), [mine, setMine] = useState(skills.includes('exotic')), [photo, setPhoto] = useState(m?.photo ?? '');
  const send = () => {
    const wrong = !at ? 'Choose your state and area.' : !skills.length ? 'Pick at least one job you are available for.' : !days.length ? 'Pick at least one day you are free.' : skills.includes('exotic') && !mine ? 'Tick the box to say that you choose exotic dancing yourself.' : show && !photo ? 'Add a photo, or untick the box about showing you to customers.' : '';
    if (wrong) return app.toast(wrong, true);
    app.signedIn((u) => void act(async () => { onSend(u.id); onSaved((await api('joinCrew', { state: at!.state, area: at!.area, skills, days, about, show, exotic: skills.includes('exotic') && mine, photo: show ? photo : null })).mine); }, m ? 'Your answers are saved.' : 'Your application is in.'));
  };
  return (
    <form className="apply" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <h2>{m ? 'Change your answers' : 'Apply in two minutes'}</h2>
      {!m && <p>Applying is free. You must be 18 or older. Already on GIBISBIG? Use the same phone number and code.</p>}
      {DEMO && <p className="note">This is a preview. Nothing you enter leaves this browser.</p>}
      <h3>Where do you live?</h3>
      <AreaSelect value={at} onPick={setAt} />
      <h3>What jobs are you available for?</h3>
      <p>Pick as many as you like.</p>
      <Picks label="Jobs you are available for" value={skills} onChange={setSkills} options={app.settings.sell.exotic ? SKILLS : PUBLIC_SKILLS} />
      {skills.includes('exotic') && <div className="note"><p>Exotic dancing is for adults, in clubs, halls and hotel event rooms. You stay clothed, guests may not touch or film you, and you can stop at any time. You see these jobs only after we have checked your ID, and it never shows on the public crew list. Untick it whenever you like.</p>
        <label className="check"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /><span>I am 18 or older and I choose this myself. Nobody is pushing me to do it.</span></label></div>}
      {skills.includes('biker') && <p className="small">For bike jobs you need a rider’s licence, insurance, a helmet and your own bike of 200cc or more.</p>}
      <h3>Which days are you free?</h3>
      <Picks label="Days you are free" value={days} onChange={setDays} options={DAYS} />
      <label className="field spaced" htmlFor="ap-about">Anything else we should know? (only our team sees this)<textarea id="ap-about" rows={2} maxLength={200} placeholder="I have worked as an usher and I speak Hausa" value={about} onChange={(e) => setAbout(e.target.value)} /></label>
      <h3>Can customers see you?</h3>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /><span>Yes, show my first name, photo, area and skills on the public crew list once I am vetted. Your phone number and full name stay private, and you can change your mind at any time.</span></label>
      {show && <label className="pick face-pick">{photo ? <img src={photo} alt="Your photo for the crew list" /> : <><Icon name="camera" size={44} />Add a clear, smiling photo of you</>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => setPhoto(await squarePhoto(f))); }} /></label>}
      <PrivacyLink>We use your answers to find you work.</PrivacyLink>
      <div className="btns"><button className="btn" disabled={busy}>{busy ? 'Sending…' : m ? 'Save my answers' : 'Send my application'}</button>{onBack && <button type="button" className="text" onClick={onBack}>Go back</button>}</div>
    </form>
  );
}
