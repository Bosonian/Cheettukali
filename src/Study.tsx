import { useEffect, useState } from 'react';
import { lessons, puzzle } from './utils/lessons.js';
import { landing, setLanguage, trackEvent } from './utils/analytics.js';
import { openWhatsAppShare } from './utils/share.js';
import { features } from '../shared/features.js';
import { Support } from './components/Support.js';
import './styles/study.css';

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
export function Study() {
  const daily = location.pathname.startsWith('/daily');
  const [{ key, indices }] = useState(() => puzzle(new Date()));
  const order = daily ? indices : lessons.map((_, i) => i);
  const storage = daily ? 'turup_daily_' + key : 'turup_lessons';
  const [answers, setAnswers] = useState<Record<number, number>>(() => {
    try {
      return JSON.parse(read(storage)) || {};
    } catch {
      return {};
    }
  });
  const [step, go] = useState(() =>
    Math.max(
      0,
      order.findIndex((i) => answers[i] === undefined),
    ),
  );
  const [hint, setHint] = useState(false);
  const [ml, toggle] = useState(() => read('turup_region_locale') === 'ml');
  const [started, begin] = useState(false);
  const l = ml ? 1 : 0;
  const i = order[step],
    row = lessons[i],
    chosen = answers[i],
    done = order.every((k) => answers[k] !== undefined);
  const marks = order.map((k) => (answers[k] === lessons[k].answer ? '🟩' : '🟨'));
  const score = marks.filter((m) => m === '🟩').length;
  const result =
    'Turup Daily · ' +
    key +
    ' UTC\n28 Card Challenge\n' +
    marks.join('') +
    '\n' +
    score +
    '/5 · Can you beat me?\nhttps://turup.app/daily/';
  useEffect(() => {
    document.documentElement.lang = ml ? 'ml' : 'en';
    setLanguage(ml ? 'ml' : 'en');
    landing('', false);
  }, [ml]);
  function next(n: number) {
    go(n);
    setHint(false);
  }
  function answer(index: number) {
    if (chosen !== undefined) return;
    if (!started) {
      trackEvent(daily ? 'daily_challenge_started' : 'tutorial_started', { game_type: 'twenty-eight' });
      begin(true);
    }
    const updated = { ...answers, [i]: index };
    setAnswers(updated);
    store(storage, JSON.stringify(updated));
    if (!done && order.every((k) => updated[k] !== undefined) && !read(storage + '_done')) {
      store(storage + '_done', '1');
      trackEvent(daily ? 'daily_challenge_completed' : 'tutorial_completed', { game_type: 'twenty-eight' });
    }
  }
  if (daily ? !features.daily : !features.tutorials) return <a href="/">Turup</a>;
  return (
    <main className="study">
      <header>
        <a href="/">← Turup</a>
        <button
          onClick={() => {
            toggle(!ml);
            trackEvent('language_changed', { selected_language: ml ? 'en' : 'ml' });
          }}
        >
          {ml ? 'English' : 'മലയാളം'}
        </button>
      </header>
      <h1>
        {daily
          ? (ml ? 'ഇന്നത്തെ ചോദ്യം' : 'Daily 28') + ' · ' + key + ' UTC'
          : ml
            ? '28 പഠിക്കാം'
            : 'Learn 28 at the table'}
      </h1>
      <nav>
        {order.map((k, n) => (
          <button key={k} aria-current={n === step ? 'step' : undefined} onClick={() => next(n)}>
            {answers[k] === undefined ? n + 1 : answers[k] === lessons[k].answer ? '✓' : '×'}
          </button>
        ))}
      </nav>
      <section>
        <h2>
          {step + 1}. {row.topic[l]}
        </h2>
        <div className="lesson-deal">
          {row.cards.split(/ +/).map((token, j) => (
            <span key={j} className={/[♥♦]/.test(token) ? 'red' : ''}>
              {token}
            </span>
          ))}
        </div>
        <p>{row.question[l]}</p>
        <div>
          {row.options.map((o, n) => (
            <button
              key={o}
              className={chosen !== undefined && n === row.answer ? 'correct' : chosen === n ? 'wrong' : ''}
              disabled={chosen !== undefined}
              onClick={() => answer(n)}
            >
              {o === '✓' ? (ml ? 'അതെ' : 'Yes') : o === '✗' ? (ml ? 'ഇല്ല' : 'No') : o}
            </button>
          ))}
        </div>
        {chosen === undefined ? (
          <>
            <button className="hint" onClick={() => setHint(!hint)}>
              {ml ? 'സൂചന' : 'Hint'}
            </button>
            {hint && <p>{row.hint[l]}</p>}
          </>
        ) : (
          <>
            <p role="status">
              <strong>
                {chosen === row.answer ? '✓ ' : '✗ '}
                {row.options[row.answer]}
              </strong>{' '}
              · {row.why[l]}
            </p>
            {!daily && (
              <button
                onClick={() => {
                  const copy = { ...answers };
                  delete copy[i];
                  setAnswers(copy);
                  store(storage, JSON.stringify(copy));
                  setHint(false);
                }}
              >
                {ml ? 'വീണ്ടും ശ്രമിക്കുക' : 'Undo & retry'}
              </button>
            )}
            {(!done || step < order.length - 1) && (
              <button
                onClick={() =>
                  next(step < order.length - 1 ? step + 1 : order.findIndex((k) => answers[k] === undefined))
                }
              >
                {ml ? 'അടുത്തത്' : 'Next'} →
              </button>
            )}
          </>
        )}
      </section>
      {done && (
        <section>
          <h2>
            {score}/{order.length} · {ml ? 'പൂർത്തിയായി' : 'Complete'}
          </h2>
          {daily ? (
            <>
              <p>{marks.join('')}</p>
              <button onClick={() => openWhatsAppShare(result)}>WhatsApp</button>
              <button onClick={() => navigator.clipboard?.writeText(result).catch(() => {})}>
                {ml ? 'പകർത്തുക' : 'Copy result'}
              </button>
              <Support />
            </>
          ) : (
            <a href="/daily/">Daily 28 →</a>
          )}
        </section>
      )}
      <footer>
        <a href="/?game=28">{ml ? '28 കളിക്കൂ' : 'Play 28'}</a> ·{' '}
        <a href={ml ? '/games/28-rules-malayalam' : '/games/28-card-game'}>{ml ? 'നിയമങ്ങൾ' : 'Full rules'}</a>{' '}
        · <a href={daily ? '/learn/28/' : '/daily/'}>{daily ? 'Learn 28' : 'Daily 28'}</a>
      </footer>
    </main>
  );
}
