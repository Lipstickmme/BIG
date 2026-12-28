import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, DEMO, type Boot, type User } from './api.ts';
import { Icon, Logo, type IconName } from './icons.tsx';
import { Guide, hasGuide } from './Guide.tsx';
import { AppContext, startFresh, stored, type AppState } from './ui.tsx';
import { StopEmails } from './Emails.tsx';
import { DEFAULT_SETTINGS, onDay, TAGLINE, WHAT_IT_IS, withDefaults, type Settings } from '../shared/config.ts';
import { SignIn } from './SignIn.tsx';
import { loadMap } from './AreaMap.tsx';
import { Home } from './pages/Home.tsx';
import { Packages } from './pages/Packages.tsx';

// Home and packages come with the app. Every other page is fetched when it is opened, or while the phone is idle.
const loadStudio = () => import('./pages/Studio.tsx'), loadAccount = () => import('./pages/Account.tsx'), loadJobs = () => import('./pages/Jobs.tsx');
const Studio = lazy(() => loadStudio().then((m) => ({ default: m.Studio }))), Account = lazy(() => loadAccount().then((m) => ({ default: m.Account }))), Jobs = lazy(() => loadJobs().then((m) => ({ default: m.Jobs })));
const Invoice = lazy(() => import('./pages/Invoice.tsx').then((m) => ({ default: m.Invoice }))), Partner = lazy(() => import('./pages/Partner.tsx').then((m) => ({ default: m.Partner }))), Join = lazy(() => import('./pages/Join.tsx').then((m) => ({ default: m.Join }))), Training = lazy(() => import('./pages/Training.tsx').then((m) => ({ default: m.Training }))), Crew = lazy(() => import('./pages/Crew.tsx').then((m) => ({ default: m.Crew }))), Rules = lazy(() => import('./pages/Rules.tsx').then((m) => ({ default: m.Rules }))), Privacy = lazy(() => import('./pages/Privacy.tsx').then((m) => ({ default: m.Privacy })));
const loadGift = () => import('./pages/Gift.tsx'), GiftStart = lazy(() => loadGift().then((m) => ({ default: m.GiftStart }))), GiftOpen = lazy(() => loadGift().then((m) => ({ default: m.GiftOpen })));
const Shop = lazy(() => import('./pages/Shop.tsx').then((m) => ({ default: m.Shop }))), Small = lazy(() => import('./pages/Small.tsx').then((m) => ({ default: m.Small }))), Support = lazy(() => import('./pages/Support.tsx').then((m) => ({ default: m.Support }))), Team = lazy(() => import('./pages/Team.tsx').then((m) => ({ default: m.Team })));
/** Pages that show the same thing to everyone, so they can open on the prices seen last time while the new ones arrive. */
const OPEN = ['packages', 'studio', 'small', 'shop', 'rules', 'privacy', 'gift'];
const lagosDay = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
/** The prices from the last visit. They are only for show: the server always works out the bill itself. */
const lastSettings = () => { const s = DEMO ? null : stored.get<{ settings?: Settings }>('gibisbig-last', {}).settings; return s ? withDefaults(s) : null; };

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
  const [last] = useState(lastSettings), [guide, setGuide] = useState(false);
  const loading = useRef<Promise<Boot> | null>(null);

  const load = useCallback(() => {
    setError('');
    const p = loading.current = api<Boot>('boot').then((b) => {
      stored.set('gibisbig-last', { settings: b.settings });
      // Same prices as last time: keep the same object, so nothing on the page is drawn twice.
      const settings = last && JSON.stringify(withDefaults(b.settings)) === JSON.stringify(last) ? last : b.settings, fresh = { ...b, settings };
      setBoot(fresh);
      return fresh;
    });
    p.catch((e) => { loading.current = null; setError(e.message); if (last) setNote({ text: e.message, bad: true, id: Math.random() }); });
    return p;
  }, []);
  useEffect(() => {
    void load().catch(() => {});
    try { const ref = new URLSearchParams(location.search).get('ref'); if (ref) localStorage.setItem('gibisbig-ref', ref); } catch { /* storage is optional */ }
    const f = () => { setPage(here()); setAsking(false); next.current = null; scrollTo(0, 0); };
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

  useEffect(() => {
    if (!boot) return;
    const t = setTimeout(() => { for (const f of [loadStudio, loadMap, loadJobs, loadAccount]) void f().catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [!boot]);

  const app = useMemo<AppState>(() => ({
    ...(boot ?? { settings: onDay(last ?? DEFAULT_SETTINGS, lagosDay()), user: null, today: lagosDay(), demo: DEMO, emails: 'off' }),
    ready: !!(boot || last),
    setUser: (user) => setBoot((b) => b && { ...b, user }),
    setSettings: (settings) => setBoot((b) => b && { ...b, settings }),
    signedIn: (then) => {
      const go = (u: User | null) => { if (u) then(u); else { next.current = then; setAsking(true); } };
      if (boot) go(boot.user); else (loading.current ?? load()).then((b) => go(b.user), (e) => setNote({ text: e.message, bad: true, id: Math.random() }));
    },
    toast: (text, bad) => setNote({ text, bad, id: Math.random() }),
    go: (p) => { if (p === 'team' && !DEMO) { history.pushState(null, '', '/team'); setPage('team'); scrollTo(0, 0); } else location.hash = p; },
  }), [boot]);

  const wait = (
    <main className="wait">
      <Logo size={72} />
      {error ? <p>{error}</p> : <p className="loading" role="status"><span className="sr">Loading</span></p>}
      {error && <button className="btn" onClick={() => void load().catch(() => {})}>Try again</button>}
    </main>
  );
  const wa = app.settings.company.whatsapp;
  const [name, id] = page.startsWith('invoice-') ? ['invoice', page.slice(8)] : page.startsWith('support-') ? ['support', page.slice(8)] : page.startsWith('gift-') ? ['opened', page.slice(5)] : page.startsWith('stop-') ? ['stop', page.slice(5)] : [page, ''];
  const view: Record<string, React.ReactNode> = {
    studio: <Studio />, packages: <Packages />, jobs: <Jobs />, shop: <Shop />, partner: <Partner />, account: <Account key={app.user?.id} />, team: <Team key={app.user?.id} />, rules: <Rules />, privacy: <Privacy />, join: <Join />, crew: <Crew />, training: <Training />, small: <Small />, gift: <GiftStart />, opened: <GiftOpen key={id} id={id} />, support: <Support id={id} />, stop: <StopEmails key={id} link={id} />, invoice: <Invoice key={id} id={id} />,
  };
  // Home shows its top half without waiting for anything.
  const can = !view[name] || (OPEN.includes(name) ? app.ready : !!boot);
  return (
    <AppContext.Provider value={app}>
      {DEMO && <DemoBar app={app} />}
      <header className="top">
        <a className="logo" href="#home"><Logo size={32} /><span>GIBISBIG{!view[name] && <small>{WHAT_IT_IS}</small>}</span></a>
        <nav aria-label="Main">
          {NAV.map(([p, label, icon]) => <a key={p} href={`#${p}`} aria-current={name === p || (p === 'packages' && ['studio', 'small', 'gift'].includes(name)) ? 'page' : undefined}><Icon name={icon} size={26} /><span>{label}</span>{p === 'jobs' && news.jobs > 0 && <b className="badge" aria-label={`${news.jobs} new near you`}>{news.jobs}</b>}{p === 'account' && news.support + news.team > 0 && <b className="badge" aria-label={news.team ? 'Messages waiting' : 'New reply from support'}>{news.support + news.team}</b>}</a>)}
        </nav>
        <button className="help" aria-label="Show me how this page works" hidden={!!view[name] && !hasGuide(name)} onClick={() => setGuide(true)}>?</button>
        {!app.user && !boot && !error ? <span className="sign-wait" /> : !app.user ? <button className="btn small" onClick={() => app.signedIn(() => {})}>Sign up</button> : ['studio', 'small'].includes(name) ? <span /> : <a className="btn small" href="#studio" onClick={startFresh}><span>Build<span className={view[name] ? undefined : 'roomy'}> a campaign</span></span></a>}
      </header>
      {app.settings.notice && <p className="notice">{app.settings.notice}</p>}
      {can ? <Suspense fallback={wait}>{view[name] ?? <Home wait={wait} />}</Suspense> : wait}
      <Guide key={name} page={view[name] ? name : 'home'} ready={can && app.ready} busy={asking} open={guide} onOpen={setGuide} />
      {!['studio', 'small'].includes(name) && <footer className="foot">
        <p className="logo"><Logo size={36} colour="#ff6a00" />GIBISBIG</p>
        <p>{WHAT_IT_IS}</p>
        <p className="tagline">{TAGLINE}</p>
        <p><a href="#join">Work with us</a></p>
        <p><a href="#crew">Meet the crew</a></p>
        <p><a href="#gift">Gift a campaign</a></p>
        <p><a href="#rules">How it works, and the rules</a></p>
        <p><a href="#privacy">Privacy</a></p>
        <p><a href="#support">Help and support</a></p>
        {wa && <p><a href={wa} target="_blank" rel="noreferrer">Chat with us on WhatsApp</a></p>}
        <p className="small">Built by Underblock Software</p>
      </footer>}
      {asking && <SignIn team={name === 'team'} onClose={() => { setAsking(false); next.current = null; }} onDone={(u) => { app.setUser(u); setAsking(false); const f = next.current; next.current = null; f?.(u); }} />}
      <div aria-live="polite">{note && <p key={note.id} popover="manual" ref={float} className={`toast${note.bad ? ' bad' : ''}`}>{note.text}</p>}</div>
    </AppContext.Provider>
  );
}

/** Puts a message above everything, open dialogs included. Older browsers show it in the page instead. */
const float = (el: HTMLElement | null) => { if (el?.showPopover && !el.matches(':popover-open')) el.showPopover(); };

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
