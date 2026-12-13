// Tiny WebAudio synth: every sound is generated, no files to load.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('julquiz:muted') === '1';

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const unlockAudio = () => ac();
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('julquiz:muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.7;
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  at?: number;
  slideTo?: number;
  attack?: number;
}

function tone(freq: number, dur: number, o: ToneOpts = {}) {
  const c = ac();
  const t = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
  const peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (o.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, o: { at?: number; gain?: number; freq?: number; q?: number; type?: BiquadFilterType } = {}) {
  const c = ac();
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + (o.at ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.value = o.freq ?? 2000;
  f.Q.value = o.q ?? 1;
  const g = c.createGain();
  g.gain.setValueAtTime(o.gain ?? 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

/** A sleigh bell: inharmonic partials, fast decay */
function bell(at: number, f = 3000, gain = 0.05) {
  tone(f, 0.25, { at, gain, type: 'sine' });
  tone(f * 2.76, 0.18, { at, gain: gain * 0.6 });
  tone(f * 5.4, 0.1, { at, gain: gain * 0.3 });
  noise(0.06, { at, gain: gain * 1.5, freq: 7000, q: 4 });
}

const N = (semis: number) => 523.25 * 2 ** (semis / 12); // C5 based

export const sfx = {
  jingle() {
    for (let i = 0; i < 10; i++) bell(i * 0.055 + Math.random() * 0.03, 2600 + Math.random() * 900, 0.04);
  },
  join() {
    [0, 4, 7, 12].forEach((s, i) => tone(N(s + 12), 0.25, { at: i * 0.06, type: 'triangle', gain: 0.12 }));
    sfx.jingle();
  },
  pop() {
    tone(660, 0.12, { slideTo: 1320, type: 'sine', gain: 0.16 });
  },
  tick(urgent = false) {
    tone(urgent ? 1600 : 1100, 0.06, { type: 'square', gain: urgent ? 0.07 : 0.04 });
    noise(0.03, { freq: 3000, gain: 0.05 });
  },
  whoosh() {
    const c = ac();
    const t = c.currentTime;
    const src = c.createBufferSource();
    if (!noiseBuf) noise(0.01, { gain: 0.0001 });
    src.buffer = noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(4000, t + 0.45);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(f).connect(g).connect(master!);
    src.start(t);
    src.stop(t + 0.6);
  },
  go() {
    sfx.whoosh();
    [0, 7, 12].forEach((s) => tone(N(s), 0.5, { at: 0.12, type: 'triangle', gain: 0.1 }));
  },
  countdown(n: number) {
    tone(n === 0 ? N(12) : N(7), n === 0 ? 0.5 : 0.18, { type: 'triangle', gain: 0.14 });
  },
  drumroll(ms = 900) {
    const hits = Math.floor(ms / 35);
    for (let i = 0; i < hits; i++) noise(0.05, { at: i * 0.035, gain: 0.05 + (i / hits) * 0.12, freq: 900, q: 0.8 });
    return ms;
  },
  reveal() {
    noise(0.9, { gain: 0.18, freq: 6000, type: 'highpass', q: 0.5 });
    [0, 4, 7, 12, 16].forEach((s, i) => tone(N(s), 0.9, { at: i * 0.03, type: 'triangle', gain: 0.08 }));
    sfx.jingle();
  },
  fanfare() {
    const seq: [number, number, number][] = [
      [0, 0, 0.15],
      [4, 0.15, 0.15],
      [7, 0.3, 0.15],
      [12, 0.45, 0.6],
      [7, 0.75, 0.12],
      [12, 0.9, 0.9],
    ];
    seq.forEach(([s, at, d]) => {
      tone(N(s), d, { at, type: 'sawtooth', gain: 0.05 });
      tone(N(s) * 2, d, { at, type: 'triangle', gain: 0.07 });
    });
    setTimeout(() => sfx.jingle(), 900);
  },
  sad() {
    tone(N(-5), 0.3, { type: 'triangle', gain: 0.1, slideTo: N(-7) });
    tone(N(-8), 0.6, { at: 0.3, type: 'triangle', gain: 0.1, slideTo: N(-12) });
  },
};
