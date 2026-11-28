import { ROOMS, roomStatus, roomTitle, fmt, GHOST_AFTER_MIN, GRACE_MIN } from '../sim/engine.js';
import { href } from '../router.js';

const STEPS = [
  {
    n: '01',
    title: 'Sense',
    text: 'A XIAO ESP32-S3 Sense board in each room works out whether anyone is there. It sends only numbers: present or not, a head count, a noise level.',
  },
  {
    n: '02',
    title: 'Remind',
    text: `If a booked room stays empty for ${GHOST_AFTER_MIN} minutes, Mira asks the booker “Are you still coming?” and gives them ${GRACE_MIN} minutes to reply.`,
  },
  {
    n: '03',
    title: 'Release',
    text: 'No reply and still empty? The booking is released and the next student can claim the room. If anyone walks in, the booking is kept.',
  },
];

function buildingStats(state) {
  const stats = { free: 0, occupied: 0, empty: 0, ghosts: [] };
  for (const r of ROOMS) {
    if (!r.bookable) continue;
    const st = roomStatus(state, r.id);
    if (st.kind === 'free') stats.free += 1;
    else if (st.kind === 'occupied') stats.occupied += 1;
    else if (st.kind === 'booked' || st.kind === 'ghost') stats.empty += 1;
    if (st.kind === 'ghost') stats.ghosts.push(r.id);
  }
  return stats;
}

export default function Home({ state, onShow }) {
  const stats = buildingStats(state);
  const found = state.lostItems.length;

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="kicker">
            <span className="caret">&gt;</span> smart campus room assistant · nexus, klagenfurt
          </p>
          <h1 className="hero-title">
            Booked is not<br />the same as <em>used.</em>
          </h1>
          <p className="lede">
            Industry reports suggest up to 4 in 10 room bookings are no-shows. Mira compares the booking calendar with what is really
            happening in each room, frees up ghost bookings and helps you find a place to study.
          </p>
          <div className="hero-cta">
            <a className="btn primary big" href={href('/map')}>Find a free room</a>
            <a className="btn ghost big" href={href('/lost-found')}>Lost something?</a>
          </div>
        </div>

        <aside className="live-board" aria-label="Nexus right now">
          <p className="live-head">
            <span className="pulse" aria-hidden="true" /> Nexus right now · <b>{fmt(state.now)}</b>
          </p>
          <dl className="live-stats">
            <div className="ls-free"><dt>free</dt><dd>{stats.free}</dd></div>
            <div className="ls-occupied"><dt>in use</dt><dd>{stats.occupied}</dd></div>
            <div className="ls-empty"><dt>booked but empty</dt><dd>{stats.empty}</dd></div>
            <div className="ls-found"><dt>found items</dt><dd>{found}</dd></div>
          </dl>
          {stats.ghosts.length > 0 ? (
            <div className="live-ghosts">
              <p className="eyebrow">probable ghost bookings</p>
              <ul>
                {stats.ghosts.map((id) => (
                  <li key={id}>
                    <button onClick={() => onShow(id)}>{roomTitle(id)} <span aria-hidden="true">→</span></button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="live-note">No ghost bookings right now.</p>
          )}
        </aside>
      </section>

      <section className="steps" aria-labelledby="how">
        <h2 id="how" className="section-head">How Mira works</h2>
        <ol>
          {STEPS.map((s) => (
            <li key={s.n}>
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="features" aria-labelledby="what">
        <h2 id="what" className="section-head">What you can do</h2>
        <div className="feature-grid">
          <a className="feature" href={href('/map')}>
            <p className="eyebrow">live map</p>
            <h3>See every room at Nexus</h3>
            <p>Three floors, coloured by what is really going on: in use, free, or booked with nobody there.</p>
            <span className="feature-go">Open the map →</span>
          </a>
          <a className="feature" href={href('/map')}>
            <p className="eyebrow">assistant</p>
            <h3>Ask in plain language</h3>
            <p>“I need a quiet room for 2, now.” Mira picks a room, explains why, and lets you claim it.</p>
            <span className="feature-go">Ask Mira →</span>
          </a>
          <a className="feature" href={href('/lost-found')}>
            <p className="eyebrow">lost &amp; found</p>
            <h3>Get your things back</h3>
            <p>Report a found item in a room and the last person who booked it gets a notice.</p>
            <span className="feature-go">Browse found items →</span>
          </a>
        </div>
      </section>

      <section className="privacy">
        <div>
          <p className="eyebrow">privacy by design</p>
          <h2>No images or audio ever leave the room.</h2>
        </div>
        <p>
          The board decides on the device whether the room is empty, and sends only a few numbers to Mira. There are no recordings,
          no faces and no names: just <code>present</code>, <code>count</code>, <code>noise</code>.
        </p>
      </section>

      <footer className="foot">
        Infineon Challenge 01 · AAU AI Hackathon 2026. Nexus floor plans are simplified from the AAU campus plan. Bookings, people and
        sensor values in this demo are fictional.
      </footer>
    </div>
  );
}
