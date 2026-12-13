import { DurableObject } from 'cloudflare:workers';
import { AVATARS, GAMES, PLAYER_COLORS, REACTIONS, gameById, type GameId } from '../../shared/games';
import {
  MAX_POINTS,
  MIN_POINTS,
  PREROLL_MS,
  revealUnlocksAt,
  type ClientMsg,
  type HostAction,
  type Phase,
  type PublicState,
  type ServerMsg,
} from '../../shared/protocol';
import { QUESTIONS } from './questions';

export interface Env {
  ROOM: DurableObjectNamespace<Room>;
}

const CODE_RE = /^[A-Z]{4}$/;

/**
 * A random question order that doesn't feel patterned:
 * never more than 3 of the same answer in a row, and never (nearly) A,B,A,B.
 */
function shuffledOrder(gameId: GameId): number[] {
  const qs = QUESTIONS[gameId];
  let best: number[] = qs.map((_, i) => i);
  for (let attempt = 0; attempt < 500; attempt++) {
    const idx = qs.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    let run = 1;
    let maxRun = 1;
    let switches = 0;
    for (let i = 1; i < idx.length; i++) {
      const same = qs[idx[i]].answer === qs[idx[i - 1]].answer;
      run = same ? run + 1 : 1;
      maxRun = Math.max(maxRun, run);
      if (!same) switches++;
    }
    best = idx;
    if (maxRun <= 3 && switches <= idx.length - 3) break;
  }
  return best;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/([A-Za-z]{4})\/ws$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a websocket', { status: 426 });
      const code = m[1].toUpperCase();
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      const fwd = new URL(req.url);
      fwd.searchParams.set('code', code);
      return stub.fetch(new Request(fwd.toString(), req));
    }
    if (url.pathname === '/health') return new Response('God jul! 🎄');
    return new Response('Not found', { status: 404 });
  },
};

interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
  /** right answers this session */
  correct: number;
  lastDelta: number;
  joinedAt: number;
}

interface LiveQuestion {
  qid: number;
  index: number;
  startsAt: number;
  deadline: number;
  answers: Record<string, { choice: 0 | 1; at: number }>;
}

interface RevealData {
  correct: 0 | 1;
  deltas: Record<string, number>;
}

interface RoomState {
  code: string;
  hostKey: string | null;
  phase: Phase;
  duration: number;
  players: Player[];
  gameId: GameId | null;
  played: Partial<Record<GameId, boolean>>;
  /** next question index for a game left part-way, so it resumes instead of re-scoring */
  progress: Partial<Record<GameId, number>>;
  /** questions revealed this session (the 30 in 13/30) */
  asked: number;
  /** shuffled question order per game, fixed once a game starts so a resume keeps it */
  order: Partial<Record<GameId, number[]>>;
  q: LiveQuestion | null;
  reveal: RevealData | null;
  seq: number;
}

interface Attachment {
  role: 'host' | 'player';
  pid: string | null;
  lastReact: number;
}

const fresh = (code: string): RoomState => ({
  code,
  hostKey: null,
  phase: 'lobby',
  duration: 15,
  players: [],
  gameId: null,
  played: {},
  progress: {},
  asked: 0,
  order: {},
  q: null,
  reveal: null,
  seq: 0,
});

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const uid = () => crypto.randomUUID().slice(0, 8);
const cleanName = (raw: unknown) =>
  String(raw ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);

export class Room extends DurableObject<Env> {
  s: RoomState = fresh('');

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // keep-alive pings are answered without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomState>('s');
      if (saved) this.s = { ...fresh(saved.code), ...saved, progress: saved.progress ?? {}, asked: saved.asked ?? 0, order: saved.order ?? {} };
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const code = url.searchParams.get('code') ?? '';
    if (!CODE_RE.test(code)) return new Response('Bad room', { status: 400 });
    if (!this.s.code) this.s.code = code;

    const role = url.searchParams.get('role') === 'host' ? 'host' : 'player';
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);

    if (role === 'host') {
      const key = url.searchParams.get('key') ?? '';
      if (!this.s.hostKey && key.length >= 8) {
        this.s.hostKey = key;
        await this.save();
      }
      if (this.s.hostKey !== key) {
        this.sendTo(server, { t: 'error', code: 'not-host', msg: 'Someone else is already hosting this room.' });
        server.close(4001, 'not-host');
        return new Response(null, { status: 101, webSocket: client });
      }
    }

    server.serializeAttachment({ role, pid: null, lastReact: 0 } satisfies Attachment);
    this.sendTo(server, { t: 'state', s: this.view(null) });
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- socket lifecycle ----------

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    const att = ws.deserializeAttachment() as Attachment;

    switch (msg.t) {
      case 'time':
        return this.sendTo(ws, { t: 'time', c: Number(msg.c) || 0, s: Date.now() });
      case 'ping':
        return this.sendTo(ws, { t: 'pong' });
      case 'join':
        return this.onJoin(ws, att, msg.name);
      case 'answer':
        return this.onAnswer(att, msg.qid, msg.choice);
      case 'react':
        return this.onReact(ws, att, msg.emoji);
      case 'avatar':
        return this.onAvatar(att);
      case 'host':
        if (att.role !== 'host') return;
        return this.onHost(msg);
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {}
    // connected flags changed; also an absent player may have been the last one not answering
    await this.maybeAutoReveal();
    this.broadcast();
  }

  async webSocketError() {
    this.broadcast();
  }

  async alarm() {
    if (this.s.phase === 'question' && this.s.q && Date.now() >= this.s.q.deadline - 100) {
      this.doReveal();
      await this.save();
      this.broadcast();
    }
  }

  // ---------- player actions ----------

  async onJoin(ws: WebSocket, att: Attachment, rawName: string) {
    const name = cleanName(rawName);
    if (name.length < 1) return this.sendTo(ws, { t: 'error', code: 'bad-name', msg: 'Type a name first 🙂' });

    let p = this.s.players.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!p) {
      const takenAvatars = new Set(this.s.players.map((x) => x.avatar));
      const free = AVATARS.filter((a) => !takenAvatars.has(a));
      p = {
        id: uid(),
        name,
        avatar: pick(free.length ? free : AVATARS),
        color: PLAYER_COLORS[this.s.players.length % PLAYER_COLORS.length],
        score: 0,
        correct: 0,
        lastDelta: 0,
        joinedAt: Date.now(),
      };
      this.s.players.push(p);
      await this.save();
    }
    att.pid = p.id;
    att.role = 'player';
    ws.serializeAttachment(att);
    this.sendTo(ws, { t: 'joined', id: p.id, name: p.name });
    this.broadcast();
  }

  async onAnswer(att: Attachment, qid: number, choice: 0 | 1) {
    const q = this.s.q;
    if (!att.pid || this.s.phase !== 'question' || !q || q.qid !== qid) return;
    if (choice !== 0 && choice !== 1) return;
    if (q.answers[att.pid]) return;
    const now = Date.now();
    if (now < q.startsAt - 250 || now > q.deadline + 400) return;
    q.answers[att.pid] = { choice, at: Math.max(now, q.startsAt) };
    await this.maybeAutoReveal();
    await this.save();
    this.broadcast();
  }

  onReact(ws: WebSocket, att: Attachment, emoji: string) {
    if (!att.pid || !REACTIONS.includes(emoji)) return;
    const now = Date.now();
    if (now - att.lastReact < 350) return;
    att.lastReact = now;
    ws.serializeAttachment(att);
    const p = this.player(att.pid);
    if (!p) return;
    const msg: ServerMsg = { t: 'reaction', emoji, name: p.name, color: p.color, key: now + Math.random() };
    for (const sock of this.ctx.getWebSockets()) {
      const a = sock.deserializeAttachment() as Attachment | null;
      if (a?.role === 'host') this.sendTo(sock, msg);
    }
  }

  async onAvatar(att: Attachment) {
    const p = att.pid ? this.player(att.pid) : null;
    if (!p) return;
    const taken = new Set(this.s.players.map((x) => x.avatar));
    const free = AVATARS.filter((a) => !taken.has(a));
    p.avatar = pick(free.length ? free : AVATARS.filter((a) => a !== p.avatar));
    await this.save();
    this.broadcast();
  }

  // ---------- host actions ----------

  async onHost(msg: HostAction) {
    const s = this.s;
    switch (msg.a) {
      case 'next':
        this.next();
        break;
      case 'reveal':
        if (s.phase === 'question' && this.canReveal()) this.doReveal();
        break;
      case 'selectGame': {
        // finished games are locked; never switch games mid-question
        if (!gameById(msg.gameId) || s.played[msg.gameId]) return;
        if (s.phase === 'question' || s.phase === 'reveal') return;
        this.pickGame(msg.gameId);
        break;
      }
      case 'menu':
        this.toMenu();
        break;
      case 'lobby':
        this.clearQuestion();
        s.phase = 'lobby';
        break;
      case 'final':
        // the podium only after all three games
        if (!GAMES.every((g) => s.played[g.id])) return;
        this.clearQuestion();
        s.phase = 'final';
        break;
      case 'resetScores':
        for (const p of s.players) Object.assign(p, { score: 0, correct: 0, lastDelta: 0 });
        s.asked = 0;
        s.played = {};
        s.progress = {};
        s.order = {};
        this.clearQuestion();
        s.gameId = null;
        s.phase = 'lobby';
        break;
      case 'resetAll':
        for (const sock of this.ctx.getWebSockets()) {
          const a = sock.deserializeAttachment() as Attachment | null;
          if (a?.role === 'player') {
            this.sendTo(sock, { t: 'error', code: 'kicked', msg: 'The host started a fresh party.' });
            a.pid = null;
            sock.serializeAttachment(a);
          }
        }
        Object.assign(s, { ...fresh(s.code), hostKey: s.hostKey, duration: s.duration });
        await this.ctx.storage.deleteAlarm();
        break;
      case 'kick': {
        s.players = s.players.filter((p) => p.id !== msg.playerId);
        for (const sock of this.ctx.getWebSockets()) {
          const a = sock.deserializeAttachment() as Attachment | null;
          if (a?.pid === msg.playerId) {
            this.sendTo(sock, { t: 'error', code: 'kicked', msg: 'The host removed you. Join again with a new name.' });
            a.pid = null;
            sock.serializeAttachment(a);
          }
        }
        await this.maybeAutoReveal();
        break;
      }
      case 'duration':
        s.duration = Math.min(60, Math.max(5, Math.round(msg.seconds)));
        break;
    }
    await this.save();
    this.broadcast();
  }

  next() {
    const s = this.s;
    const qs = s.gameId ? QUESTIONS[s.gameId] : [];
    switch (s.phase) {
      case 'lobby':
        s.phase = 'menu';
        break;
      case 'intro': {
        const at = (s.gameId && s.progress[s.gameId]) || 0;
        if (at < qs.length) this.startQuestion(at);
        else this.finishGame();
        break;
      }
      case 'question':
        if (this.canReveal()) this.doReveal();
        break;
      case 'reveal':
        if (s.q && s.q.index + 1 < qs.length) this.startQuestion(s.q.index + 1);
        else this.finishGame();
        break;
      case 'standings':
      case 'final':
        this.toMenu();
        break;
      case 'menu': {
        const nextGame = GAMES.find((g) => !s.played[g.id]);
        if (nextGame) this.pickGame(nextGame.id);
        else s.phase = 'final';
        break;
      }
    }
  }

  pickGame(gameId: GameId) {
    const s = this.s;
    s.gameId = gameId;
    // a fresh start gets a fresh shuffle; a paused game keeps its order
    if (!s.progress[gameId] || !s.order[gameId]) s.order[gameId] = shuffledOrder(gameId);
    s.phase = 'intro';
    s.q = null;
    s.reveal = null;
  }

  questionAt(gameId: GameId, index: number) {
    const order = this.s.order[gameId];
    return QUESTIONS[gameId][order?.[index] ?? index];
  }

  /** manual reveal (button, R, Space) is locked for the first seconds of a question */
  canReveal() {
    return !!this.s.q && Date.now() >= revealUnlocksAt(this.s.q.startsAt);
  }

  finishGame() {
    if (this.s.gameId) this.s.played[this.s.gameId] = true;
    this.clearQuestion();
    this.s.phase = 'standings';
  }

  toMenu() {
    const s = this.s;
    // left on the last reveal: that game is done
    if (s.gameId && (s.progress[s.gameId] ?? 0) >= QUESTIONS[s.gameId].length) s.played[s.gameId] = true;
    this.clearQuestion();
    s.phase = 'menu';
  }

  clearQuestion() {
    this.s.q = null;
    this.s.reveal = null;
    for (const p of this.s.players) p.lastDelta = 0;
    this.ctx.storage.deleteAlarm();
  }

  startQuestion(index: number) {
    const s = this.s;
    const startsAt = Date.now() + PREROLL_MS;
    s.q = { qid: ++s.seq, index, startsAt, deadline: startsAt + s.duration * 1000, answers: {} };
    s.reveal = null;
    s.phase = 'question';
    for (const p of s.players) p.lastDelta = 0;
    this.ctx.storage.setAlarm(s.q.deadline);
  }

  doReveal() {
    const s = this.s;
    const q = s.q;
    if (!q || !s.gameId) return;
    const question = this.questionAt(s.gameId, q.index);
    const span = Math.max(1, q.deadline - q.startsAt);
    const deltas: Record<string, number> = {};
    for (const p of s.players) {
      const a = q.answers[p.id];
      if (a && a.choice === question.answer) {
        const frac = Math.min(1, Math.max(0, (a.at - q.startsAt) / span));
        const base = Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * frac);
        // speed is the only bonus: 1000 for instant, down to 500 at the buzzer
        p.correct = (p.correct ?? 0) + 1;
        deltas[p.id] = base;
        p.score += base;
        p.lastDelta = base;
      } else {
        p.lastDelta = 0;
        deltas[p.id] = 0;
      }
    }
    s.reveal = { correct: question.answer, deltas };
    s.asked = (s.asked ?? 0) + 1;
    s.progress[s.gameId] = q.index + 1;
    s.phase = 'reveal';
    this.ctx.storage.deleteAlarm();
  }

  async maybeAutoReveal() {
    const s = this.s;
    if (s.phase !== 'question' || !s.q) return;
    const live = this.connectedIds();
    const present = s.players.filter((p) => live.has(p.id));
    if (present.length === 0) return;
    if (present.every((p) => s.q!.answers[p.id])) {
      this.doReveal();
      await this.save();
    }
  }

  // ---------- helpers ----------

  player(id: string) {
    return this.s.players.find((p) => p.id === id);
  }

  connectedIds() {
    const ids = new Set<string>();
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const a = sock.deserializeAttachment() as Attachment | null;
      if (a?.pid) ids.add(a.pid);
    }
    return ids;
  }

  view(pid: string | null): PublicState {
    const s = this.s;
    const live = this.connectedIds();
    const q = s.q;
    const question = q && s.gameId ? this.questionAt(s.gameId, q.index) : null;
    const revealed = s.phase === 'reveal' && s.reveal;
    return {
      code: s.code,
      phase: s.phase,
      duration: s.duration,
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        score: p.score,
        lastDelta: p.lastDelta,
        correct: p.correct ?? 0,
        connected: live.has(p.id),
      })),
      gameId: s.gameId,
      played: s.played,
      progress: s.progress,
      asked: s.asked,
      q:
        q && question && s.gameId
          ? {
              qid: q.qid,
              index: q.index,
              total: QUESTIONS[s.gameId].length,
              text: question.text,
              image: question.image,
              credit: question.credit,
              imageWide: question.wide,
              startsAt: q.startsAt,
              deadline: q.deadline,
              answered: Object.keys(q.answers),
            }
          : null,
      reveal:
        revealed && q && question
          ? {
              correct: s.reveal!.correct,
              note: question.note,
              deltas: s.reveal!.deltas,
              picks: Object.fromEntries(Object.entries(q.answers).map(([id, a]) => [id, a.choice])),
              times: Object.fromEntries(Object.entries(q.answers).map(([id, a]) => [id, a.at - q.startsAt])),
            }
          : null,
      you: pid ? { id: pid, choice: q?.answers[pid]?.choice ?? null } : null,
      now: Date.now(),
    };
  }

  broadcast() {
    for (const sock of this.ctx.getWebSockets()) {
      const a = sock.deserializeAttachment() as Attachment | null;
      this.sendTo(sock, { t: 'state', s: this.view(a?.pid ?? null) });
    }
  }

  sendTo(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {}
  }

  async save() {
    await this.ctx.storage.put('s', this.s);
  }
}
