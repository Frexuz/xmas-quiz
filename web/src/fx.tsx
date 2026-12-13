import confetti from 'canvas-confetti';
import { useEffect, useRef, useState } from 'react';
import type { PublicPlayer } from '../../shared/protocol';
import { cx } from './util';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Falling snow on a canvas behind everything */
export function Snow({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext('2d')!;
    let w = 0;
    let h = 0;
    let raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const count = Math.round((reduced() ? 30 : 140) * density * Math.min(1.5, (w * h) / (1440 * 900) + 0.3));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2.6 + 0.6,
      v: Math.random() * 0.6 + 0.25,
      p: Math.random() * Math.PI * 2,
      o: Math.random() * 0.6 + 0.25,
    }));
    let t = 0;
    const loop = () => {
      t += 0.01;
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.v * (f.r * 0.5 + 0.6);
        f.x += Math.sin(t + f.p) * 0.35 * f.r * 0.4;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        g.beginPath();
        g.fillStyle = `rgba(255,255,255,${f.o})`;
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    if (reduced()) {
      loop();
      cancelAnimationFrame(raf);
    } else loop();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [density]);
  return <canvas ref={ref} className="snow" aria-hidden />;
}

const BULB_COLORS = ['#ff4d3d', '#f4d96c', '#4fd18b', '#5ab9fc', '#ff8f3d', '#ff7ab0'];

/** A drooping string of twinkling lights across the top of the TV */
export function Lights({ count = 22 }: { count?: number }) {
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = (i + 0.5) / count;
    // two shallow swags of wire
    const swag = Math.sin(x * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
    return { x, y: 10 + swag * 26, c: BULB_COLORS[i % BULB_COLORS.length], d: (i * 0.37) % 2.4 };
  });
  const path = bulbs.map((b, i) => `${i ? 'L' : 'M'}${b.x * 1000},${b.y - 6}`).join(' ');
  return (
    <div className="lights" aria-hidden>
      <svg viewBox="0 0 1000 60" preserveAspectRatio="none">
        <path d={`M0,4 ${path.replace('M', 'L')} L1000,4`} fill="none" stroke="#08150d" strokeWidth="2.2" />
      </svg>
      {bulbs.map((b, i) => (
        <span
          key={i}
          className="bulb"
          style={{ left: `${b.x * 100}%`, top: `${(b.y / 60) * 100}%`, ['--c' as string]: b.c, animationDelay: `${b.d}s` }}
        />
      ))}
    </div>
  );
}

const XMAS = ['#e23d32', '#f4d96c', '#4fb477', '#ffffff', '#5aa9e6'];

export function burst(power = 1) {
  if (reduced()) return;
  const base = { colors: XMAS, ticks: 260, gravity: 0.9, scalar: 1.1 };
  confetti({ ...base, particleCount: Math.round(120 * power), spread: 100, origin: { y: 0.6 }, startVelocity: 45 });
}

export function sideCannons(duration = 2500) {
  if (reduced()) return;
  const end = Date.now() + duration;
  const shapes = [confetti.shapeFromText({ text: '❄️', scalar: 2 }), confetti.shapeFromText({ text: '⭐', scalar: 2 })];
  (function frame() {
    confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors: XMAS, startVelocity: 65 });
    confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors: XMAS, startVelocity: 65 });
    if (Math.random() < 0.3)
      confetti({ particleCount: 1, angle: 90, spread: 120, origin: { x: Math.random(), y: 0 }, shapes, scalar: 2, gravity: 0.6, startVelocity: 5 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

export function Avatar({ p, size = 'md', ring, className }: { p: Pick<PublicPlayer, 'avatar' | 'color' | 'name'> & { connected?: boolean }; size?: 'sm' | 'md' | 'lg' | 'xl'; ring?: boolean; className?: string }) {
  return (
    <span
      className={cx('avatar', `avatar--${size}`, ring && 'avatar--ring', p.connected === false && 'avatar--away', className)}
      style={{ ['--pc' as string]: p.color }}
      title={p.name}
    >
      <span className="avatar__emoji">{p.avatar}</span>
    </span>
  );
}

/** Animates a number from its previous value */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - (1 - k) ** 3;
      const v = Math.round(a + (b - a) * e);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{shown.toLocaleString('en-US')}</>;
}
