// Game metadata shared by the TV, the phones and the worker.
// Answers live only in worker/src/questions.ts so they never ship to a phone.

export type Skin = 'ikea' | 'metal' | 'swede' | 'gibber' | 'world';

export interface GameOption {
  label: string;
  emoji: string;
  skin: Skin;
}

export interface GameMeta {
  id: GameId;
  number: number;
  title: string;
  kicker: string;
  blurb: string;
  options: [GameOption, GameOption];
}

export type GameId = 'ikea' | 'gibberish' | 'invention';

export const GAMES: GameMeta[] = [
  {
    id: 'ikea',
    number: 1,
    title: 'IKEA or Metal Band?',
    kicker: 'Flat-pack or headbang',
    blurb: 'A bookshelf or a band that screams about Odin? Ten names, two piles. Swedes have been confusing these since 1943.',
    options: [
      { label: 'IKEA', emoji: '🛋️', skin: 'ikea' },
      { label: 'Metal Band', emoji: '🤘', skin: 'metal' },
    ],
  },
  {
    id: 'gibberish',
    number: 2,
    title: 'Swedish or Gibberish?',
    kicker: 'Real word or made up',
    blurb: 'Some of these are real Swedish words. Some we made up after two glasses of glögg. Can you tell which?',
    options: [
      { label: 'Real Swedish', emoji: '🇸🇪', skin: 'swede' },
      { label: 'Gibberish', emoji: '🤪', skin: 'gibber' },
    ],
  },
  {
    id: 'invention',
    number: 3,
    title: 'Swedish Invention or Not?',
    kicker: 'Made in Sweden?',
    blurb: 'Sweden invented a lot of things. Not everything, though. Watch out for the Danes.',
    options: [
      { label: 'Swedish', emoji: '🇸🇪', skin: 'swede' },
      { label: 'Not Swedish', emoji: '🌍', skin: 'world' },
    ],
  },
];

/** True on the last question of the last unplayed game: its leaderboard is the final result */
export const isFinalQuestion = (s: { gameId: string | null; played: Partial<Record<string, boolean>>; q: { index: number; total: number } | null }) =>
  !!s.q && s.q.index + 1 === s.q.total && GAMES.every((g) => g.id === s.gameId || s.played[g.id]);

export const gameById = (id: string | null | undefined) => GAMES.find((g) => g.id === id) ?? null;

export const AVATARS = ['🎅', '🤶', '🦌', '⛄', '🧝', '🎄', '🍪', '🧦', '🐧', '🦊', '🐻‍❄️', '🎁', '🔔', '🕯️', '🍬', '🥨', '🐿️', '🦉', '🌟', '🧸', '🍊', '❄️', '🫎', '🐈'];

export const PLAYER_COLORS = ['#e8443a', '#f4c64e', '#4fb477', '#5aa9e6', '#f28c38', '#ef7aa1', '#3ec1b5', '#c9a45a', '#9bd16a', '#ff6b5b', '#7fc8f8', '#e6b34a'];

export const REACTIONS = ['🎄', '😂', '🔥', '👏', '🤘', '😱', '🎅', '🥃'];
