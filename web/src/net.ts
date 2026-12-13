import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, PublicState, ServerMsg } from '../../shared/protocol';

export function wsBase() {
  const env = import.meta.env.VITE_WS_URL as string | undefined;
  if (env) return env.replace(/\/$/, '');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  // dev: separate wrangler dev server; prod: the same Cloudflare worker serves the page and the sockets
  return import.meta.env.DEV ? `${proto}//${location.hostname}:8788` : `${proto}//${location.host}`;
}

export function publicBase() {
  const env = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  return (env || location.origin).replace(/\/$/, '');
}

export type Status = 'connecting' | 'open' | 'closed';

interface Opts {
  code: string | null;
  role: 'host' | 'player';
  hostKey?: string;
  onMessage?: (m: ServerMsg) => void;
  onOpen?: (send: (m: ClientMsg) => void) => void;
}

/**
 * Clock offset so every screen's countdown agrees with the server.
 * NTP-style: probe the server a few times and trust the fastest round trip,
 * so one slow message on bad wifi can't make a countdown jump.
 */
let clockOffset = 0;
let synced = false;
const samples: { rtt: number; offset: number }[] = [];
export const serverNow = () => Date.now() + clockOffset;

function addTimeSample(c: number, s: number) {
  const now = Date.now();
  const rtt = now - c;
  if (rtt < 0 || rtt > 10000) return;
  samples.push({ rtt, offset: s + rtt / 2 - now });
  if (samples.length > 12) samples.shift();
  clockOffset = samples.reduce((best, x) => (x.rtt < best.rtt ? x : best)).offset;
  synced = true;
}

export function useRoom({ code, role, hostKey, onMessage, onOpen }: Opts) {
  const [state, setState] = useState<PublicState | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const wsRef = useRef<WebSocket | null>(null);
  const cb = useRef({ onMessage, onOpen });
  cb.current = { onMessage, onOpen };

  const send = useCallback((m: ClientMsg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  useEffect(() => {
    if (!code) return;
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    const connect = () => {
      if (stopped) return;
      clearTimeout(timer);
      setStatus('connecting');
      const qs = new URLSearchParams({ role });
      if (hostKey) qs.set('key', hostKey);
      const ws = new WebSocket(`${wsBase()}/room/${code}/ws?${qs}`);
      wsRef.current = ws;

      ws.onopen = () => {
        retry = 0;
        setStatus('open');
        cb.current.onOpen?.(send);
        clearInterval(ping);
        const probe = () => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: 'time', c: Date.now() }));
        [0, 250, 600, 1200, 2500].forEach((ms) => setTimeout(probe, ms));
        // a time probe every 15s doubles as the keep-alive
        ping = setInterval(probe, 15000);
      };
      ws.onmessage = (ev) => {
        let m: ServerMsg;
        try {
          m = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (m.t === 'time') return addTimeSample(m.c, m.s);
        if (m.t === 'state') {
          if (!synced) clockOffset = m.s.now - Date.now(); // rough until the first probe returns
          setState(m.s);
        }
        cb.current.onMessage?.(m);
      };
      ws.onclose = (ev) => {
        clearInterval(ping);
        if (wsRef.current !== ws) return;
        setStatus('closed');
        if (stopped || ev.code === 4001) return;
        const delay = Math.min(5000, 400 * 2 ** retry++);
        timer = setTimeout(connect, delay);
      };
      ws.onerror = () => ws.close();
    };

    // phones drop sockets in the background; reconnect as soon as they come back
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        retry = 0;
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [code, role, hostKey, send]);

  return { state, status, send };
}

/** Re-renders at ~15fps while active, returning server-synced time */
export function useServerClock(active: boolean) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 66) {
        last = t;
        setNow(serverNow());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return now;
}
