import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { GAMES, gameById, type GameMeta } from '../../../shared/games';
import type { HostAction, PublicState } from '../../../shared/protocol';
import { Avatar, burst, CountUp, sideCannons } from '../fx';
import { publicBase } from '../net';
import { sfx } from '../sound';
import { cx, fmt, rankPlayers } from '../util';
import { Leaderboard } from './Leaderboard';

type Act = (a: HostAction) => void;

const joinUrl = (code: string) => `${publicBase()}/play/${code}`;
const prettyUrl = (code: string) => joinUrl(code).replace(/^https?:\/\//, '');

function QR({ code, size }: { code: string; size: number }) {
  return (
    <div className="qr">
      <QRCodeSVG value={joinUrl(code)} size={size} level="M" bgColor="#fffaf0" fgColor="#0f2a1b" marginSize={0} />
    </div>
  );
}

// ---------------- Lobby ----------------

export function LobbyScreen({ s, act }: { s: PublicState; act: Act }) {
  const players = s.players;
  return (
    <div className="lobby">
      <section className="lobby__left">
        <motion.p className="eyebrow" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          God jul! (that’s Swedish for Merry Christmas)
        </motion.p>
        <h1 className="display display--hero">
          {'Xmas\u00a0Quiz'.split('').map((ch, i) => (
            <motion.span key={i} className="hero-letter" initial={{ y: 80, opacity: 0, rotate: -15 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: 0.1 + i * 0.06, type: 'spring', stiffness: 300, damping: 14 }}>
              {ch}
            </motion.span>
          ))}
          <motion.span className="hero-hat" initial={{ y: -60, rotate: 40, opacity: 0 }} animate={{ y: 0, rotate: 18, opacity: 1 }} transition={{ delay: 0.7, type: 'spring', stiffness: 200, damping: 10 }}>
            🎅
          </motion.span>
        </h1>
        <p className="lead">Three games about Sweden. One champion. No furniture assembly needed.</p>

        <div className="join">
          <QR code={s.code} size={360} />
          <ol className="join__steps">
            <li>
              <span>1</span>Scan with your phone camera
            </li>
            <li>
              <span>2</span>Type your name
            </li>
            <li>
              <span>3</span>Answer fast, win glory
            </li>
            <li className="join__url">
              or go to <b>{prettyUrl(s.code)}</b>
            </li>
          </ol>
        </div>
      </section>

      <section className="lobby__right">
        <div className="lobby__head">
          <h2 className="display display--md">Who's here</h2>
          <motion.span key={players.length} className="count-badge" initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}>
            {players.length}
          </motion.span>
        </div>
        {players.length === 0 ? (
          <div className="lobby__empty">
            <motion.span animate={{ rotate: [-8, 8, -8] }} transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}>
              🦌
            </motion.span>
            <p>Waiting for the first brave elf…</p>
          </div>
        ) : (
          <ul className={cx('crowd', players.length > 12 && 'crowd--m', players.length > 24 && 'crowd--s')}>
            <AnimatePresence>
              {players.map((p, i) => (
                <motion.li
                  key={p.id}
                  layout
                  className="crowd__p"
                  initial={{ scale: 0, y: 40, rotate: -20 }}
                  animate={{ scale: 1, y: 0, rotate: 0 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                  title="Click to remove"
                  onClick={() => confirm(`Remove ${p.name}?`) && act({ a: 'kick', playerId: p.id })}
                >
                  <motion.span animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2 + (i % 5) * 0.3, delay: (i % 7) * 0.2, ease: 'easeInOut' }}>
                    <Avatar p={p} size={players.length > 12 ? 'md' : 'lg'} />
                  </motion.span>
                  <span className="crowd__name">{p.name}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>
    </div>
  );
}

// ---------------- Menu ----------------

const DURATIONS = [10, 15, 20, 30];

export function MenuScreen({ s, act, onNewParty }: { s: PublicState; act: Act; onNewParty: () => void }) {
  const allDone = GAMES.every((g) => s.played[g.id]);
  return (
    <div className="menu">
      <div className="menu__main">
        <div className="menu__eyebrow">
          <p className="eyebrow">
            Room {s.code} · {s.players.length} {s.players.length === 1 ? 'player' : 'players'}
          </p>
          {s.players.length > 0 && (
            <div className="menu__crowd">
              <AnimatePresence initial={false}>
                {s.players.slice(0, 14).map((p) => (
                  <motion.span key={p.id} layout initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
                    <Avatar p={p} size="sm" />
                  </motion.span>
                ))}
              </AnimatePresence>
              {s.players.length > 14 && <span className="menu__crowd-more">+{s.players.length - 14}</span>}
            </div>
          )}
        </div>
        <h1 className="display display--lg menu__title">Pick a game</h1>
        <div className="menu__cards">
          {GAMES.map((g, i) => (
            <motion.button
              key={g.id}
              className={cx('gcard', s.played[g.id] && 'is-done')}
              onClick={() => act({ a: 'selectGame', gameId: g.id })}
              disabled={!!s.played[g.id]}
              initial={{ y: 60, opacity: 0, rotate: [-3, 2, -2][i] }}
              animate={{ y: 0, opacity: 1, rotate: [-1.5, 1, -1][i] }}
              whileHover={s.played[g.id] ? undefined : { y: -8, rotate: 0, scale: 1.03 }}
              whileTap={s.played[g.id] ? undefined : { scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18, delay: i * 0.08 }}
            >
              <GameSplit g={g} />
              <div className="gcard__body">
                <span className="gcard__num">Game {g.number}</span>
                <h2 className="gcard__title">{g.title}</h2>
                <p className="gcard__kicker">{g.kicker}</p>
              </div>
              {!s.played[g.id] && (
                <span className="gcard__key">
                  <kbd>{g.number}</kbd>
                </span>
              )}
              {s.played[g.id] ? (
                <span className="gcard__done">Played ✓</span>
              ) : (s.progress[g.id] ?? 0) > 0 ? (
                <span className="gcard__done gcard__done--paused">Paused at {(s.progress[g.id] ?? 0) + 1}/10</span>
              ) : null}
            </motion.button>
          ))}
        </div>
        <div className="menu__foot">
          <div className="finale">
            <motion.button
              className={cx('finale-btn', allDone && 'is-ready')}
              onClick={() => act({ a: 'final' })}
              disabled={!allDone}
              whileHover={allDone ? { scale: 1.03 } : undefined}
              whileTap={allDone ? { scale: 0.97 } : undefined}
            >
              {allDone ? '🏆' : '🔒'} Crown the winner <kbd>P</kbd>
            </motion.button>
            {!allDone && <p className="finale__hint">Unlocks after all three games</p>}
          </div>
          <div className="menu__join">
            <QR code={s.code} size={120} />
            <p>
              Late? Scan to join
              <br />
              <b>{prettyUrl(s.code)}</b>
            </p>
          </div>
          <div className="menu__settings">
            <span>Seconds per question</span>
            <div className="seg">
              {DURATIONS.map((d) => (
                <button key={d} className={cx(s.duration === d && 'is-on')} onClick={() => act({ a: 'duration', seconds: d })}>
                  {d}
                </button>
              ))}
            </div>
            <div className="menu__danger">
              <button className="link-btn" onClick={() => confirm('Reset all scores to zero? Players stay in.') && act({ a: 'resetScores' })}>
                Reset scores
              </button>
              <button className="link-btn" onClick={onNewParty}>
                New party
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="menu__side">
        {s.players.some((p) => p.score > 0) ? (
          <Leaderboard players={s.players} asked={s.asked} max={12} size="sm" title="Standings" showDelta={false} secret={allDone} />
        ) : (
          <p className="menu__hint">Standings show up here after the first question.</p>
        )}
      </aside>
    </div>
  );
}

function GameSplit({ g, big }: { g: GameMeta; big?: boolean }) {
  return (
    <div className={cx('split', big && 'split--big')}>
      {g.options.map((o, i) => (
        <div key={i} className={cx('split__half', `skin-${o.skin}`)}>
          <span className="split__emoji">{o.emoji}</span>
          <span className="split__label">{o.label}</span>
        </div>
      ))}
      <span className="split__vs">or</span>
    </div>
  );
}

// ---------------- Intro ----------------

export function IntroScreen({ s }: { s: PublicState }) {
  const g = gameById(s.gameId)!;
  return (
    <div className="intro">
      <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        Game {g.number} of 3{(s.progress[g.id] ?? 0) > 0 && ` · picking up at question ${(s.progress[g.id] ?? 0) + 1}`}
      </motion.p>
      <motion.h1 className="display display--xl" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}>
        {g.title}
      </motion.h1>
      <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25, type: 'spring', stiffness: 160, damping: 18 }}>
        <GameSplit g={g} big />
      </motion.div>
      <motion.p className="intro__blurb" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        {g.blurb}
      </motion.p>
      <motion.ul className="intro__rules" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
        <li>
          <b>10</b> questions
        </li>
        <li>
          <b>{s.duration}s</b> each
        </li>
        <li>
          <b>Faster</b> = more points
        </li>
        <li>
          <b>✓</b> Right answers counted
        </li>
      </motion.ul>
    </div>
  );
}

// ---------------- Standings (end of one game) ----------------

export function StandingsScreen({ s }: { s: PublicState }) {
  const g = gameById(s.gameId);
  const nextGame = GAMES.find((x) => !s.played[x.id]);
  const allDone = !nextGame;
  useEffect(() => {
    if (allDone) return; // save the confetti for the podium
    const t = setTimeout(() => burst(1.2), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="standings">
      <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {g ? `Game ${g.number} done: ${g.title}` : 'Scores'}
      </motion.p>
      <motion.h1 className="display display--lg" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }}>
        {allDone ? 'All three games done!' : 'The leaderboard'}
      </motion.h1>
      <div className="standings__board">
        <Leaderboard players={s.players} asked={s.asked} max={8} size="lg" showDelta={false} secret={allDone} />
      </div>
      <p className="standings__next">{nextGame ? <>Up next: <b>{nextGame.title}</b></> : <>Who won? Time to <b>crown the winner</b> 🏆</>}</p>
    </div>
  );
}

// ---------------- Final podium ----------------

export function FinalScreen({ s }: { s: PublicState }) {
  const ranked = rankPlayers(s.players);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    sfx.drumroll(1500);
    at(1800, () => (setStep(1), sfx.reveal()));
    at(4200, () => (sfx.drumroll(1200), undefined));
    at(5600, () => (setStep(2), sfx.reveal()));
    at(8000, () => (sfx.drumroll(2000), undefined));
    at(10200, () => {
      setStep(3);
      sfx.fanfare();
      sideCannons(4000);
    });
    at(11500, () => setStep(4));
    return () => timers.forEach(clearTimeout);
  }, []);

  const [first, second, third] = [ranked[0], ranked[1], ranked[2]];
  // full ranking beside the podium: one column, or two (with smaller rows) for a big party
  const twoCols = ranked.length > 14;
  const perCol = twoCols ? Math.ceil(ranked.length / 2) : ranked.length;
  const rowSize = Math.min(1.15, 34 / (perCol * 2.3 + 3));
  const champs = ranked.filter((p) => p.rank === 1);
  const winnerLine = champs.length > 1 ? `${champs.map((p) => p.name).join(' & ')} share the crown!` : first ? `${first.name} wins the Xmas Quiz!` : 'Nobody played 🥲';
  const slot = (p: (typeof ranked)[number] | undefined, place: 1 | 2 | 3, visible: boolean) => (
    <div className={`pod pod--${place}`}>
      <AnimatePresence>
        {visible && p && (
          <motion.div className="pod__who" initial={{ y: -300, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 12 }}>
            {place === 1 && (
              <motion.span className="pod__crown" initial={{ y: -40, rotate: -30 }} animate={{ y: 0, rotate: -8 }} transition={{ delay: 0.4, type: 'spring', stiffness: 300, damping: 8 }}>
                👑
              </motion.span>
            )}
            <Avatar p={p} size="xl" ring />
            <span className="pod__name">{p.name}</span>
            <span className="pod__score">
              <CountUp value={p.score} ms={1400} /> pts
            </span>
            <span className="pod__correct">
              {p.correct}/{s.asked} right
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div className="pod__block" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.2 + (3 - place) * 0.1, type: 'spring', stiffness: 120, damping: 16 }}>
        <span>{place}</span>
      </motion.div>
    </div>
  );

  return (
    <div className="final">
      <motion.h1 className="display display--lg final__title" initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        {step < 3 ? 'And the winners are…' : winnerLine}
      </motion.h1>
      <div className={cx('final__stage', twoCols && 'final__stage--crowded')}>
        <div className="podium">
          {slot(second, 2, step >= 2)}
          {slot(first, 1, step >= 3)}
          {slot(third, 3, step >= 1)}
        </div>
        {ranked.length > 0 && (
          <div className={cx('final__ranking', twoCols && 'final__ranking--two')} style={{ fontSize: `${rowSize}rem` }}>
            <AnimatePresence>
              {step >= 4 && (
                <motion.div className="final__ranking-card" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }}>
                  <h3 className="final__ranking-title">Final ranking</h3>
                  <ol className="final__list" style={{ gridTemplateRows: `repeat(${perCol}, auto)` }}>
                    {ranked.map((p, i) => (
                      <motion.li
                        key={p.id}
                        className={cx('final__row', p.rank <= 3 && `final__row--r${p.rank}`)}
                        initial={{ opacity: 0, x: 24 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.25 + i * 0.06, duration: 0.3 }}
                      >
                        <span className="final__rank">{p.rank}</span>
                        <Avatar p={p} size="sm" />
                        <span className="final__name">{p.name}</span>
                        <small>
                          {p.correct}/{s.asked}
                        </small>
                        <b>{fmt(p.score)}</b>
                      </motion.li>
                    ))}
                  </ol>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
