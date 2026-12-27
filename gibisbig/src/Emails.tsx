import { useState } from 'react';
import { api, DEMO } from './api.ts';
import { Icon } from './icons.tsx';
import { useAction, useApp } from './ui.tsx';

/** Hidden until email is set up. While it is being tested, only the team sees it. */
export const canEmail = (app: ReturnType<typeof useApp>) => app.emails === 'on' || (app.emails === 'test' && !!app.user?.is_admin);

/** An optional address for the few things that matter. Signing in stays phone and code. */
export function EmailCard() {
  const app = useApp(), saved = app.user?.email ?? ''; const [act, busy] = useAction(); const [email, setEmail] = useState(saved);
  if (!app.user || !canEmail(app)) return null;
  const save = (v: string, done: string) => act(async () => { app.setUser((await api('saveEmail', { email: v })).user); setEmail(v); }, done);
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void save(email.trim(), DEMO ? 'Saved. The preview does not send emails.' : 'Saved. We have sent you a short email. If it is not there, check spam and the spelling.'); }}>
      <Icon name="mail" size={64} /><h3>Important emails</h3>
      <p>Only payments, refunds, cancellations, your ID check and changes to your account. No adverts.</p>
      <label className="field" htmlFor="e-mail">Email, if you want them<input id="e-mail" type="email" autoComplete="email" required maxLength={120} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <button className="btn wide" disabled={busy || email.trim().toLowerCase() === saved}>{saved ? 'Change my email' : 'Send me important emails'}</button>
      {saved && <button type="button" className="text" disabled={busy} onClick={() => save('', 'Emails are off.')}>Stop emails</button>}
    </form>
  );
}

/** Where the stop link in an email lands. A button, because mail scanners open links by themselves. */
export function StopEmails({ link }: { link: string }) {
  const [act, busy] = useAction(); const [done, setDone] = useState(false); const app = useApp();
  return <main className="page center"><Icon name="mail" size={96} /><h1>{done ? 'Emails are off' : 'Stop GIBISBIG emails?'}</h1>
    {done ? <p>You can turn them on again under Me.</p> : <><p>You will no longer hear by email about payments, refunds or cancellations.</p><button className="btn" disabled={busy} onClick={() => act(async () => { await api('stopEmails', { link }); if (app.user) app.setUser({ ...app.user, email: null }); setDone(true); })}>Stop emails</button></>}</main>;
}
