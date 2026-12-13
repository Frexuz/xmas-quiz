import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { gameById, isFinalQuestion, type GameOption } from '../../../shared/games';
import type { PublicPlayer, PublicState } from '../../../shared/protocol';
import { Avatar, burst } from '../fx';
import { useServerClock } from '../net';
import { sfx } from '../sound';
import { cx } from '../util';
import { Leaderboard } from './Leaderboard';

export const SUSPENSE_MS = 1100;

export function wordSize(text: string, max = 10) {
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length));
  return Math.min(max, 70 / Math.max(4, longest));
}

export function QuestionScreen({ s }: { s: PublicState }) {
  const game = gameById(s.gameId)!;
  const q = s.q!;
  const isQ = s.phase === 'question';
  const now = useServerClock(isQ);
  const preroll = isQ && now < q.startsAt;
  // swap screens slightly early so the word lands exactly when answers open
  const showPre = isQ && now < q.startsAt - 260;
  const total = q.deadline - q.startsAt;
  const remaining = Math.max(0, Math.min(total, q.deadline - now));
  const secs = Math.ceil(remaining / 1000);
  const prerollN = Math.ceil((q.startsAt - now) / 1000);

  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (s.phase !== 'reveal') {
      setRevealed(false);
      return;
    }
    sfx.drumroll(SUSPENSE_MS - 100);
    const t = setTimeout(() => {
      setRevealed(true);
      sfx.reveal();
      const anyRight = Object.values(s.reveal?.deltas ?? {}).some((d) => d > 0);
      if (anyRight) burst(0.6);
    }, SUSPENSE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, q.qid]);

  // countdown sounds
  const lastSec = useRef<number | null>(null);
  const lastPre = useRef<number | null>(null);
  useEffect(() => {
    if (!isQ) return;
    if (preroll) {
      if (prerollN !== lastPre.current && prerollN > 0 && prerollN <= 3) sfx.countdown(prerollN);
      lastPre.current = prerollN;
      return;
    }
    if (lastPre.current !== null && lastPre.current > 0) {
      sfx.go();
      lastPre.current = 0;
    }
    if (secs !== lastSec.current && secs > 0 && secs <= 5) sfx.tick(secs <= 3);
    lastSec.current = secs;
  }, [isQ, preroll, prerollN, secs]);

  const connected = s.players.filter((p) => p.connected || q.answered.includes(p.id));
  const answered = new Set(q.answered);
  const rv = s.reveal;
  const correct = rv?.correct ?? 0;
  const pickers = (i: number) => (rv ? s.players.filter((p) => rv.picks[p.id] === i) : []);
  const rightCount = rv ? Object.values(rv.picks).filter((c) => c === correct).length : 0;
  const fastest = rv
    ? s.players
        .filter((p) => rv.picks[p.id] === correct)
        .sort((a, b) => (rv.times[a.id] ?? 1e9) - (rv.times[b.id] ?? 1e9))[0]
    : undefined;
  const winSkin = game.options[correct].skin;

  return (
    <div className={cx('qs', revealed && 'qs--revealed')}>
      <header className="qs__top">
        <span className="chip chip--game">
          <span>{game.options[0].emoji}</span>
          {game.title}
        </span>
        <span className="qs__count">
          Question <b>{q.index + 1}</b> <span>of {q.total}</span>
        </span>
        <TimerRing remaining={isQ && !preroll ? remaining : s.phase === 'reveal' ? 0 : total} total={total} secs={isQ ? (preroll ? Math.round(total / 1000) : secs) : 0} />
      </header>

      <div className="qs__body">
        <section className="qs__main">
          <AnimatePresence mode="wait">
            {showPre ? (
              <motion.div key="pre" className="preroll" exit={{ opacity: 0, scale: 1.3, filter: 'blur(8px)' }} transition={{ duration: 0.22 }}>
                <motion.p className="preroll__label" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
                  Question {q.index + 1}
                </motion.p>
                <AnimatePresence mode="popLayout">
                  <motion.span
                    key={prerollN}
                    className="preroll__n"
                    initial={{ scale: 2.4, opacity: 0, rotate: -12 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                  >
                    {Math.max(1, prerollN)}
                  </motion.span>
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div key="q" className="qs__content" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div className={cx('qs__hero', q.image && 'qs__hero--pic', revealed && 'is-revealed')}>
                  {q.image && (
                    <motion.figure
                      className={cx('qs__pic', q.imageWide && 'qs__pic--wide')}
                      initial={{ scale: 0.4, opacity: 0, rotate: -14 }}
                      animate={{ scale: 1, opacity: 1, rotate: -3 }}
                      transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.08 }}
                    >
                      <img src={q.image} alt="" />
                    </motion.figure>
                  )}
                  <motion.h1
                    className={cx('qs__word', revealed && `word-skin word-skin--${winSkin}`)}
                    style={{ fontSize: `${wordSize(q.text, q.image ? 7.5 : 10) * (q.image ? 0.75 : 1) * (revealed ? 0.7 : 1)}rem` }}
                    initial={{ scale: 0.3, opacity: 0, y: 60 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 15 }}
                  >
                    {q.text}
                  </motion.h1>
                </div>

                <div className="qs__options">
                  {game.options.map((o, i) => (
                    <OptionCard key={i} o={o} i={i} st={!revealed ? (s.phase === 'reveal' ? 'suspense' : 'idle') : i === correct ? 'win' : 'lose'} pickers={revealed ? pickers(i) : []} />
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  {revealed && rv ? (
                    <motion.div key="note" className="note" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35, type: 'spring', stiffness: 200, damping: 20 }}>
                      <p className="note__text">{rv.note}</p>
                      <p className="note__meta">
                        <span>
                          {rightCount} of {Object.keys(rv.picks).length || connected.length} got it
                        </span>
                        {fastest && (
                          <span>
                            ⚡ Fastest: <b>{fastest.name}</b> ({((rv.times[fastest.id] ?? 0) / 1000).toFixed(1)}s)
                          </span>
                        )}
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div key="locked" className="locked" exit={{ opacity: 0, y: 20 }}>
                      <div className="locked__avatars">
                        {connected.map((p) => (
                          <motion.span key={p.id} className={cx('locked__p', answered.has(p.id) && 'is-in')} animate={answered.has(p.id) ? { scale: [1, 1.35, 1], y: [0, -14, 0] } : {}} transition={{ duration: 0.4 }}>
                            <Avatar p={p} size="sm" />
                          </motion.span>
                        ))}
                      </div>
                      <p className="locked__count">
                        {s.phase === 'reveal' ? (
                          'And the answer is…'
                        ) : (
                          <>
                            <b>{q.answered.length}</b> of {connected.length} locked in
                          </>
                        )}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <AnimatePresence>
          {revealed && (
            <motion.aside className="qs__aside" initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 22, delay: 0.2 }}>
              <Leaderboard players={s.players} asked={s.asked} animateKey={q.qid} max={9} title="Leaderboard" secret={isFinalQuestion(s)} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {isQ && !preroll && (
        <div className={cx('timebar', secs <= 5 && 'is-urgent')}>
          <div className="timebar__fill" style={{ transform: `scaleX(${remaining / total})` }} />
        </div>
      )}
    </div>
  );
}

function OptionCard({ o, i, st, pickers }: { o: GameOption; i: number; st: 'idle' | 'suspense' | 'win' | 'lose'; pickers: PublicPlayer[] }) {
  return (
    <motion.div
      className={cx('opt', `skin-${o.skin}`, `opt--${st}`)}
      initial={{ y: 80, opacity: 0, rotate: i ? 3 : -3 }}
      animate={{
        y: 0,
        opacity: st === 'lose' ? 0.38 : 1,
        rotate: st === 'win' ? 0 : i ? 1.5 : -1.5,
        scale: st === 'win' ? 1.07 : st === 'lose' ? 0.9 : st === 'suspense' ? [1, 1.03, 1] : 1,
      }}
      transition={st === 'suspense' ? { scale: { repeat: Infinity, duration: 0.35 } } : { type: 'spring', stiffness: 260, damping: 18, delay: st === 'idle' ? 0.15 + i * 0.08 : 0 }}
    >
      <span className="opt__emoji">{o.emoji}</span>
      <span className="opt__label">{o.label}</span>
      {st === 'win' && (
        <motion.span className="opt__stamp" initial={{ scale: 3.2, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -10, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
          ✓
        </motion.span>
      )}
      {(st === 'win' || st === 'lose') && (
        <div className="opt__pickers">
          <span className="opt__count">{pickers.length}</span>
          {pickers.slice(0, 9).map((p, k) => (
            <motion.span key={p.id} className="opt__picker" initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ delay: 0.25 + k * 0.05, type: 'spring', stiffness: 500, damping: 15 }}>
              <Avatar p={p} size="sm" />
            </motion.span>
          ))}
          {pickers.length > 9 && <span className="opt__more">+{pickers.length - 9}</span>}
        </div>
      )}
    </motion.div>
  );
}

function TimerRing({ remaining, total, secs }: { remaining: number; total: number; secs: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const k = total ? remaining / total : 0;
  const urgent = secs > 0 && secs <= 5;
  return (
    <div className={cx('ring', urgent && 'is-urgent')} role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} className="ring__track" />
        <circle cx="50" cy="50" r={r} className="ring__fill" strokeDasharray={c} strokeDashoffset={c * (1 - k)} />
      </svg>
      <motion.span key={secs} className="ring__n" initial={urgent ? { scale: 1.6 } : false} animate={{ scale: 1 }}>
        {secs}
      </motion.span>
    </div>
  );
}
