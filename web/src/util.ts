import type { PublicPlayer } from '../../shared/protocol';

export interface Ranked extends PublicPlayer {
  rank: number;
}

/** Standard competition ranking (1, 2, 2, 4) */
export function rankPlayers(players: PublicPlayer[], scoreOf: (p: PublicPlayer) => number = (p) => p.score): Ranked[] {
  const sorted = [...players].sort((a, b) => scoreOf(b) - scoreOf(a) || a.name.localeCompare(b.name));
  let rank = 0;
  let prev = Number.NaN;
  return sorted.map((p, i) => {
    const sc = scoreOf(p);
    if (sc !== prev) rank = i + 1;
    prev = sc;
    return { ...p, rank };
  });
}

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const fmt = (n: number) => n.toLocaleString('en-US');

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const makeCode = () =>
  Array.from({ length: 4 }, () => ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]).join('');
export const makeKey = () => crypto.randomUUID().replace(/-/g, '');

export const vibrate = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {}
};
