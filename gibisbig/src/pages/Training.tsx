import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Icon } from '../icons.tsx';
import { Loading, useAction, useApp } from '../ui.tsx';

interface Lesson { id: string; title: string; text: string; question: string; answers: string[]; done: boolean }

/** The online training: short lessons, each with one question. The team still decides who counts as trained. */
export function Training() {
  const app = useApp(); const { user } = app; const [act, busy] = useAction();
  const [list, setList] = useState<Lesson[] | null>(null), [open, setOpen] = useState(''), [wrong, setWrong] = useState(-1), [failed, setFailed] = useState('');
  const load = () => { setFailed(''); if (user) api<Lesson[]>('lessons').then((l) => { setList(l); setOpen(l.find((x) => !x.done)?.id ?? ''); }, (e) => setFailed(e.message)); };
  useEffect(load, [user?.id]);
  if (!user) return <main className="page center"><Icon name="star" size={96} /><h1>Online training</h1><p>Sign in to do your lessons.</p><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in</button></main>;
  if (!list) return <main className="page"><h1>Online training</h1><Loading text="Opening your lessons…" error={failed} retry={load} />{failed && <p><a href="#join">Go to my crew application</a></p>}</main>;
  const done = list.filter((l) => l.done).length, all = done === list.length;
  const pick = (l: Lesson, answer: number) => act(async () => {
    const { right } = await api('answerLesson', { id: l.id, answer });
    if (!right) { setWrong(answer); return; }
    const next = list.map((x) => (x.id === l.id ? { ...x, done: true } : x));
    setList(next); setWrong(-1); setOpen(next.find((x) => !x.done)?.id ?? '');
    app.toast('That is right!');
    setTimeout(() => document.querySelector('.lesson.open, .lessons-done')?.scrollIntoView({ block: 'center' }), 60);
  });
  return (
    <main className="page">
      <h1>Online training</h1>
      <p>{list.length ? 'Read each short lesson, then answer one question. You can stop and carry on later.' : 'There are no lessons yet. Please check back soon.'}</p>
      {list.length > 0 && <p role="status"><strong>{done} of {list.length} done</strong><progress className="bar" value={done} max={list.length} aria-hidden="true" /></p>}
      {all && list.length > 0 && <section className="card ok lessons-done"><h2>You finished every lesson</h2><p>Our team looks at your application next and marks you as trained.</p><a className="btn" href="#join">See my application</a></section>}
      <ol className="lessons">{list.map((l, i) => (
        <li key={l.id} className={`card lesson${l.id === open ? ' open' : ''}`}>
          <h2><button type="button" aria-expanded={l.id === open} onClick={() => { setWrong(-1); setOpen(l.id === open ? '' : l.id); }}><span>{i + 1}. {l.title}</span>{l.done && <em>Done</em>}</button></h2>
          {l.id === open && <><p className="lines">{l.text}</p>{l.done ? <p className="small">You have answered this one.</p> : <><h3>{l.question}</h3>
            <div className="answers">{l.answers.map((a, n) => <button type="button" key={n} className="btn ghost" disabled={busy || wrong === n} onClick={() => pick(l, n)}>{a}</button>)}</div>
            <p role="status">{wrong >= 0 && <strong>Not quite. Read the lesson again and try another answer.</strong>}</p></>}</>}
        </li>))}</ol>
    </main>
  );
}
