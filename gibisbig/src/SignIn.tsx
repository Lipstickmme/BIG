import { useState } from 'react';
import { api, type User } from './api.ts';
import { Dialog, PrivacyLink, useAction, useApp, WhatsApp } from './ui.tsx';

export const Pin = ({ id, label, value, onChange, fresh }: { id: string; label: string; value: string; onChange: (v: string) => void; fresh?: boolean }) => (
  <label className="field" htmlFor={id}>{label}
    <input id={id} className="pin" type="password" inputMode="numeric" autoComplete={fresh ? 'new-password' : 'current-password'} maxLength={5} pattern="\d{5}" required placeholder="•••••" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
  </label>
);

/** `team` is for /team only: it offers the setup key, which customers and workers never need. */
export function SignIn({ onClose, onDone, team: desk }: { onClose: () => void; onDone: (u: User) => void; team?: boolean }) {
  const [act, busy] = useAction(); const { company } = useApp().settings;
  const [phone, setPhone] = useState(''), [pin, setPin] = useState(''), [again, setAgain] = useState(''), [name, setName] = useState('');
  const [adult, setAdult] = useState(false), [fresh, setFresh] = useState(false), [key, setKey] = useState(''), [team, setTeam] = useState(false), [lost, setLost] = useState(false), [full, setFull] = useState('');
  const submit = () => act(async () => {
    if (!fresh) {
      const r = await api('signIn', { phone, pin });
      if (r.full) setFull(r.full); else if (r.newAccount) setFresh(true); else onDone(r.user);
      return;
    }
    if (pin !== again) throw new Error('The two codes are not the same.');
    let ref = ''; try { ref = localStorage.getItem('gibisbig-ref') ?? ''; } catch { /* storage is optional */ }
    try { const r = await api('signUp', { phone, pin, name, adult, ref, adminKey: key }); if (r.full) setFull(r.full); else onDone(r.user); }
    catch (e) { if ((e as Error).message.includes('team')) setTeam(true); throw e; }
  });
  if (full) return (
    <Dialog title="Please come back soon" onClose={onClose}>
      <p role="status">{full}</p>
      <p>Already have an account? You can still sign in.</p>
      <WhatsApp className="btn wide" />
      <button type="button" className="text" onClick={() => { setFull(''); setFresh(false); }}>Back to sign in</button>
    </Dialog>
  );
  return (
    <Dialog title={lost ? 'Choose a new code' : fresh ? 'Create your account' : desk ? 'Team login' : 'Sign up or sign in'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <p>{lost ? 'Team members can choose a new code with the team setup key.' : fresh ? 'This number is new here. Add your name and repeat your code.' : 'Just your phone number and a 5 digit code. New here? Choose any code you will remember.'}</p>
        <label className="field" htmlFor="phone">Phone number<input id="phone" type="tel" autoComplete="tel" required placeholder="0803 123 4567" value={phone} onChange={(e) => { setPhone(e.target.value); setFresh(false); }} /></label>
        <Pin id="pin" label="5 digit code" value={pin} onChange={setPin} fresh={fresh} />
        {fresh && <>
          <Pin id="again" label="Repeat your code" value={again} onChange={setAgain} fresh />
          <label className="field" htmlFor="name">Your name<input id="name" autoComplete="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
          {team && <label className="field" htmlFor="key">Team setup key<input id="key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>}
          <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required />I am 18 or older</label>
          <PrivacyLink>We use your name and number to run your account.</PrivacyLink>
        </>}
        {!fresh && <details className="lost"><summary>Forgot your code?</summary>
          <p>{company.phone || company.email ? `Contact GIBISBIG on ${[company.phone, company.email].filter(Boolean).join(' or ')} and we will give you a new one.` : 'Contact GIBISBIG and we will give you a new one.'}</p>
          <WhatsApp className="btn small ghost" />
          {desk && <button type="button" className="text" onClick={() => { setLost(true); setTeam(true); setFresh(true); setPin(''); }}>I have the team setup key</button>}
        </details>}
        <button className="btn wide" disabled={busy}>{busy ? 'One moment…' : lost ? 'Save my new code' : fresh ? 'Create my account' : 'Continue'}</button>
      </form>
    </Dialog>
  );
}
