import { useState } from 'react';
import { MAX_LESSONS, type Lesson } from '../../shared/lessons.ts';
import { api } from '../api.ts';
import { useAction } from '../ui.tsx';

/** Where the team edits the online training. */
export function TeamLessons() {
  const [act, busy] = useAction(); const [list, setList] = useState<Lesson[] | null>(null), [draft, setDraft] = useState(false);
  const load = () => act(async () => { const r = await api('adminLessons'); setList(r.lessons); setDraft(r.draft); });
  const put = (i: number, p: Partial<Lesson>) => setList(list!.map((l, n) => (n === i ? { ...l, ...p } : l)));
  const move = (i: number, by: number) => { const l = [...list!]; [l[i], l[i + by]] = [l[i + by], l[i]]; setList(l); };
  const save = () => act(async () => { const r = await api('adminSaveLessons', { lessons: list }); setList(r.lessons); setDraft(false); }, 'Training saved.');
  return (
    <details onToggle={(e) => { if (e.currentTarget.open && !list) void load(); }}><summary>Training lessons{draft && <em className="tag">draft</em>}</summary>
      <div className="lesson-edit">
        <p>Workers with a place read these in the app and answer one question each. When someone finishes, you see it under First crew and mark them as trained.{draft && ' These lessons are our draft: change what you like, then press Save to accept them.'}</p>
        {!list ? <button type="button" className="btn small ghost" disabled={busy} onClick={load}>Open the lessons</button> : <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
          {list.map((l, i) => <fieldset key={l.id} aria-label={`Lesson ${i + 1}`}>
            <label className="field full" htmlFor={`l-t-${l.id}`}>Lesson {i + 1}<input id={`l-t-${l.id}`} required maxLength={80} value={l.title} onChange={(e) => put(i, { title: e.target.value })} /></label>
            <label className="field full" htmlFor={`l-x-${l.id}`}>What it says<textarea id={`l-x-${l.id}`} required rows={7} maxLength={2000} value={l.text} onChange={(e) => put(i, { text: e.target.value })} /></label>
            <label className="field full" htmlFor={`l-q-${l.id}`}>Question<input id={`l-q-${l.id}`} required maxLength={160} value={l.question} onChange={(e) => put(i, { question: e.target.value })} /></label>
            {l.answers.map((a, n) => <div className="full answer" key={n}><input type="radio" name={`l-r-${l.id}`} aria-label={`Answer ${n + 1} is the right one`} checked={l.right === n} onChange={() => put(i, { right: n })} /><label className="field" htmlFor={`l-a-${l.id}-${n}`}>Answer {n + 1}{l.right === n && ', the right one'}<input id={`l-a-${l.id}-${n}`} required maxLength={120} value={a} onChange={(e) => put(i, { answers: l.answers.map((x, m) => (m === n ? e.target.value : x)) })} /></label></div>)}
            <div className="full btns">{i > 0 && <button type="button" className="text" onClick={() => move(i, -1)}>Move up</button>}{i < list.length - 1 && <button type="button" className="text" onClick={() => move(i, 1)}>Move down</button>}<button type="button" className="text" onClick={() => setList(list.filter((_, n) => n !== i))}>Remove</button></div>
          </fieldset>)}
          <div className="btns">{list.length < MAX_LESSONS && <button type="button" className="btn small ghost" onClick={() => setList([...list, { id: `n${Date.now().toString(36)}`, title: '', text: '', question: '', answers: ['', '', ''], right: 0 }])}>Add a lesson</button>}<button className="btn small" disabled={busy}>Save</button></div>
        </form>}
      </div>
    </details>
  );
}
