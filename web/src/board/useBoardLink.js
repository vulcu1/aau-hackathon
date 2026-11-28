import { useEffect, useRef } from 'react';
import { openBoardLink } from './client.js';

const POLL_INTERVAL_MS = 750;
const FRESH_MS = 2500;

export function useBoardLink(pairing, dispatch) {
  const active = useRef(null);

  useEffect(() => {
    if (!pairing) return;
    const { code, session } = pairing;
    let link;
    let closed = false;
    let polling = false;
    let claiming = false;
    let revision = 0;
    let latest = null;
    let receivedAt = 0;
    const update = (action) => {
      if (!closed) dispatch({ ...action, session });
    };
    const remember = (snapshot) => {
      latest = snapshot;
      receivedAt = performance.now();
    };

    async function poll() {
      if (!link || polling || claiming || closed) return;
      polling = true;
      const started = revision;
      let snapshot = null;
      try {
        snapshot = await link.status();
      } catch {
        // A missed heartbeat removes board availability from every view.
      } finally {
        polling = false;
      }
      if (started === revision && !closed) {
        remember(snapshot);
        update({ type: 'BOARD_STATUS', snapshot });
      }
    }

    active.current = {
      session,
      async claim(chat) {
        if (closed || claiming) return;
        if (!link || !latest || performance.now() - receivedAt > FRESH_MS) {
          remember(null);
          revision += 1;
          update({ type: 'BOARD_CLAIM_DONE', snapshot: null, chat });
          return;
        }
        claiming = true;
        revision += 1;
        update({ type: 'BOARD_CLAIM_STARTED' });
        let snapshot = null;
        try {
          snapshot = await link.claim(latest.challenge);
        } catch {
          // The request may have reached the board. Wait for a fresh status.
        } finally {
          claiming = false;
        }
        remember(snapshot);
        update({ type: 'BOARD_CLAIM_DONE', snapshot, chat });
      },
    };

    openBoardLink(code).then((opened) => {
      if (closed) opened.close();
      else link = opened;
    }).catch(() => update({
      type: 'BOARD_STATUS',
      snapshot: null,
      error: 'Could not start the board link. Open Mira on localhost or HTTPS and reload.',
    }));
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      closed = true;
      clearInterval(timer);
      active.current = null;
      link?.close();
    };
  }, [pairing, dispatch]);

  return (session, chat) => {
    if (active.current?.session === session) active.current.claim(chat);
    else dispatch({ type: 'BOARD_CLAIM_DONE', session, snapshot: null, chat });
  };
}
