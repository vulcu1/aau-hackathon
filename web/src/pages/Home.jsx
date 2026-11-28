import { useEffect, useState } from 'react';
import { ROOMS, roomStatus, roomCode, fmt, sameDay, freeUntilText, GHOST_AFTER_MIN, GRACE_MIN } from '../sim/engine.js';
import { href } from '../router.js';
import Icon from '../components/Icon.jsx';

const todayNext = (state, st) => (st.next && sameDay(st.next.start, state.now) ? st.next.start : Infinity);

const PROBLEM_ORDER = { ghost: 0, unknown: 1, booked: 2 };

// A departure-board view of Nexus: rooms that need attention first, then the best free rooms.
function boardRows(state) {
  const problems = [];
  const free = [];
  const totals = { free: 0, occupied: 0, empty: 0 };
  for (const r of ROOMS) {
    if (!r.bookable) continue;
    const st = roomStatus(state, r.id);
    if (st.kind === 'occupied') totals.occupied += 1;
    if (st.kind === 'free') {
      totals.free += 1;
      free.push({ r, st });
    }
    if (st.kind === 'ghost' || st.kind === 'booked') totals.empty += 1;
    if (st.kind === 'ghost') {
      problems.push({ id: r.id, kind: 'ghost', label: 'Probable ghost booking',
        detail: st.board ? `${st.owner} · grace period running` : `${st.booking.by} · released at ${fmt(st.releaseAt)} if no reply` });
    } else if (st.kind === 'booked') {
      problems.push({ id: r.id, kind: 'booked', label: 'Booked, nobody here',
        detail: st.board ? `${st.owner ?? 'Group 7'} · reserved` : `${st.booking.by} · empty for ${st.emptyMin} min` });
    } else if (st.kind === 'unknown') {
      problems.push({ id: r.id, kind: 'unknown', label: 'Availability unknown', detail: 'Waiting for the XIAO' });
    }
  }
  problems.sort((a, b) => PROBLEM_ORDER[a.kind] - PROBLEM_ORDER[b.kind]);
  const freeRows = free
    .sort((a, b) => Number(!!b.st.released) - Number(!!a.st.released) || todayNext(state, b.st) - todayNext(state, a.st))
    .slice(0, 3)
    .map(({ r, st }) => ({
      id: r.id,
      kind: 'free',
      label: 'Free now',
      detail: st.board ? 'Released, ready to claim' : st.released ? `Released at ${fmt(st.released.releasedAt)}` :
        `Free ${freeUntilText(state, st)}`,
    }));
  return { rows: [...problems.slice(0, 3), ...freeRows], totals };
}

// The 15-minute story draws itself once when it scrolls into view. Visible by default.
function useTrackPlayback() {
  const [phase, setPhase] = useState('idle');
  const [node, setNode] = useState(null);
  useEffect(() => {
    if (!node || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setPhase('armed');
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setPhase('play');
        io.disconnect();
      }
    }, { threshold: 0.35 });
    io.observe(node);
    return () => io.disconnect();
  }, [node]);
  return [setNode, phase === 'idle' ? '' : phase === 'armed' ? 'armed' : 'armed play'];
}

export default function Home({ state, onShow }) {
  const { rows, totals } = boardRows(state);
  const [trackRef, trackPhase] = useTrackPlayback();

  return (
    <div className="home">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <h1 className="hero-title" id="hero-title">
            Booked is not
            <br />
            the same as <em>used.</em>
          </h1>
          <p className="hero-lede">
            Industry reports suggest up to 4 in 10 room bookings are no-shows. Mira compares the booking calendar with what is really
            happening in each room, frees up ghost bookings and helps you find a place to study.
          </p>
          <div className="hero-cta">
            <a className="btn primary big" href={href('/map')}>
              Find a free room
              <Icon name="arrowRight" className="go" />
            </a>
            <a className="btn big" href={href('/lost-found')}>Lost something?</a>
          </div>
        </div>

        <section className="board" aria-labelledby="board-title">
          <header className="board-head">
            <h2 id="board-title">Nexus right now</h2>
            <time>{fmt(state.now)}</time>
          </header>
          <ul className="board-rows">
            {rows.map((row) => (
              <li key={row.id}>
                <button className="board-row" onClick={() => onShow(row.id)}>
                  <span className={`mark mark-${row.kind}`} aria-hidden="true" />
                  <span className="board-code">{roomCode(row.id)}</span>
                  <span>
                    <span className="board-state">{row.label}</span>
                    <span className="board-detail">{row.detail}</span>
                  </span>
                  <Icon name="arrowRight" className="go" />
                </button>
              </li>
            ))}
          </ul>
          <p className="board-foot">
            <b>{totals.free}</b> free · <b>{totals.occupied}</b> in use · <b>{totals.empty}</b> booked but empty · <b>{state.lostItems.length}</b> found items
          </p>
        </section>
      </section>

      <section className="process" aria-labelledby="how">
        <div className="process-intro">
          <h2 id="how" className="section-head">From ghost booking to free room in {GHOST_AFTER_MIN + GRACE_MIN} minutes.</h2>
          <p>If anyone walks in, or the booker answers the reminder, the booking is kept.</p>
          <p className="note">In O.1.09, the XIAO can estimate whether the room is occupied and measure a relative sound level. Other rooms use simulated data.</p>
        </div>
        <ol className={`track ${trackPhase}`} ref={trackRef}>
          <li className="stop">
            <time>0 min</time>
            <h3>Booked, but empty</h3>
            <p>Group 7 holds O.1.09. The room sensor sees nobody arrive.</p>
          </li>
          <li className="stop">
            <time>{GHOST_AFTER_MIN} min</time>
            <h3>Mira checks in</h3>
            <p>Group 7 gets “Are you still coming?” and {GRACE_MIN} minutes to reply.</p>
          </li>
          <li className="stop">
            <time>{GHOST_AFTER_MIN + GRACE_MIN} min</time>
            <h3>Released</h3>
            <p>No reply and still empty: the booking is released and Lena can claim the room.</p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="what">
        <h2 id="what" className="section-head index-head">What you can do</h2>
        <nav className="index" aria-label="Mira features">
          <a className="index-row" href={href('/map')}>
            <h3>See every room at Nexus</h3>
            <p>Three floors, coloured by what is really going on: in use, free, or booked with nobody there.</p>
            <Icon name="arrowRight" className="go" size={44} />
          </a>
          <a className="index-row" href={href('/map')}>
            <h3>Ask in plain language</h3>
            <p>Find a room that fits your group, or ask whether a host has opened a seat for quiet study.</p>
            <Icon name="arrowRight" className="go" size={44} />
          </a>
          <a className="index-row" href={href('/lost-found')}>
            <h3>Get your things back</h3>
            <p>Report a found item in a room and the last person who booked it gets a notice.</p>
            <Icon name="arrowRight" className="go" size={44} />
          </a>
        </nav>
      </section>

      <section className="privacy" aria-labelledby="privacy-title">
        <div>
          <h2 id="privacy-title">No images or audio ever leave the room.</h2>
          <p>
            The XIAO processes camera frames and audio samples in memory. Mira receives the room's occupancy status, booking state, and
            relative sound level.
          </p>
        </div>
        <ol className="flow" aria-label="What leaves the room">
          <li className="flow-step">
            <span className="icons"><Icon name="camera" /><Icon name="mic" /></span>
            <b>Camera and microphone</b>
            <span>Frames and audio samples stay in the board's memory.</span>
          </li>
          <li className="flow-arrow" aria-hidden="true"><Icon name="arrowRight" /></li>
          <li className="flow-step">
            <span className="icons"><Icon name="board" /></span>
            <b>XIAO ESP32-S3 Sense</b>
            <span>Decides on the device: empty, occupied or unknown.</span>
          </li>
          <li className="flow-arrow" aria-hidden="true"><Icon name="arrowRight" /></li>
          <li className="flow-step mira">
            <span className="icons" aria-hidden="true"><b>Mira<em className="brand-dot">.</em></b></span>
            <b>What Mira receives</b>
            <span><code>occupancy</code> <code>booking</code> <code>sound level</code></span>
          </li>
        </ol>
      </section>

      <footer className="foot">
        Infineon Challenge 01 · AAU AI Hackathon 2026. Nexus floor plans are simplified from the AAU campus plan. Bookings, people and
        sensor values in this demo are fictional.
      </footer>
    </div>
  );
}
