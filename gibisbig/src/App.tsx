import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, DEMO, type Boot, type User } from './api.ts';
import { Icon, Logo, type IconName } from './icons.tsx';
import { AppContext, whatsapp, type AppState } from './ui.tsx';
import { StopEmails } from './Emails.tsx';
import { TAGLINE } from '../shared/config.ts';
import { SignIn } from './SignIn.tsx';
import { Account } from './pages/Account.tsx';
import { Home } from './pages/Home.tsx';
import { Invoice } from './pages/Invoice.tsx';
import { Jobs } from './pages/Jobs.tsx';
import { Packages } from './pages/Packages.tsx';
import { Partner } from './pages/Partner.tsx';
import { Rules } from './pages/Rules.tsx';
import { Shop } from './pages/Shop.tsx';
import { Small } from './pages/Small.tsx';
import { Support } from './pages/Support.tsx';
import { Studio } from './pages/Studio.tsx';
import { Team } from './pages/Team.tsx';

const NAV: [string, string, IconName][] = [['packages', 'Create', 'megaphone'], ['jobs', 'Jobs', 'pin'], ['shop', 'Prints', 'shirt'], ['partner', 'Partner', 'link'], ['account', 'Me', 'user']];
/** The team signs in at /team, which nothing on the public site links to. The preview has no server paths, so it keeps #team. */
const atTeam = () => !DEMO && /^\/team\/?$/.test(location.pathname);
function here() {
  const page = location.hash.slice(1);
  if (DEMO) return page || 'home';
  if (page === 'team' || (!page && atTeam())) { if (location.pathname !== '/team' || page) history.replaceState(null, '', '/team'); return 'team'; }
  if (atTeam()) history.replaceState(null, '', `/#${page}`);
  return page || 'home';
}

export function App() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(here);
  const [note, setNote] = useState<{ text: string; bad?: boolean; id: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [news, setNews] = useState({ jobs: 0, support: 0, team: 0 });
  const next = useRef<((u: User) => void) | null>(null);

  const load = useCallback(() => { setError(''); api<Boot>('boot').then(setBoot, (e) => setError(e.message)); }, []);
  useEffect(() => {
    load();
    try { const ref = new URLSearchParams(location.search).get('ref'); if (ref) localStorage.setItem('gibisbig-ref', ref); } catch { /* storage is optional */ }
    const f = () => { setPage(here()); scrollTo(0, 0); };
    addEventListener('hashchange', f); addEventListener('popstate', f);
    return () => { removeEventListener('hashchange', f); removeEventListener('popstate', f); };
  }, [load]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4500); return () => clearTimeout(t); }, [note]);

  const me = boot?.user?.id;
  useEffect(() => {
    if (!me) { setNews({ jobs: 0, support: 0, team: 0 }); return; }
    const look = () => { if (document.visibilityState === 'visible') api<typeof news>('news').then(setNews, () => {}); };
    look();
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    addEventListener('gibisbig-read', look);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); removeEventListener('gibisbig-read', look); };
  }, [me, page]);

  const app = useMemo<AppState | null>(() => boot && {
    ...boot,
    setUser: (user) => setBoot((b) => b && { ...b, user }),
    setSettings: (settings) => setBoot((b) => b && { ...b, settings }),
    signedIn: (then) => { if (boot.user) then(boot.user); else { next.current = then; setAsking(true); } },
    toast: (text, bad) => setNote({ text, bad, id: Math.random() }),
    go: (p) => { if (p === 'team' && !DEMO) { history.pushState(null, '', '/team'); setPage('team'); scrollTo(0, 0); } else location.hash = p; },
  }, [boot]);

  if (!app) return (
    <main className="wait">
      <Logo size={72} />
      <p>{error || TAGLINE}</p>
      {error && <button className="btn" onClick={load}>Try again</button>}
    </main>
  );
  const wa = whatsapp(app.settings.company.whatsapp);
  const [name, id] = page.startsWith('invoice-') ? ['invoice', page.slice(8)] : page.startsWith('support-') ? ['support', page.slice(8)] : page.startsWith('stop-') ? ['stop', page.slice(5)] : [page, ''];
  const view: Record<string, React.ReactNode> = {
    studio: <Studio />, packages: <Packages />, jobs: <Jobs />, shop: <Shop />, partner: <Partner />, account: <Account key={app.user?.id} />, team: <Team key={app.user?.id} />, rules: <Rules />, small: <Small />, support: <Support id={id} />, stop: <StopEmails key={id} link={id} />, invoice: <Invoice key={id} id={id} />,
  };
  return (
    <AppContext.Provider value={app}>
      {DEMO && <DemoBar app={app} />}
      <header className="top">
        <a className="logo" href="#home"><Logo size={32} />GIBISBIG</a>
        <nav aria-label="Main">
          {NAV.map(([p, label, icon]) => <a key={p} href={`#${p}`} aria-current={name === p || (p === 'packages' && ['studio', 'small'].includes(name)) ? 'page' : undefined}><Icon name={icon} size={26} /><span>{label}</span>{p === 'jobs' && news.jobs > 0 && <b className="badge" aria-label={`${news.jobs} new near you`}>{news.jobs}</b>}{p === 'account' && news.support + news.team > 0 && <b className="badge" aria-label={news.team ? 'Messages waiting' : 'New reply from support'}>{news.support + news.team}</b>}</a>)}
        </nav>
        {!app.user ? <button className="btn small" onClick={() => app.signedIn(() => {})}>Sign up</button> : ['studio', 'small'].includes(name) ? <span /> : <a className="btn small" href="#packages">Build a campaign</a>}
      </header>
      {app.settings.notice && <p className="notice">{app.settings.notice}</p>}
      {view[name] ?? <Home />}
      {!['studio', 'small'].includes(name) && <footer className="foot">
        <p className="logo"><Logo size={36} colour="#ff6a00" />GIBISBIG</p>
        <p className="tagline">{TAGLINE}</p>
        <p><a href="#rules">How it works, and the rules</a></p>
        <p><a href="#support">Help and support</a></p>
        {wa && <p><a href={wa} target="_blank" rel="noreferrer">WhatsApp {app.settings.company.whatsapp}</a></p>}
      </footer>}
      {asking && <SignIn team={name === 'team'} onClose={() => { setAsking(false); next.current = null; }} onDone={(u) => { app.setUser(u); setAsking(false); const f = next.current; next.current = null; f?.(u); }} />}
      <div aria-live="polite">{note && <p key={note.id} className={`toast${note.bad ? ' bad' : ''}`}>{note.text}</p>}</div>
    </AppContext.Provider>
  );
}

function DemoBar({ app }: { app: AppState }) {
  const [people, setPeople] = useState<typeof import('./demo.ts') | null>(null);
  useEffect(() => { void import('./demo.ts').then(setPeople); }, []);
  return (
    <div className="demo">
      <span>Sample data. View as</span>
      {people?.DEMO_PEOPLE.map((p) => (
        <button key={p.key} aria-pressed={app.user?.name === p.name} onClick={() => people.demoSignIn(p.phone).then((r) => { app.setUser(r.user); if (p.key === 'team') app.go('team'); }, (e) => app.toast(e.message, true))}>{p.label}</button>
      ))}
    </div>
  );
}
