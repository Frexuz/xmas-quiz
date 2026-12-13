import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { PublicPlayer } from '../../../shared/protocol';
import { Avatar, CountUp } from '../fx';
import { cx, rankPlayers } from '../util';

interface Props {
  players: PublicPlayer[];
  /** questions revealed so far, for the 13/30 count */
  asked: number;
  max?: number;
  /** when set, first shows the order before the last round, then animates to the new order */
  animateKey?: string | number | null;
  size?: 'sm' | 'md' | 'lg';
  title?: string;
  showDelta?: boolean;
  /** hide the result: alphabetical order, no scores, blurred (before the podium) */
  secret?: boolean;
}

export function Leaderboard({ players, asked, max = 8, animateKey = null, size = 'md', title, showDelta = true, secret = false }: Props) {
  const [settled, setSettled] = useState(animateKey == null);

  useEffect(() => {
    if (animateKey == null) {
      setSettled(true);
      return;
    }
    setSettled(false);
    const t = setTimeout(() => setSettled(true), 1500);
    return () => clearTimeout(t);
  }, [animateKey]);

  const scoreOf = (p: PublicPlayer) => (secret ? 0 : settled ? p.score : p.score - p.lastDelta);
  // secret: everyone ties, so the order is alphabetical and gives nothing away
  const ranked = rankPlayers(players, scoreOf).map((p, i) => (secret ? { ...p, rank: i + 1 } : p));
  const overflow = ranked.length > max ? ranked.length - (max - 1) : 0;
  const shown = overflow ? ranked.slice(0, max - 1) : ranked;

  return (
    <div className={cx('board', `board--${size}`, secret && 'board--secret')}>
      {title && <h3 className="board__title">{title}</h3>}
      {secret && <p className="board__secret-note">🤫 Scores are secret until the big reveal</p>}
      <ol className="board__list" aria-hidden={secret || undefined}>
        <AnimatePresence initial={false}>
          {shown.map((p) => (
            <motion.li
              key={p.id}
              layout="position"
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ layout: { type: 'spring', stiffness: 260, damping: 26 }, default: { duration: 0.3 } }}
              className={cx('row', !secret && p.rank <= 3 && `row--top row--r${p.rank}`, !p.connected && 'row--away')}
            >
              <span className="row__rank">{p.rank}</span>
              <Avatar p={p} size="sm" />
              <span className="row__name">
                {p.name}
              </span>
              <AnimatePresence>
                {showDelta && !secret && settled && p.lastDelta > 0 && (
                  <motion.span
                    className="row__delta"
                    initial={{ opacity: 0, scale: 0.4, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                  >
                    +{p.lastDelta}
                  </motion.span>
                )}
              </AnimatePresence>
              {asked > 0 && (
                <span className="row__correct" title="Right answers">
                  {secret ? '??' : settled ? p.correct : p.correct - (p.lastDelta > 0 ? 1 : 0)}/{settled ? asked : Math.max(0, asked - 1)}
                </span>
              )}
              <span className="row__score">
                {secret ? '????' : <CountUp value={scoreOf(p)} />}
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {overflow > 0 && <p className="board__more">+ {overflow} more elves</p>}
    </div>
  );
}
