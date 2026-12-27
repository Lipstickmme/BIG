import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { Icon } from '../icons.tsx';
import { Dialog, useAction, useApp, WhatsApp } from '../ui.tsx';

const TOPICS = ['My order or invoice', 'My pay', 'My job', 'My ID check', 'Partner earnings', 'Something else'];
const when = (t: string) => new Date(t).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function Support({ id }: { id: string }) {
  const app = useApp(); const { user } = app; const { company } = app.settings;
  const [list, setList] = useState<any[] | null>(null), [ask, setAsk] = useState(false);
  useEffect(() => { if (user) api('myTickets').then(setList, (e) => app.toast(e.message, true)); }, [user?.id, id]);
  if (!user) return <main className="page center"><Icon name="talk" size={96} /><h1>Help and support</h1><p>Sign in to write to us and see our replies.</p>
    <div className="btns"><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in or join</button><WhatsApp /></div>
    {(company.phone || company.email) && <p className="small">Cannot sign in? Contact {[company.phone, company.email].filter(Boolean).join(' or ')}.</p>}</main>;
  if (id) return <main className="page"><a href="#support">All my messages</a><Chat id={id} /></main>;
  return (
    <main className="page">
      <h1>Help and support</h1>
      <p>Write to us like a chat. We reply here, and you can carry on whenever you like.</p>
      <div className="btns"><button className="btn" onClick={() => setAsk(true)}>Write to us</button><WhatsApp /></div>
      {list && !list.length && <p className="empty spaced">No messages yet.</p>}
      <ul className="rows">{list?.map((t) => <li key={t.id}><div><strong>{t.topic}</strong><span>{when(t.updated_at)}</span><em>{t.for_user ? 'New reply' : t.status === 'closed' ? 'Closed' : 'Open'}</em></div><a className="btn small ghost" href={`#support-${t.id}`}>Open</a></li>)}</ul>
      {ask && <NewTicket onClose={() => setAsk(false)} />}
    </main>
  );
}

export function NewTicket({ onClose, order, about }: { onClose: () => void; order?: string; about?: string }) {
  const app = useApp(); const [act, busy] = useAction();
  const [topic, setTopic] = useState(about ?? TOPICS[0]), [body, setBody] = useState('');
  return (
    <Dialog title="Write to us" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void act(async () => { const { id } = await api('newTicket', { topic, body, order }); onClose(); app.go(`support-${id}`); }, 'Sent. We will reply here.'); }}>
        {about ? <p>About <strong>{about}</strong></p> : <label className="field" htmlFor="s-topic">What is it about?<select id="s-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>}
        <label className="field" htmlFor="s-body">Your message<textarea id="s-body" required rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <button className="btn wide" disabled={busy || !body.trim()}>Send</button>
      </form>
    </Dialog>
  );
}

/** Tells the menu to count unread messages again. */
const read = () => dispatchEvent(new Event('gibisbig-read'));

/** One conversation. It looks for new messages every few seconds while it is on screen, so it feels live. */
export function Chat({ id }: { id: string }) {
  const app = useApp(); const [act, busy] = useAction();
  const [t, setT] = useState<any>(null), [text, setText] = useState(''); const end = useRef<HTMLDivElement>(null);
  const load = () => api('ticket', { id }).then(setT);
  useEffect(() => {
    let live = true; setT(null);
    const look = () => { if (document.visibilityState === 'visible') api('ticket', { id }).then((n) => { if (live) setT(n); }, () => {}); };
    api('ticket', { id }).then((n) => { if (live) { setT(n); read(); } }, (e) => live && app.toast(e.message, true));
    const timer = setInterval(look, 7000);
    return () => { live = false; clearInterval(timer); };
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [t?.messages.length]);
  if (!t) return <p className="empty">Opening the conversation…</p>;
  return (
    <section className="chat">
      <h2>{t.topic}</h2>
      {!t.mine && <p>{t.name}, <a href={`tel:${t.phone}`}>{t.phone}</a>{t.order_id && <> · <a href={`#invoice-${t.order_id}`}>Open the order</a></>}</p>}
      <div className="talk" role="log" aria-label="Messages" tabIndex={0}>{t.messages.map((m: any) => <div key={m.id} className={!!m.from_team === !t.mine ? 'me' : ''}><p>{m.body}</p><small>{!!m.from_team === !t.mine ? 'You' : m.name}, {when(m.created_at)}</small></div>)}<div ref={end} className="end" /></div>
      {t.status === 'closed' && <p className="small">This conversation is closed. Write again to reopen it.</p>}
      <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('reply', { id, body: text }); setText(''); await load(); read(); }); }}>
        <label className="sr" htmlFor="c-text">Message</label><textarea id="c-text" rows={2} maxLength={2000} placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={busy || !text.trim()}>Send</button>
      </form>
      {t.status === 'open' && <button className="text" disabled={busy} onClick={() => act(async () => { await api('closeTicket', { id }); await load(); read(); }, 'Conversation closed.')}>{t.mine ? 'This is solved, close it' : 'Close this conversation'}</button>}
    </section>
  );
}
