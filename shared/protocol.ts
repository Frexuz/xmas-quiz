import type { GameId } from './games';

export type Phase = 'lobby' | 'menu' | 'intro' | 'question' | 'reveal' | 'standings' | 'final';

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
  /** points earned in the latest reveal (for score animations) */
  lastDelta: number;
  /** right answers this session */
  correct: number;
  connected: boolean;
}

export interface PublicQuestion {
  qid: number;
  index: number;
  total: number;
  text: string;
  /** TV-only picture + photo credit */
  image?: string;
  credit?: string;
  imageWide?: boolean;
  /** epoch ms (server clock): answers open */
  startsAt: number;
  /** epoch ms (server clock): answers close */
  deadline: number;
  answered: string[];
}

export interface PublicReveal {
  correct: 0 | 1;
  note: string;
  picks: Record<string, 0 | 1>;
  deltas: Record<string, number>;
  /** ms from open to answer, per player */
  times: Record<string, number>;
}

export interface PublicState {
  code: string;
  phase: Phase;
  duration: number;
  players: PublicPlayer[];
  gameId: GameId | null;
  played: Partial<Record<GameId, boolean>>;
  /** next question index of a game left part-way */
  progress: Partial<Record<GameId, number>>;
  /** questions revealed so far this session */
  asked: number;
  q: PublicQuestion | null;
  reveal: PublicReveal | null;
  you: { id: string; choice: 0 | 1 | null } | null;
  /** server clock at send time */
  now: number;
}

export type HostAction =
  | { a: 'next' }
  | { a: 'reveal' }
  | { a: 'selectGame'; gameId: GameId }
  | { a: 'menu' }
  | { a: 'lobby' }
  | { a: 'final' }
  | { a: 'resetScores' }
  | { a: 'resetAll' }
  | { a: 'kick'; playerId: string }
  | { a: 'duration'; seconds: number };

export type ClientMsg =
  | { t: 'join'; name: string }
  | { t: 'answer'; qid: number; choice: 0 | 1 }
  | { t: 'react'; emoji: string }
  | { t: 'avatar' }
  | { t: 'ping' }
  /** clock sync probe: c = client send time */
  | { t: 'time'; c: number }
  | ({ t: 'host' } & HostAction);

export type ServerMsg =
  | { t: 'state'; s: PublicState }
  | { t: 'joined'; id: string; name: string }
  | { t: 'error'; code: 'not-host' | 'bad-name' | 'kicked' | 'bad-room'; msg: string }
  | { t: 'reaction'; emoji: string; name: string; color: string; key: number }
  | { t: 'pong' }
  | { t: 'time'; c: number; s: number };

export const PREROLL_MS = 3000;
/** reveal is locked this long after a question starts, so a double-click on Next can't reveal it */
export const REVEAL_LOCK_MS = 5000;
export const revealUnlocksAt = (startsAt: number) => startsAt - PREROLL_MS + REVEAL_LOCK_MS;
export const MAX_POINTS = 1000;
export const MIN_POINTS = 500;
