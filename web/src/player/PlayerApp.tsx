import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GAMES, REACTIONS, gameById, isFinalQuestion, type GameMeta } from '../../../shared/games';
import type { PublicPlayer, PublicState, ServerMsg } from '../../../shared/protocol';
import { Avatar, burst, Snow } from '../fx';
import { useRoom, useServerClock } from '../net';
import { cx, fmt, ordinal, rankPlayers, vibrate } from '../util';
import { SUSPENSE_MS, wordSize } from '../host/QuestionScreen';

const nameKey = (code: string) => `julquiz:name:${code}`;
/** Autocomplete often adds a trailing space; also collapse doubled spaces */
const tidyName = (raw: string) => raw.replace(/\s+/g, ' ').trim();

export function PlayerApp({ code }: { code: string }) {
  const [name, setName] = useState(() => localStorage.getItem(nameKey(code)) || '');
  const [joinedName, setJoinedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wantJoin = useRef<string | null>(localStorage.getItem(nameKey(code)));

  const onMessage = useCallback(
    (m: ServerMsg) => {
      if (m.t === 'joined') {
        setJoinedName(m.name);
        setError(null);
        localStorage.setItem(nameKey(code), m.name);
        wantJoin.current = m.name;
      }
      if (m.t === 'error') {
        if (m.code === 'kicked') {
          localStorage.removeItem(nameKey(code));
          wantJoin.current = null;
          setJoinedName(null);
        }
        setError(m.msg);
      }
    },
    [code],
  );

  // on every (re)connect, resume as the same name
  const onOpen = useCallback((send: (m: { t: 'join'; name: string }) => void) => {
    if (wantJoin.current) send({ t: 'join', name: wantJoin.current });
  }, []);

  const { state, status, send } = useRoom({ code, role: 'player', onMessage, onOpen });

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const n = tidyName(name);
    setName(n);
    if (!n) return setError('Type a name first 🙂');
    wantJoin.current = n;
    send({ t: 'join', name: n });
  };

  const me = state?.you ? state.players.find((p) => p.id === state.you!.id) : undefined;
  const joined = !!(joinedName && me);

  return (
    <div className="phone">
      <div className="tv__bg" aria-hidden />
      <Snow density={0.5} />
      {status !== 'open' && <div className="conn conn--phone">Reconnecting…</div>}
      {!state ? (
        <div className="p-center">
          <motion.div className="p-spinner" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.4, ease: 'linear' }}>
            ❄️
          </motion.div>
          <p>Finding room {code}…</p>
        </div>
      ) : !joined ? (
        <JoinView code={code} name={name} setName={setName} onSubmit={join} error={error} players={state.players} />
      ) : (
        <GameView s={state} me={me!} send={send} />
      )}
    </div>
  );
}

function JoinView({ code, name, setName, onSubmit, error, players }: { code: string; name: string; setName: (n: string) => void; onSubmit: (e: React.FormEvent) => void; error: string | null; players: PublicPlayer[] }) {
  const exists = players.some((p) => p.name.toLowerCase() === tidyName(name).toLowerCase());
  return (
    <motion.form className="p-join" onSubmit={onSubmit} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <motion.div className="p-join__tree" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>
        🎄
      </motion.div>
      <h1 className="display">Xmas Quiz</h1>
      <p className="p-muted">Room {code} · {players.length} in the room</p>
      <label className="field">
        <span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setName(tidyName(name))} maxLength={16} autoComplete="nickname" autoCapitalize="words" enterKeyHint="go" placeholder="e.g. Tomte Tina" />
      </label>
      {exists && tidyName(name) && <p className="p-hint">Welcome back! You'll keep your points.</p>}
      {error && <p className="p-error">{error}</p>}
      <button className="btn btn--gold btn--xl btn--block" type="submit">
        {exists ? 'Rejoin the party' : 'Join the party'}
      </button>
    </motion.form>
  );
}

function GameView({ s, me, send }: { s: PublicState; me: PublicPlayer; send: ReturnType<typeof useRoom>['send'] }) {
  const ranked = rankPlayers(s.players);
  const myRank = ranked.find((p) => p.id === me.id)?.rank ?? ranked.length;
  const game = gameById(s.gameId);

  let body: React.ReactNode;
  if (s.phase === 'question' && s.q && game) body = <AnswerView key={s.q.qid} s={s} game={game} send={send} />;
  else if (s.phase === 'reveal' && s.q && game) body = <ResultView key={`r${s.q.qid}`} s={s} me={me} game={game} rank={myRank} total={ranked.length} send={send} />;
  else if (s.phase === 'final') body = <FinalView me={me} rank={myRank} total={ranked.length} />;
  else body = <WaitView s={s} me={me} rank={myRank} total={ranked.length} game={game} send={send} />;

  return (
    <div className="p-game">
      <header className="p-top">
        <Avatar p={me} size="sm" />
        <span className="p-top__name">{me.name}</span>
        <span className="p-top__score">
          {fmt(me.score)} <small>pts</small>
        </span>
      </header>
      <AnimatePresence mode="wait">
        <motion.div key={s.phase + (s.q?.qid ?? '')} className="p-body" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }}>
          {body}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function WaitView({ s, me, rank, total, game, send }: { s: PublicState; me: PublicPlayer; rank: number; total: number; game: GameMeta | null; send: ReturnType<typeof useRoom>['send'] }) {
  const [tapKey, setTapKey] = useState(0);
  const allDone = GAMES.every((g) => s.played[g.id]);
  const canReroll = s.phase === 'lobby' || s.phase === 'menu';
  const reroll = () => {
    if (!canReroll) return;
    send({ t: 'avatar' });
    vibrate(20);
    setTapKey((k) => k + 1);
  };
  const msg: Record<string, string> = {
    lobby: "You're in! Eyes on the TV 📺",
    menu: 'The host is picking a game…',
    intro: game ? `Get ready for ${game.title}` : 'Get ready…',
    standings: allDone ? 'All three games done! 🤫' : `You're ${ordinal(rank)} of ${total}`,
  };
  if (allDone && s.phase === 'menu') msg.menu = 'Who won? Eyes on the TV for the big reveal 🏆';
  return (
    <div className="p-wait">
      <motion.button
        className="p-wait__avatar"
        onClick={reroll}
        animate={{ y: [0, -10, 0] }}
        transition={{ y: { repeat: Infinity, duration: 2.4, ease: 'easeInOut' } }}
        aria-label="Change avatar"
        disabled={!canReroll}
      >
        <AvatarSwap p={me} tapKey={tapKey} />
        {canReroll && (
          <span className="p-wait__badge" aria-hidden>
            🎲
          </span>
        )}
      </motion.button>
      {canReroll && (
        <motion.button className="btn btn--ghost p-shuffle" onClick={reroll} whileTap={{ scale: 0.94 }}>
          🎲 Shuffle my look
        </motion.button>
      )}
      <h2 className="p-wait__msg">{msg[s.phase] ?? 'Hang tight…'}</h2>
      {s.phase === 'intro' && game && (
        <div className="p-preview">
          {game.options.map((o, i) => (
            <span key={i} className={cx('p-preview__opt', `skin-${o.skin}`)}>
              {o.emoji} {o.label}
            </span>
          ))}
        </div>
      )}
      {s.phase !== 'lobby' && s.phase !== 'standings' && !allDone && me.score > 0 && (
        <p className="p-rank">
          <b>{ordinal(rank)}</b> place · {fmt(me.score)} pts
        </p>
      )}

      <ReactionBar send={send} />
    </div>
  );
}

const QUICK_REACTIONS = ['😂', '🔥', '😱', '👏'];

function ReactionBar({ send, emojis = REACTIONS, compact }: { send: ReturnType<typeof useRoom>['send']; emojis?: string[]; compact?: boolean }) {
  return (
    <div className={cx('p-react', compact && 'p-react--compact')}>
      {!compact && <p className="p-small p-muted">Send a reaction to the TV</p>}
      <div className="p-react__row">
        {emojis.map((e) => (
          <motion.button
            key={e}
            aria-label={`Send ${e} to the TV`}
            whileTap={{ scale: 1.5, y: -10 }}
            onClick={() => {
              send({ t: 'react', emoji: e });
              vibrate(15);
            }}
          >
            {e}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

const SPARKS = ['✨', '⭐', '❄️', '✨', '🌟', '✨', '⭐', '❄️'];

/** Slot-machine style swap: the old emoji flies up out of the circle, the new one springs in from below */
function AvatarSwap({ p, tapKey }: { p: PublicPlayer; tapKey: number }) {
  const circle = useAnimationControls();
  const first = useRef(true);
  const [swaps, setSwaps] = useState(0);

  // instant squish on tap, before the server answers
  useEffect(() => {
    if (tapKey) circle.start({ scale: [1, 0.88, 0.94], rotate: [0, -6, -3], transition: { duration: 0.18 } });
  }, [tapKey, circle]);

  // the new emoji arrived: bounce back and throw sparkles
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSwaps((n) => n + 1);
    circle.start({ scale: [0.94, 1.12, 0.97, 1], rotate: [-3, 5, -2, 0], transition: { duration: 0.55, ease: 'easeOut' } });
  }, [p.avatar, circle]);

  return (
    <span className="swap">
      <motion.span animate={circle} className="avatar avatar--xl avatar--ring swap__circle" style={{ ['--pc' as string]: p.color }}>
        <AnimatePresence initial={false}>
          <motion.span
            key={p.avatar}
            className="avatar__emoji swap__emoji"
            initial={{ y: '115%', scale: 0.5, rotate: -35 }}
            animate={{ y: '0%', scale: 1, rotate: 0 }}
            exit={{ y: '-115%', scale: 0.5, rotate: 35, transition: { duration: 0.22, ease: 'easeIn' } }}
            transition={{ type: 'spring', stiffness: 420, damping: 15, delay: 0.06 }}
          >
            {p.avatar}
          </motion.span>
        </AnimatePresence>
      </motion.span>
      <span className="swap__sparks" aria-hidden key={swaps}>
        {swaps > 0 &&
          SPARKS.map((e, i) => {
            const a = (i / SPARKS.length) * Math.PI * 2 + 0.3;
            return (
              <motion.span
                key={i}
                className="swap__spark"
                initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                animate={{ x: Math.cos(a) * 110, y: Math.sin(a) * 110, scale: [0.3, 1.2, 0.6], opacity: [1, 1, 0], rotate: 120 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              >
                {e}
              </motion.span>
            );
          })}
      </span>
    </span>
  );
}

function AnswerView({ s, game, send }: { s: PublicState; game: GameMeta; send: ReturnType<typeof useRoom>['send'] }) {
  const q = s.q!;
  const now = useServerClock(true);
  const [local, setLocal] = useState<0 | 1 | null>(null);
  const choice = s.you?.choice ?? local;
  const pre = now < q.startsAt;
  const total = q.deadline - q.startsAt;
  const remaining = Math.max(0, Math.min(total, q.deadline - now));
  const timeUp = !pre && remaining <= 0;

  const pickIt = (i: 0 | 1) => {
    if (choice !== null || pre || timeUp) return;
    setLocal(i);
    vibrate(30);
    send({ t: 'answer', qid: q.qid, choice: i });
  };

  if (pre) {
    const n = Math.max(1, Math.ceil((q.startsAt - now) / 1000));
    return (
      <div className="p-pre">
        <p className="p-muted">
          Question {q.index + 1} of {q.total}
        </p>
        <AnimatePresence mode="popLayout">
          <motion.span key={n} className="p-pre__n" initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.12 } }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
            {n}
          </motion.span>
        </AnimatePresence>
        <p className="p-pre__label">Get ready!</p>
      </div>
    );
  }

  return (
    <div className="p-answer">
      <div className={cx('p-timebar', remaining < 5000 && 'is-urgent')}>
        <div style={{ transform: `scaleX(${remaining / total})` }} />
      </div>
      <p className="p-muted p-small">
        Question {q.index + 1} of {q.total}
      </p>
      <h1 className="p-word" style={{ fontSize: `${Math.min(3.2, wordSize(q.text, 10) * 0.42)}rem` }}>
        {q.text}
      </h1>
      <div className="p-opts">
        {game.options.map((o, i) => {
          const picked = choice === i;
          const other = choice !== null && !picked;
          return (
            <motion.button
              key={i}
              className={cx('p-opt', `skin-${o.skin}`, picked && 'is-picked', other && 'is-other')}
              onClick={() => pickIt(i as 0 | 1)}
              disabled={choice !== null || timeUp}
              whileTap={choice === null ? { scale: 0.94 } : undefined}
              animate={picked ? { scale: [1, 1.06, 1.02] } : other ? { scale: 0.92, opacity: 0.3 } : { scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 18 }}
            >
              <span className="p-opt__emoji">{o.emoji}</span>
              <span className="p-opt__label">{o.label}</span>
              {picked && <span className="p-opt__lock">🔒</span>}
            </motion.button>
          );
        })}
      </div>
      <p className="p-status">
        {choice !== null ? (
          <>
            Locked in! {q.answered.length} of {s.players.filter((p) => p.connected).length} answered
          </>
        ) : timeUp ? (
          "⏰ Time's up!"
        ) : (
          'Tap fast. Faster answers score more.'
        )}
      </p>
      <ReactionBar send={send} emojis={QUICK_REACTIONS} compact />
    </div>
  );
}

function ResultView({ s, me, game, rank, total, send }: { s: PublicState; me: PublicPlayer; game: GameMeta; rank: number; total: number; send: ReturnType<typeof useRoom>['send'] }) {
  const rv = s.reveal!;
  const [show, setShow] = useState(false);
  const pick = rv.picks[me.id];
  const delta = rv.deltas[me.id] ?? 0;
  const outcome: 'right' | 'wrong' | 'late' = pick === undefined ? 'late' : pick === rv.correct ? 'right' : 'wrong';
  const answer = game.options[rv.correct];

  // wait for the TV's drumroll so phones don't spoil it
  useEffect(() => {
    const t = setTimeout(() => {
      setShow(true);
      if (outcome === 'right') {
        vibrate([40, 40, 80]);
        burst(0.5);
      } else vibrate(250);
    }, SUSPENSE_MS);
    return () => clearTimeout(t);
  }, [outcome]);

  if (!show)
    return (
      <div className="p-pre">
        <motion.span className="p-pre__drum" animate={{ rotate: [-10, 10, -10], scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 0.25 }}>
          🥁
        </motion.span>
        <p className="p-pre__label">And the answer is…</p>
      </div>
    );

  return (
    <>
    <motion.div className={cx('p-result', `is-${outcome}`)} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 16 }}>
      <span className="p-result__icon">{outcome === 'right' ? '🎉' : outcome === 'wrong' ? '🙈' : '⏰'}</span>
      <h1 className="p-result__title">{outcome === 'right' ? 'Correct!' : outcome === 'wrong' ? 'Nope!' : 'Too slow!'}</h1>
      {outcome === 'right' ? (
        <motion.p className="p-result__pts" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: 'spring', stiffness: 500, damping: 12 }}>
          +{delta}
        </motion.p>
      ) : (
        <p className="p-result__answer">
          It was <b>{answer.emoji} {answer.label}</b>
        </p>
      )}
      <p className="p-result__streak">
        ✓ {me.correct}/{s.asked} right so far
      </p>
      <p className="p-result__note">{rv.note}</p>
      <p className="p-rank">
        {isFinalQuestion(s) ? (
          'Final scores at the big reveal 🤫'
        ) : (
          <>
            You're <b>{ordinal(rank)}</b> of {total}
          </>
        )}
      </p>
    </motion.div>
    <ReactionBar send={send} emojis={QUICK_REACTIONS} compact />
    </>
  );
}

function FinalView({ me, rank, total }: { me: PublicPlayer; rank: number; total: number }) {
  // the TV reveals 3rd, 2nd, 1st over ~10s: don't spoil it
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setShow(true);
      if (rank <= 3) {
        burst(1);
        vibrate([60, 40, 60, 40, 120]);
      }
    }, 10400);
    return () => clearTimeout(t);
  }, [rank]);
  const medal = rank === 1 ? '🏆' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🎁';
  if (!show)
    return (
      <div className="p-pre">
        <motion.span className="p-pre__drum" animate={{ rotate: [-10, 10, -10], scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 0.25 }}>
          🥁
        </motion.span>
        <p className="p-pre__label">Eyes on the TV for the podium…</p>
      </div>
    );
  return (
    <div className="p-final">
      <motion.span className="p-final__medal" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 10 }}>
        {medal}
      </motion.span>
      <h1 className="p-result__title">{rank === 1 ? 'You won!' : `${ordinal(rank)} place`}</h1>
      <p className="p-rank">
        {fmt(me.score)} pts · {me.correct} right · {total} players
      </p>
      <p className="p-muted">God jul! (Merry Christmas!) 🎄</p>
    </div>
  );
}
