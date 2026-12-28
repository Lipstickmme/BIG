import { useState } from 'react';
import { MAX_QUESTIONS, VIDEO, type Question } from '../../shared/training.ts';
import { api } from '../api.ts';
import { useAction } from '../ui.tsx';

/** Where the team checks the training video and edits the questions. */
export function TeamTraining() {
  const [act, busy] = useAction(); const [list, setList] = useState<Question[] | null>(null), [draft, setDraft] = useState(false);
  const load = () => act(async () => { const r = await api('adminTraining'); setList(r.questions); setDraft(r.draft); });
  const put = (i: number, p: Partial<Question>) => setList(list!.map((q, n) => (n === i ? { ...q, ...p } : q)));
  const move = (i: number, by: number) => { const l = [...list!]; [l[i], l[i + by]] = [l[i + by], l[i]]; setList(l); };
  const save = () => act(async () => { const r = await api('adminSaveTraining', { questions: list }); setList(r.questions); setDraft(false); }, 'Training saved.');
  return (
    <details onToggle={(e) => { if (e.currentTarget.open && !list) void load(); }}><summary>Training video and questions{draft && <em className="tag">draft</em>}</summary>
      <div className="quiz-edit">
        <p>Workers with a place watch this video in the app, then answer the questions. When someone finishes, you see it under First crew and mark them as trained.{draft && ' These questions are our draft: change what you like, then press Save to accept them.'}</p>
        {!list ? <button type="button" className="btn small ghost" disabled={busy} onClick={load}>Open the training</button> : <>
          <video className="lesson-video" controls playsInline preload="none" poster={import.meta.env.BASE_URL + VIDEO.picture} src={import.meta.env.BASE_URL + VIDEO.file} aria-label="Training video" />
          <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
            {list.map((q, i) => <fieldset key={q.id} aria-label={`Question ${i + 1}`}>
              <label className="field full" htmlFor={`q-${q.id}`}>Question {i + 1}<input id={`q-${q.id}`} required maxLength={160} value={q.question} onChange={(e) => put(i, { question: e.target.value })} /></label>
              {q.answers.map((a, n) => <div className="full answer" key={n}><input type="radio" name={`q-r-${q.id}`} aria-label={`Answer ${n + 1} is the right one`} checked={q.right === n} onChange={() => put(i, { right: n })} /><label className="field" htmlFor={`q-a-${q.id}-${n}`}>Answer {n + 1}{q.right === n && ', the right one'}<input id={`q-a-${q.id}-${n}`} required maxLength={120} value={a} onChange={(e) => put(i, { answers: q.answers.map((x, m) => (m === n ? e.target.value : x)) })} /></label></div>)}
              <div className="full btns">{i > 0 && <button type="button" className="text" onClick={() => move(i, -1)}>Move up</button>}{i < list.length - 1 && <button type="button" className="text" onClick={() => move(i, 1)}>Move down</button>}{list.length > 1 && <button type="button" className="text" onClick={() => setList(list.filter((_, n) => n !== i))}>Remove</button>}</div>
            </fieldset>)}
            <div className="btns">{list.length < MAX_QUESTIONS && <button type="button" className="btn small ghost" onClick={() => setList([...list, { id: `n${Date.now().toString(36)}`, question: '', answers: ['', '', ''], right: 0 }])}>Add a question</button>}<button className="btn small" disabled={busy}>Save</button></div>
          </form></>}
      </div>
    </details>
  );
}
