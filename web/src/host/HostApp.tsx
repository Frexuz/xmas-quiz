import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GAMES } from '../../../shared/games';
import { revealUnlocksAt, type HostAction, type PublicState, type ServerMsg } from '../../../shared/protocol';
import { Lights, Snow } from '../fx';
import { useRoom, useServerClock } from '../net';
import { isMuted, setMuted, sfx, unlockAudio } from '../sound';
import { makeCode, makeKey } from '../util';
import { FinalScreen, IntroScreen, LobbyScreen, MenuScreen, StandingsScreen } from './screens';
import { QuestionScreen } from './QuestionScreen';

const STORE = 'julquiz:host';

function loadRoom() {
  try {
    const r = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (r?.code && r?.key) return r as { code: string; key: string };
  } catch {}
  const r = { code: makeCode(), key: makeKey() };
  localStorage.setItem(STORE, JSON.stringify(r));
  return r;
}

interface Floater {
  key: number;
  emoji: string;
  name: string;
  color: string;
  x: number;
}

export function HostApp() {
  const [room, setRoom] = useState(loadRoom);
  const [started, setStarted] = useState(false);
  const [denied, setDenied] = useState(false);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [muted, setMutedState] = useState(isMuted());
  const [idle, setIdle] = useState(false);

  const onMessage = useCallback((m: ServerMsg) => {
    if (m.t === 'error' && m.code === 'not-host') setDenied(true);
    if (m.t === 'reaction') {
      setFloaters((f) => [...f.slice(-40), { key: m.key, emoji: m.emoji, name: m.name, color: m.color, x: 6 + Math.random() * 88 }]);
    }
  }, []);

  const { state, status, send } = useRoom({ code: room.code, role: 'host', hostKey: room.key, onMessage });
  const act = useCallback((a: HostAction) => send({ t: 'host', ...a }), [send]);

  const newParty = useCallback(() => {
    if (!confirm('Start a brand new party? Everyone gets a new code and all scores are wiped.')) return;
    act({ a: 'resetAll' });
    const r = { code: makeCode(), key: makeKey() };
    localStorage.setItem(STORE, JSON.stringify(r));
    setDenied(false);
    setRoom(r);
  }, [act]);

  useHostSounds(state, started);

  // keyboard control
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || !state) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'enter' || k === 'arrowright') {
        e.preventDefault();
        act({ a: 'next' });
      } else if (k === 'r') act({ a: 'reveal' });
      else if (k === 'escape') act({ a: 'menu' });
      else if (k === 'q') act({ a: 'lobby' });
      else if (k === 'p' && GAMES.every((g) => state.played[g.id])) act({ a: 'final' });
      else if (k === 'f') toggleFullscreen();
      else if (k === 'm') {
        setMuted(!isMuted());
        setMutedState(isMuted());
      } else if (['1', '2', '3'].includes(k) && (state.phase === 'menu' || state.phase === 'lobby' || state.phase === 'standings')) {
        const g = GAMES[Number(k) - 1];
        if (!state.played[g.id]) act({ a: 'selectGame', gameId: g.id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, started, state]);

  // clicked buttons drop focus, so Space/Enter shortcuts never re-press the last clicked button
  useEffect(() => {
    const drop = () => requestAnimationFrame(() => {
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement) el.blur();
    });
    window.addEventListener('pointerup', drop);
    return () => window.removeEventListener('pointerup', drop);
  }, []);

  // fade the host controls when the mouse rests, so the TV stays clean
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3500);
    };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const phase = state?.phase ?? 'lobby';
  const screenKey = phase === 'question' || phase === 'reveal' ? `q-${state?.q?.qid}` : phase;

  return (
    <div className={`tv phase-${phase}`}>
      <div className="tv__bg" aria-hidden />
      <Snow />
      <Lights />

      <main className="stage">
        {state && started && (
          <AnimatePresence mode="wait">
            <motion.div
              key={screenKey}
              className="screen"
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -30, scale: 0.98 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {phase === 'lobby' && <LobbyScreen s={state} act={act} />}
              {phase === 'menu' && <MenuScreen s={state} act={act} onNewParty={newParty} />}
              {phase === 'intro' && <IntroScreen s={state} />}
              {(phase === 'question' || phase === 'reveal') && <QuestionScreen s={state} />}
              {phase === 'standings' && <StandingsScreen s={state} />}
              {phase === 'final' && <FinalScreen s={state} />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <div className="floaters" aria-hidden>
        <AnimatePresence>
          {floaters.map((f) => (
            <motion.div
              key={f.key}
              className="floater"
              style={{ left: `${f.x}%`, ['--pc' as string]: f.color }}
              initial={{ y: 0, opacity: 0, scale: 0.4 }}
              animate={{ y: '-62vh', opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 0.9], x: [0, 18, -14, 10] }}
              transition={{ duration: 3.4, ease: 'easeOut' }}
              onAnimationComplete={() => setFloaters((all) => all.filter((x) => x.key !== f.key))}
            >
              <span className="floater__emoji">{f.emoji}</span>
              <span className="floater__name">{f.name}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {started && state && (
        <HostBar s={state} act={act} idle={idle} muted={muted} onMute={() => (setMuted(!isMuted()), setMutedState(isMuted()))} />
      )}

      {status !== 'open' && started && <div className="conn">Reconnecting to the North Pole…</div>}

      {!started && (
        <div className="gate">
          <motion.div className="gate__card" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}>
            <div className="gate__tree">🎄</div>
            <h1 className="display">Xmas Quiz</h1>
            <p>Room <b>{room.code}</b> · {state ? `${state.players.length} players so far` : 'connecting…'}</p>
            <button
              className="btn btn--gold btn--xl"
              onClick={() => {
                unlockAudio();
                sfx.join();
                setStarted(true);
                toggleFullscreen(true);
              }}
            >
              Start the party
            </button>
            <p className="gate__hint">Turns on sound and goes full screen. Press F any time to toggle.</p>
          </motion.div>
        </div>
      )}

      {denied && (
        <div className="gate">
          <div className="gate__card">
            <div className="gate__tree">🔒</div>
            <h2 className="display">Room {room.code} has another host</h2>
            <p>Another browser is hosting this room. Start a fresh one here.</p>
            <button className="btn btn--gold btn--xl" onClick={newParty}>
              New party
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function toggleFullscreen(forceOn = false) {
  const d = document;
  if (!d.fullscreenElement) d.documentElement.requestFullscreen?.().catch(() => {});
  else if (!forceOn) d.exitFullscreen?.();
}

const HINTS: Record<string, [string, string][]> = {
  lobby: [['Space', 'Pick a game']],
  menu: [['1 2 3', 'Start a game'], ['Q', 'Show QR']],
  intro: [['Space', 'First question'], ['Esc', 'Menu']],
  question: [['R', 'Reveal now'], ['Esc', 'Menu']],
  reveal: [['Space', 'Next'], ['Esc', 'Menu']],
  standings: [['Space', 'Back to menu']],
  final: [['Space', 'Menu'], ['Q', 'Lobby']],
};

function HostBar({ s, act, idle, muted, onMute }: { s: PublicState; act: (a: HostAction) => void; idle: boolean; muted: boolean; onMute: () => void }) {
  const primary: Record<string, [string, HostAction] | null> = {
    lobby: ['Pick a game →', { a: 'next' }],
    menu: null,
    intro: ['Start →', { a: 'next' }],
    question: ['Reveal now', { a: 'reveal' }],
    reveal: [s.q && s.q.index + 1 >= s.q.total ? 'Final scores →' : 'Next question →', { a: 'next' }],
    standings: ['Back to menu →', { a: 'next' }],
    final: ['Menu', { a: 'menu' }],
  };
  const p = primary[s.phase];
  const now = useServerClock(s.phase === 'question');
  const lockLeft = s.phase === 'question' && s.q ? Math.ceil((revealUnlocksAt(s.q.startsAt) - now) / 1000) : 0;
  return (
    <div className={`hostbar ${idle ? 'is-idle' : ''}`}>
      <div className="hostbar__keys">
        {(s.phase === 'menu' && GAMES.every((g) => s.played[g.id]) ? [...HINTS.menu, ['P', 'Crown the winner']] : HINTS[s.phase])?.map(([k, label]) => (
          <span key={k} className="kbd-hint">
            <kbd>{k}</kbd> {label}
          </span>
        ))}
      </div>
      <div className="hostbar__actions">
        <button className="btn btn--ghost btn--sm" onClick={onMute} aria-label={muted ? 'Turn sound on' : 'Mute sound'}>
          {muted ? '🔇' : '🔊'}
        </button>
        <button className="btn btn--ghost btn--sm" onClick={() => toggleFullscreen()} aria-label="Toggle full screen">
          ⛶
        </button>
        {s.phase !== 'menu' && s.phase !== 'lobby' && (
          <button className="btn btn--ghost btn--sm" onClick={() => act({ a: 'menu' })}>
            Menu
          </button>
        )}
        {p && (
          <button className="btn btn--gold btn--sm" onClick={() => act(p[1])} disabled={lockLeft > 0}>
            {p[0]}
            {lockLeft > 0 && <span className="lock-count">🔒 {lockLeft}</span>}
          </button>
        )}
      </div>
    </div>
  );
}

/** Sound cues driven by state transitions */
function useHostSounds(s: PublicState | null, on: boolean) {
  const prev = useRef<PublicState | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = s;
    if (!on || !s || !p) return;
    if (s.players.length > p.players.length) sfx.join();
    if (s.phase === 'question' && s.q && p.q && s.q.qid === p.q.qid && s.q.answered.length > p.q.answered.length) sfx.pop();
    if (s.phase !== p.phase) {
      if (s.phase === 'intro' || s.phase === 'menu') sfx.whoosh();
      if (s.phase === 'standings') sfx.fanfare();
    }
  }, [s, on]);
}
