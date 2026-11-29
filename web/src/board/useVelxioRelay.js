import { useEffect, useRef, useState } from 'react';
import { parseSerialSession } from './serial.js';

// Follows the XIAO in Velxio through the Mira Velxio Serial Relay extension
// (tools/serial-relay). The extension answers every request, so Mira can say what is
// missing instead of silently waiting. Whenever Mira cannot see live board output,
// O.1.09 shows unknown availability and claims stay paused, as with the MQTT link.
const POLL_FOLLOWING_MS = 500;
const POLL_IDLE_MS = 3000;
const MISSING_AFTER_MS = 2500;
const MAX_TEXT = 300_000;

export function relayHint({ on, info, missing, following }) {
  if (!on) return null;
  if (!info?.extension) {
    return missing ? 'Relay extension not found. Load tools/serial-relay in edge://extensions, then reload this page.' :
      'Looking for the Velxio relay extension…';
  }
  if (info.error === 'extension-reloaded') return 'The relay extension was reloaded. Reload this page.';
  if (info.error) return 'The relay could not read Velxio. Retrying…';
  if (!info.tabs) return 'Open the Velxio editor in this browser.';
  if (!info.responding) return 'Reload the Velxio tab so the relay can read it.';
  if (info.running === false) return 'The board is stopped in Velxio. Press Run.';
  if (!info.receiving) {
    return info.running ? 'Waiting for Serial output. Keep Velxio’s Serial panel open on the XIAO tab.' :
      'Velxio is open. Upload the firmware, open the Serial panel, and press Run.';
  }
  return following ? 'Following Velxio live' : 'Receiving Velxio Serial. Waiting for the board to boot.';
}

// Live board output is usable only from a Velxio tab whose board is not stopped.
export function isLive(info) {
  return Boolean(info?.extension && !info.error && info.tabs && info.responding && info.receiving && info.running !== false);
}

export function snapshotFromRelay(data) {
  if (typeof data?.text !== 'string' || !data.text || data.text.length > MAX_TEXT) return null;
  // The firmware prints the quiet-meter level whenever it changes (and "unavailable" or
  // "off" when it stops), so the last level in live output is current.
  return parseSerialSession(data.text);
}

const INFO_KEYS = ['extension', 'error', 'tabs', 'responding', 'receiving', 'source', 'panel', 'running'];
const sameInfo = (a, b) => a != null && INFO_KEYS.every((key) => a[key] === b[key]);

export function useVelxioRelay({ initiallyOn, dispatch, nextSession, onFirstSnapshot }) {
  const [on, setOn] = useState(initiallyOn);
  const [info, setInfo] = useState(null);
  const [missing, setMissing] = useState(false);
  const onRef = useRef(on);
  const session = useRef(null);
  const lastKey = useRef('');
  const lastSnapshot = useRef(null);
  const firstSnapshot = useRef(onFirstSnapshot);
  onRef.current = on;
  firstSnapshot.current = onFirstSnapshot;

  // One board session per follow period, so quiet sharing and chat actions stay attached.
  useEffect(() => {
    lastKey.current = '';
    lastSnapshot.current = null;
    if (!on) {
      session.current = null;
      return;
    }
    session.current = ++nextSession.current;
    dispatch({ type: 'BOARD_MODE', session: session.current, relay: true });
  }, [on, dispatch, nextSession]);

  useEffect(() => {
    const apply = (snapshot, live) => {
      const key = `${live}:${snapshot ? JSON.stringify(snapshot) : 'none'}`;
      if (key === lastKey.current) return;
      lastKey.current = key;
      dispatch({ type: 'BOARD_RELAY', session: session.current, snapshot, live });
    };
    const onMessage = (event) => {
      if (event.source !== window || event.origin !== window.location.origin || event.data?.type !== 'mira:velxio-serial') return;
      const data = event.data;
      if (data.ready) {
        setInfo((previous) => previous ?? { extension: true });
        return;
      }
      const next = {
        extension: true,
        error: data.error ?? null,
        tabs: Number(data.tabs) || 0,
        responding: Number(data.responding) || 0,
        receiving: typeof data.text === 'string' && data.text.length > 0,
        source: data.source ?? null,
        panel: Boolean(data.panel),
        running: typeof data.running === 'boolean' ? data.running : null,
      };
      setInfo((previous) => (sameInfo(previous, next) ? previous : next));
      if (!onRef.current || session.current == null) return;
      if (isLive(next)) {
        const snapshot = snapshotFromRelay(data);
        if (snapshot && !lastSnapshot.current) firstSnapshot.current?.();
        // No state yet in live output means the board just (re)booted: wait for it.
        lastSnapshot.current = snapshot;
        apply(snapshot, true);
      } else if (lastSnapshot.current) {
        // Mira lost the live output: keep the last known booker, but occupancy is unknown.
        apply({ ...lastSnapshot.current, occupancy: 'unknown', soundLevel: null }, false);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [dispatch]);

  useEffect(() => {
    const request = () => window.postMessage({ type: 'mira:request-velxio-serial' }, window.location.origin);
    // Browsers slow timers in hidden tabs, so catch up as soon as Mira is shown again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };
    request();
    const timer = window.setInterval(request, on ? POLL_FOLLOWING_MS : POLL_IDLE_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [on]);

  useEffect(() => {
    setMissing(false);
    if (!on || info?.extension) return undefined;
    const timer = window.setTimeout(() => setMissing(true), MISSING_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [on, info?.extension]);

  return { on, setOn, info, missing };
}
