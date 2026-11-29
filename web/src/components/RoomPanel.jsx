import { useState } from 'react';
import { ROOM_BY_ID, roomStatus, quietStudyStatus, explain, roomTitle, fmt, fmtWhen, USERS, closeOf, sameDay, durationLabel } from '../sim/engine.js';
import ReserveForm from './ReserveForm.jsx';
import { LIVE_ROOM } from '../sim/seed.js';
import { canOfferClaim } from '../board/status.js';
import { FOUND_ITEM_MAX, FOUND_LOCATION_MAX, foundDetails } from '../sim/lostItems.js';
import Icon from './Icon.jsx';

const KIND_LABEL = {
  free: 'Free now',
  booked: 'Booked · nobody yet',
  ghost: 'Probable ghost booking',
  occupied: 'Occupied',
  open: 'Open area',
  none: 'Not bookable',
  unknown: 'Availability unknown',
};

const TYPE_LABEL = {
  bookable_room: 'Bookable room',
  meeting_room: 'Meeting room',
  event_room: 'Event room',
  open_area: 'Open area',
};

function FoundItemForm({ reports, roomId, dispatch }) {
  const [item, setItem] = useState('');
  const [where, setWhere] = useState('');
  const [postedId, setPostedId] = useState(null);
  const details = foundDetails(item, where);
  const posted = reports.find((report) => report.id === postedId);
  return (
    <form className="found-form" onSubmit={(event) => {
      event.preventDefault();
      if (!details) return;
      const id = `found-${crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
      dispatch({ type: 'REPORT_FOUND', roomId, id, ...details });
      setPostedId(id);
      setItem('');
      setWhere('');
    }}>
      <h3>Report a found item</h3>
      {posted && <p className="notice ok" role="status"><Icon name="check" /><span>Report saved.{posted.notifyUser && ` ${USERS[posted.notifyUser].name} has an in-app notice.`}</span></p>}
      <label>Item<input value={item} onChange={(event) => setItem(event.target.value)} maxLength={FOUND_ITEM_MAX} required placeholder="Blue notebook" /></label>
      <label>Where to find it<input value={where} onChange={(event) => setWhere(event.target.value)} maxLength={FOUND_LOCATION_MAX} required placeholder="At the front desk" /></label>
      <button className="btn" disabled={!details}>Save report</button>
    </form>
  );
}

// Claim a free room from now: 30 min to 4 h, capped by the next booking today and closing time.
function ClaimNow({ state, st, roomId, me, onClaim }) {
  const [minutes, setMinutes] = useState(60);
  const limit = Math.min(st.next && sameDay(st.next.start, state.now) ? st.next.start : Infinity, closeOf(state.now));
  const room = Math.floor((limit - state.now) / 60_000);
  const options = [30, 60, 120, 240].filter((m) => m <= room || m === 30);
  const pick = Math.min(minutes, Math.max(30, room));
  const until = Math.min(state.now + pick * 60_000, limit);
  if (room < 30) return <p className="notice"><Icon name="info" /><span>Less than 30 minutes free before the next booking.</span></p>;
  return (
    <div className="claim-now">
      <div className="seg compact" role="group" aria-label="Claim for">
        {options.map((m) => (
          <button key={m} type="button" aria-pressed={pick === m} onClick={() => setMinutes(m)}>{durationLabel(m)}</button>
        ))}
      </div>
      <button className="btn primary big" onClick={() => onClaim(roomId, false, pick)}>
        Claim now as {me}, until {fmt(until)}
        <Icon name="arrowRight" className="go" />
      </button>
    </div>
  );
}

function QuietStudy({ study, user, roomId, dispatch }) {
  if (!study || (!study.host && !study.share)) return null;
  const change = (action) => dispatch({ type: 'QUIET_STUDY', roomId, bookingId: study.bookingId, change: action });
  const joined = study.share?.guest === user;
  return (
    <section className="quiet-study">
      <h3>Shared quiet study</h3>
      <p role="status">{joined ? `You joined ${study.owner} for quiet study.` :
        study.share?.guest ? 'The offered seat has been taken.' :
        study.share && study.quiet && study.spareSeat ? `${study.owner} has offered one quiet study seat.` :
        study.share ? 'Joining is paused until the room is quiet and a seat is available.' :
        study.quiet && study.spareSeat ? 'Offer a spare seat to someone who wants to study quietly.' :
        'The room needs a spare seat and a quiet reading before you can share it.'}</p>
      {study.host && study.share && <button className="btn ghost" onClick={() => change('close')}>End quiet sharing</button>}
      {study.host && !study.share && study.quiet && study.spareSeat && (
        <button className="btn ghost" onClick={() => change('open')}>Offer one spare seat</button>
      )}
      {study.canJoin && <button className="btn primary" onClick={() => change('join')}>Join quiet study</button>}
      {joined && <button className="btn ghost" onClick={() => change('leave')}>Leave quiet study</button>}
    </section>
  );
}

export default function RoomPanel({ state, roomId, onClaim, dispatch }) {
  if (!roomId) return <p className="muted">Click a room on the map.</p>;
  const room = ROOM_BY_ID[roomId];
  const st = roomStatus(state, roomId);
  const s = state.sensors[roomId];
  const lines = explain(state, roomId);
  const events = st.board ? [] : state.events.filter((e) => e.roomId === roomId).slice(0, 6);
  const lost = state.lostItems.filter((l) => l.roomId === roomId);
  const me = USERS[state.user].name;

  return (
    <div className="room-panel">
      <div className="room-head">
        <div>
          <h2>{roomTitle(roomId)}</h2>
          <p className="room-meta">
            <span>Floor {room.floor} · {TYPE_LABEL[room.type] || room.type}</span>
            {roomId === LIVE_ROOM && (
              // A new tab keeps following Velxio when this one does.
              <a className="door-link" href={state.board?.relay ? '?serial-relay=1#/door' : '#/door'} target="_blank" rel="noreferrer">Door sign</a>
            )}
            {roomId === LIVE_ROOM && (
              <span className={`live-chip ${st.board && st.snapshot && st.live !== false ? '' : 'off'}`}>
                {st.relay ? (!st.snapshot ? 'Waiting for Velxio' : st.live ? 'Velxio live' : 'Velxio paused') : st.manual ? 'Serial snapshot' : st.board ? st.snapshot ? 'XIAO board' : 'Board offline' : 'Simulated'}
              </span>
            )}
          </p>
        </div>
        <span className={`status-chip chip-${st.kind}`}>{st.board && st.kind === 'booked' ? 'Booked' : KIND_LABEL[st.kind]}</span>
      </div>

      {(room.bookable || room.use === 'open_area') && (
        <dl className="facts">
          {st.board ? (
            <>
              <div><dt>Occupancy</dt><dd>{st.snapshot?.occupancy ?? 'unknown'}</dd></div>
              <div>
                <dt>Quiet meter</dt>
                <dd>{st.soundLevel == null ? 'Unavailable' : <>{st.vibe}<small>{st.soundLevel}/100 · XIAO mic</small></>}</dd>
                {st.soundLevel != null && <meter className="quiet-meter" min="0" max="100" low="30" high="60" optimum="0" value={st.soundLevel} aria-label="Relative room sound" />}
              </div>
            </>
          ) : (
            <>
              <div><dt>People</dt><dd>{s?.count ?? 0}</dd></div>
              <div><dt>Noise</dt><dd>{s?.noise ?? '–'} dB <small>{st.vibe}</small></dd></div>
            </>
          )}
          {room.seats && (
            <div>
              <dt>Seats</dt>
              <dd>~{room.seats}</dd>
            </div>
          )}
          {room.bookable && (
            <div>
              <dt>Booking</dt>
              <dd>
                {st.board ? st.owner ?? (st.snapshot ? 'Released' : 'Waiting for board') : st.booking ? (
                  <>
                    {st.booking.by}
                    <small>
                      {fmt(st.booking.start)}–{fmt(st.booking.end)}
                    </small>
                  </>
                ) : st.next ? (
                  <>
                    none now<small>next {fmtWhen(st.next.start, state.now)}</small>
                  </>
                ) : (
                  'none today'
                )}
              </dd>
            </div>
          )}
        </dl>
      )}

      <div className="why">
        <h3>Why this status</h3>
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>

      {canOfferClaim(state, st) && (
        st.board ? (
          <button className="btn primary big" onClick={() => onClaim(roomId)}>
            Claim as Lena
            <Icon name="arrowRight" className="go" />
          </button>
        ) : (
          <ClaimNow state={state} st={st} roomId={roomId} me={me} onClaim={onClaim} />
        )
      )}
      {st.board && state.board.claimPending && <p className="notice" role="status"><Icon name="board" />Checking your claim with the XIAO…</p>}
      {state.claimFeedback?.roomId === roomId && (st.board || state.claimFeedback.kind === st.kind) && (
        <p className={`notice ${state.claimFeedback.ok ? 'ok' : ''}`} role="status">
          <Icon name={state.claimFeedback.ok ? 'check' : 'info'} />
          <span>{state.claimFeedback.text}</span>
        </p>
      )}
      {st.kind === 'ghost' && !st.board && (
        <div className="notice">
          <Icon name="bell" />
          <span>Waiting for {st.booking.by} to reply. If they don't, you can claim it at <b>{fmt(st.releaseAt)}</b>.</span>
        </div>
      )}

      {/* Keys must differ from FoundItemForm's (also per room): siblings with equal keys leave stale copies on screen. */}
      {room.bookable && <ReserveForm key={`reserve-${roomId}`} state={state} roomId={roomId} dispatch={dispatch} />}

      <QuietStudy study={quietStudyStatus(state, roomId)} user={state.user} roomId={roomId} dispatch={dispatch} />

      {lost.length > 0 && (
        <div className="lost">
          <h3>Found in this room</h3>
          {lost.map((l) => (
            <p key={l.id}><b>{l.item}</b> · {l.where}. {l.source === 'report' ? `Reported at ${fmt(l.foundAt)}` : 'Sample listing'}.</p>
          ))}
        </div>
      )}
      {room.clickable && <FoundItemForm key={`found-${roomId}`} reports={lost} roomId={roomId} dispatch={dispatch} />}

      {events.length > 0 && (
        <div className="timeline">
          <h3>Room story</h3>
          <ol>
            {events.map((e) => (
              <li key={e.id} className={`ev-${e.kind}`}>
                <time>{fmt(e.t)}</time>
                <span>{e.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
