import { useEffect, useRef, useState } from 'react';
import { VIDEO } from '../../shared/training.ts';
import { api } from '../api.ts';
import { Icon } from '../icons.tsx';
import { Loading, useAction, useApp } from '../ui.tsx';

interface Question { id: string; question: string; answers: string[]; done: boolean }
interface Course { watched: boolean; questions: Question[] }

/** The online training: one short video, then a few questions. The team still decides who counts as trained. */
export function Training() {
  const app = useApp(); const { user } = app; const [act, busy] = useAction();
  const [course, setCourse] = useState<Course | null>(null), [wrong, setWrong] = useState(-1), [failed, setFailed] = useState(''), [broken, setBroken] = useState(false), [ended, setEnded] = useState(false);
  const seen = useRef(0), quiz = useRef<HTMLElement>(null);
  const load = () => { setFailed(''); if (user) api<Course>('training').then(setCourse, (e) => setFailed(e.message)); };
  useEffect(load, [user?.id]);
  if (!user) return <main className="page center"><Icon name="star" size={96} /><h1>Online training</h1><p>Sign in to watch the video and answer the questions.</p><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in</button></main>;
  if (!course) return <main className="page"><h1>Online training</h1><Loading text="Opening your training…" error={failed} retry={load} />{failed && <p><a href="#join">Go to my crew application</a></p>}</main>;
  const { watched, questions } = course, n = questions.findIndex((q) => !q.done), q = questions[n], done = questions.filter((x) => x.done).length;
  const show = () => setTimeout(() => { quiz.current?.focus({ preventScroll: true }); quiz.current?.scrollIntoView(); }, 60);
  const finish = () => act(async () => { await api('watchedTraining'); setCourse((c) => c && { ...c, watched: true }); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); show(); });
  const pick = (answer: number) => act(async () => {
    const { right } = await api('answerTraining', { id: q.id, answer });
    if (!right) { setWrong(answer); return; }
    setWrong(-1); setCourse({ watched, questions: questions.map((x) => (x.id === q.id ? { ...x, done: true } : x)) });
    app.toast('That is right!'); show();
  });
  return (
    <main className="page training">
      <h1>Online training</h1>
      <p>{q ? `Watch this ${VIDEO.length} video, then answer ${questions.length} short questions.` : 'You can watch the video again at any time.'}</p>
      <div className="course">
        <div>
          <video className="lesson-video" controls playsInline preload="none" controlsList="nodownload" poster={import.meta.env.BASE_URL + VIDEO.picture} src={import.meta.env.BASE_URL + VIDEO.file} aria-label="Training video"
            onTimeUpdate={(e) => { const v = e.currentTarget; if (!v.seeking && v.currentTime < seen.current + 2) seen.current = Math.max(seen.current, v.currentTime); }}
            onSeeking={(e) => { const v = e.currentTarget; if (!watched && v.currentTime > seen.current + 1) v.currentTime = seen.current; }}
            onEnded={() => { setEnded(true); if (!watched) void finish(); }} onError={() => setBroken(true)} />
          <p className="small">It uses about {VIDEO.size} of data. The words are on the screen too, so you can watch without sound.</p>
          {broken && !watched && <p className="note"><strong>The video did not open.</strong> Check your connection and open this page again, or read the words below instead.</p>}
          <details className="words" open={broken || undefined}><summary>Read the words of the video</summary>{VIDEO.words.map(([title, text]) => <p key={title}><strong>{title}.</strong> {text}</p>)}
            {broken && !watched && <button type="button" className="btn small" disabled={busy} onClick={finish}>I have read it all</button>}</details>
        </div>
        <section className="card quiz" tabIndex={-1} ref={quiz} aria-label="Questions">
          {!q ? <><h2>You finished your training</h2><p>Our team looks at your application next and marks you as trained.</p><a className="btn" href="#join">See my application</a></>
            : !watched ? <><h2>Questions</h2>{ended ? <button type="button" className="btn" disabled={busy} onClick={finish}>Open the questions</button> : <p>They open when you have watched the video to the end.</p>}</>
            : <><p>Question {n + 1} of {questions.length}<progress className="bar" value={done} max={questions.length} aria-hidden="true" /></p><h2>{q.question}</h2>
              <div className="answers">{q.answers.map((a, i) => <button type="button" key={`${q.id}${i}`} className="btn ghost" disabled={busy || wrong === i} onClick={() => pick(i)}>{a}</button>)}</div>
              <p role="status">{wrong >= 0 && <strong>Not quite. Try another answer, or watch that part again.</strong>}</p></>}
        </section>
      </div>
    </main>
  );
}
