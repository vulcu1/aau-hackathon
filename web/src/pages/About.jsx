import { href } from '../router.js';
import Icon from '../components/Icon.jsx';

// Facts on this page come from firmware/AskTheRoom (RoomLogic.h, BoardLink.h, QuietMeter.h),
// firmware/README.md, docs/demo-runbook.md and web/src/board. Keep them in sync when those change.

const STATES = [
  { id: 'reserved', name: 'Reserved', text: 'Group 7 holds O.1.09.' },
  { id: 'grace', name: 'Grace', text: 'Empty for 10 s: the booker gets a reminder.' },
  { id: 'released', name: 'Released', text: 'Still empty after 5 s more.' },
  { id: 'claimed', name: 'Claimed', text: 'Lena’s claim, approved by the board.' },
];

const VERIFIED = [
  ['No-show', 'Release after the reminder, Lena’s claim confirmed, a repeat claim refused.'],
  ['Arrival during grace', 'Group 7 keeps the booking and Lena’s claim is refused.'],
  ['Uncertain reading', 'An unknown reading cancels the grace period; the booking stays.'],
  ['Camera replay', 'Prerecorded frames decoded on the XIAO: empty leads to a claim, an arrival protects the booking.'],
  ['Quiet meter', 'Velxio’s test tone read 85/100 in Serial and in Mira over MQTT.'],
  ['Mira + board', 'Claims from the chat and the room panel, and “Availability unknown” when the board stops.'],
];

export default function About() {
  return (
    <div className="about">
      <header className="page-head">
        <div>
          <h1 className="page-title">About Mira</h1>
          <p className="page-sub">
            A room assistant for Nexus that compares the booking calendar with what a sensor board actually sees, and lets the board make the
            booking decision.
          </p>
        </div>
      </header>

      {/* PHOTOS: the Nexus photos in /public/photos were found via Google and are not licensed to us.
          Replace them with the team's own photos (or get permission and credit them) before publishing the site. */}
      <section className="about-place" aria-label="Where Nexus is">
        <figure className="about-photo">
          <img
            src="/photos/nexus-aerial.webp"
            width="2000"
            height="1062"
            alt="Aerial view of the Nexus building, a white three-storey block among trees, with the mountains around Klagenfurt behind it."
            fetchpriority="high"
          />
        </figure>
        <div className="about-map">
          <iframe
            title="Map: Nexus at the University of Klagenfurt"
            src="https://www.google.com/maps?q=NEXUS+powered+by+K%C3%A4rntner+Sparkasse%2C+Klagenfurt&z=17&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
        <p className="about-place-caption">
          Nexus, Klagenfurt. Every room in the demo is on its three floors.{' '}
          <a href="https://www.google.com/maps/search/?api=1&query=NEXUS+powered+by+K%C3%A4rntner+Sparkasse%2C+Klagenfurt" target="_blank" rel="noreferrer">
            Open in Google Maps
          </a>
        </p>
      </section>

      <section className="about-intro">
        <h2 className="section-head">Why Nexus needs it</h2>
        <div className="about-intro-body">
          <p>
            A room at Nexus can be booked by a group that never arrives. The calendar says the room is taken;
            the room is empty. Mira closes that gap: it checks whether anyone is really there, gives the booker a fair chance to answer, and
            only then frees the room for the next student.
          </p>
          <div className="about-photos">
            <figure>
              <img src="/photos/nexus-study-area.webp" width="1200" height="801" loading="lazy" alt="A bright open study area at Nexus with chairs, round tables, sofas and a phone booth." />
            </figure>
            <figure>
              <img src="/photos/nexus-atrium.webp" width="1200" height="801" loading="lazy" alt="The Nexus atrium with wooden benches and tables, a staircase on the left and a café counter on the right." />
            </figure>
          </div>
        </div>
      </section>

      <section className="arch" aria-labelledby="arch-title">
        <h2 id="arch-title" className="section-head">How the pieces fit</h2>
        <ol className="arch-flow">
          <li className="arch-node">
            <span className="arch-icon"><Icon name="board" size={22} /></span>
            <h3>XIAO ESP32-S3 Sense</h3>
            <p>One board per room; the demo has one, for O.1.09. Camera and microphone input, and the booking rules.</p>
            <ul>
              <li>Occupancy: empty, occupied or unknown</li>
              <li>Relative sound level, 0–100</li>
              <li>Arduino-ESP32 3.3.5, runs in Velxio</li>
            </ul>
          </li>
          <li className="arch-link" aria-hidden="true">
            <span>signed MQTT</span>
            <Icon name="arrowRight" />
          </li>
          <li className="arch-node">
            <span className="arch-icon"><Icon name="link" size={22} /></span>
            <h3>Board link</h3>
            <p>A pairing code printed in Serial connects one board run to one browser.</p>
            <ul>
              <li>Public demo broker (EMQX)</li>
              <li>HMAC-SHA256 on every message</li>
              <li>Status every 750 ms</li>
            </ul>
          </li>
          <li className="arch-link" aria-hidden="true">
            <span>status · claims</span>
            <Icon name="arrowRight" />
          </li>
          <li className="arch-node mira">
            <span className="arch-icon"><b>Mira<em className="brand-dot">.</em></b></span>
            <h3>Mira in the browser</h3>
            <p>Map, assistant, room details, bookings and lost &amp; found. React and Vite, no server.</p>
            <ul>
              <li>O.1.09 follows the board</li>
              <li>Other rooms are simulated</li>
              <li>Works without the board</li>
            </ul>
          </li>
        </ol>
      </section>

      <section className="rules" aria-labelledby="rules-title">
        <div className="rules-intro">
          <h2 id="rules-title" className="section-head">The board decides the booking</h2>
          <p>
            The XIAO runs the booking rules itself; Mira only asks. Times are shortened for the demo: 10 seconds on the board stand for the
            10 minutes a real room would wait.
          </p>
        </div>
        <div className="machine">
          <ol className="machine-main">
            {STATES.map((s, i) => (
              <li key={s.id} className={`state state-${s.id}`}>
                <b>{s.name}</b>
                <span>{s.text}</span>
                {i < STATES.length - 1 && <Icon name="arrowRight" className="state-arrow" />}
              </li>
            ))}
          </ol>
          <div className="machine-branches">
            <p className="branch keep">
              <Icon name="check" />
              <span><b>Someone arrives, or Group 7 confirms</b> during grace: the booking is confirmed and Lena’s claim is refused.</span>
            </p>
            <p className="branch">
              <Icon name="info" />
              <span><b>A reading is unknown or older than 2.5 s</b>: grace is cancelled, the booking stays, and a fresh 10-second window starts.</span>
            </p>
          </div>
        </div>
      </section>

      <section className="onboard" aria-labelledby="onboard-title">
        <h2 id="onboard-title" className="section-head">What runs on the board</h2>
        <div className="onboard-rows">
          <article>
            <h3><Icon name="camera" size={22} />Occupancy from the camera</h3>
            <p>
              Each JPEG frame is decoded on the XIAO into a 40 × 30 brightness grid and compared with a reference captured in the empty
              room. Two fresh, consistent frames are needed before the board says empty or occupied. Large or ambiguous changes count as
              unknown, which always protects the booking.
            </p>
          </article>
          <article>
            <h3><Icon name="mic" size={22} />Quiet meter from the microphone</h3>
            <p>
              The Sense’s PDM microphone samples at 16 kHz. The board turns short audio windows into a relative 0–100 level and keeps no
              recording. Mira labels it quiet, conversation level or loud, and uses it for shared quiet study.
            </p>
          </article>
          <article>
            <h3><Icon name="board" size={22} />Privacy by design</h3>
            <p>
              Frames and audio are processed in the board’s memory. Mira receives the occupancy status, the booking state and the relative
              sound level, nothing else from the room.
            </p>
          </article>
        </div>
      </section>

      <section className="trust" aria-labelledby="trust-title">
        <h2 id="trust-title" className="section-head">Built so a claim can be trusted</h2>
        <ul className="trust-list">
          <li><b>Paired per run.</b> The pairing code is the HMAC key and also derives the private MQTT topic.</li>
          <li><b>Signed both ways.</b> Requests and replies carry an HMAC-SHA256 signature; the browser drops anything that fails to verify.</li>
          <li><b>No stale claims.</b> Each claim must repeat the board’s latest challenge, so an old button cannot book a room that changed.</li>
          <li><b>Fails safe.</b> If the board misses its status, Mira shows “Availability unknown” and pauses claims for O.1.09.</li>
        </ul>
      </section>

      <section className="verified" aria-labelledby="verified-title">
        <div className="verified-intro">
          <h2 id="verified-title" className="section-head">Verified on 28 November 2026</h2>
          <p>Rehearsed in the Velxio simulator with the XIAO ESP32-S3 Sense, then checked with automated tests.</p>
          <dl className="verified-stats">
            <div><dt>Program storage</dt><dd>~368 KB</dd></div>
            <div><dt>Static RAM</dt><dd>~37 KB</dd></div>
            <div><dt>Web tests</dt><dd>13 passing</dd></div>
          </dl>
        </div>
        <ul className="verified-list">
          {VERIFIED.map(([title, text]) => (
            <li key={title}>
              <Icon name="check" />
              <span><b>{title}</b> {text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="about-cta">
        <h2>See it on the map.</h2>
        <a className="btn primary big" href={href('/map')}>
          Find a room
          <Icon name="arrowRight" className="go" />
        </a>
      </section>

      <footer className="foot">
        Infineon Challenge 01 · AAU AI Hackathon 2026. Demo bookings, people and sensor values are fictional. Board results above come from the
        team’s Velxio rehearsals.
      </footer>
    </div>
  );
}
