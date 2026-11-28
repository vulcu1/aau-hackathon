import { useMemo, useRef, useState } from 'react';
import {
  BOOKING_DAYS, CLOSE_HOUR, DURATIONS, MAX_BOOKING_MIN, MIN_BOOKING_MIN, OPEN_HOUR, SLOT_MIN, USERS,
  addDays, bookingProblem, bookingsForDay, closeOf, dayLabel, dayStart, durationLabel, fmt, openOf, roomCode,
} from '../sim/engine.js';
import { LIVE_ROOM } from '../sim/seed.js';
import Icon from './Icon.jsx';
import Select from './Select.jsx';

const MIN = 60_000;
// "today" / "tomorrow" in a sentence; dates stay as written ("Tue 2 Dec").
const relDay = (d, now) => {
  const label = dayLabel(d, now);
  return label === 'Today' || label === 'Tomorrow' ? label.toLowerCase() : label;
};
const SPAN = (CLOSE_HOUR - OPEN_HOUR) * 60;

// Half-hour start times for a day, from opening (or now) to the last 30 minutes before closing.
function slotsFor(day, now) {
  const out = [];
  for (let t = openOf(day); t <= closeOf(day) - SLOT_MIN * MIN; t += SLOT_MIN * MIN) if (t >= now) out.push(t);
  return out;
}

// The day timeline doubles as a slider: drag the block to move it, drag its right edge to resize,
// click the track to place it. Snaps to half hours and stays in sync with the Start/Duration controls.
function DayStrip({ day, bookings, now, start, minutes, earliest, invalid, onChange }) {
  const trackRef = useRef(null);
  const drag = useRef(null);
  const [dragging, setDragging] = useState(false);
  const open = openOf(day);
  const close = closeOf(day);
  const step = SLOT_MIN * MIN;
  const pct = (t) => `${(((t - open) / MIN) / SPAN) * 100}%`;
  const width = (a, b) => `${(((b - a) / MIN) / SPAN) * 100}%`;
  const past = Math.min(Math.max(now, open), close);
  const usable = earliest != null && earliest + MIN_BOOKING_MIN * MIN <= close;

  const timeAt = (clientX) => {
    const r = trackRef.current.getBoundingClientRect();
    return open + Math.min(Math.max((clientX - r.left) / r.width, 0), 1) * SPAN * MIN;
  };
  const snap = (t) => open + Math.round((t - open) / step) * step;
  const place = (from, mins) => {
    const latest = close - mins * MIN;
    onChange(Math.min(Math.max(snap(from), earliest), latest), mins);
  };
  const resize = (end) => {
    const e = Math.min(Math.max(snap(end), start + MIN_BOOKING_MIN * MIN), Math.min(start + MAX_BOOKING_MIN * MIN, close));
    onChange(start, Math.round((e - start) / MIN));
  };

  const onPointerDown = (e) => {
    if (!usable || e.button > 0) return;
    const t = timeAt(e.clientX);
    const onHandle = e.target.classList.contains('day-handle');
    const onPick = start != null && t >= start && t <= start + minutes * MIN;
    // Clicking empty track starts the booking at the clicked half hour; grabbing the block keeps its offset.
    drag.current = onHandle ? { mode: 'resize' } : { mode: 'move', grab: onPick ? t - start : 0 };
    if (!onHandle && !onPick) place(open + Math.floor((t - open) / step) * step, minutes);
    trackRef.current.setPointerCapture(e.pointerId);
    setDragging(true);
    e.preventDefault();
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const t = timeAt(e.clientX);
    if (drag.current.mode === 'resize') resize(t);
    else place(t - drag.current.grab, minutes);
  };
  const stop = () => {
    drag.current = null;
    setDragging(false);
  };
  const onKeyDown = (e) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (e.key === 'Home') place(earliest, minutes);
    else if (e.key === 'End') place(close, minutes);
    else if (!dir) return;
    else if (e.shiftKey) resize(start + minutes * MIN + dir * step);
    else place(start + dir * step, minutes);
    e.preventDefault();
  };

  return (
    <div className="day-strip">
      <div
        ref={trackRef}
        className={`day-track ${usable ? 'interactive' : ''} ${dragging ? 'dragging' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        {past > open && <span className="day-past" style={{ left: 0, width: width(open, past) }} />}
        {bookings.map((b) => (
          <span key={b.id} className="day-busy" style={{ left: pct(b.start), width: width(b.start, b.end) }} title={`${b.by} ${fmt(b.start)}–${fmt(b.end)}`} />
        ))}
        {start != null && (
          <span
            className={`day-pick ${invalid ? 'bad' : ''}`}
            style={{ left: pct(start), width: width(start, start + minutes * MIN) }}
            role="slider"
            tabIndex={0}
            aria-label="Booking time. Arrow keys move it, Shift and arrow keys change the length."
            aria-valuemin={earliest}
            aria-valuemax={close - minutes * MIN}
            aria-valuenow={start}
            aria-valuetext={`${fmt(start)} to ${fmt(start + minutes * MIN)}, ${durationLabel(minutes)}`}
            onKeyDown={onKeyDown}
          >
            <span className="day-pick-time">{fmt(start)}–{fmt(start + minutes * MIN)}</span>
            <span className="day-handle" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="day-scale" aria-hidden="true">
        {[8, 10, 12, 14, 16, 18, 20, 22].map((h) => <span key={h}>{String(h).padStart(2, '0')}</span>)}
      </div>
      {usable && start == null && <p className="day-hint">Click the timeline or choose a start time. Drag the block to move it, its edge to resize.</p>}
    </div>
  );
}

export default function ReserveForm({ state, roomId, dispatch }) {
  const days = useMemo(() => Array.from({ length: BOOKING_DAYS + 1 }, (_, i) => addDays(state.now, i)), [dayStart(state.now)]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstOpen = days.find((d) => slotsFor(d, state.now).length) ?? days[1];
  const [day, setDay] = useState(firstOpen);
  const [start, setStart] = useState(null);
  const [minutes, setMinutes] = useState(60);

  if (state.board && roomId === LIVE_ROOM) {
    return (
      <section className="reserve">
        <h3>Book this room</h3>
        <p className="notice"><Icon name="board" /><span>While Mira follows the XIAO, O.1.09 is booked through the board. Use browser simulation to book it ahead.</span></p>
      </section>
    );
  }

  const slots = slotsFor(day, state.now);
  const problemFor = (t, m) => bookingProblem(state, { roomId, start: t, end: t + m * MIN });
  const chosen = start != null && slots.includes(start) ? start : null;
  const problem = chosen != null ? problemFor(chosen, minutes) : null;
  const feedback = state.bookingFeedback?.roomId === roomId ? state.bookingFeedback : null;
  const busy = bookingsForDay(state, roomId, day);

  return (
    <form
      className="reserve"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen == null || problem) return;
        dispatch({ type: 'RESERVE', roomId, start: chosen, minutes });
        setStart(null);
      }}
    >
      <h3>Book this room</h3>
      <div className="reserve-row">
        <Select
          label="Day"
          value={day}
          onChange={(d) => { setDay(d); setStart(null); }}
          options={days.map((d) => {
            const label = dayLabel(d, state.now);
            const open = slotsFor(d, state.now).length > 0;
            return {
              value: d,
              label: label.length < 9 ? `${label} · ${new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : label,
              disabled: !open,
              hint: open ? undefined : 'closed',
            };
          })}
        />
        <Select
          label="Start"
          value={chosen}
          placeholder="Choose a time…"
          onChange={(t) => setStart(t)}
          options={slots.map((t) => {
            const why = problemFor(t, SLOT_MIN);
            return { value: t, label: fmt(t), disabled: !!why, hint: why ? 'taken' : undefined };
          })}
        />
      </div>

      <fieldset className="durations">
        <legend>Duration <span className="muted">· {durationLabel(minutes)}</span></legend>
        <div className="seg compact">
          {DURATIONS.map((m) => {
            const why = chosen != null ? problemFor(chosen, m) : null;
            return (
              <button key={m} type="button" aria-pressed={minutes === m} disabled={!!why} title={why || undefined} onClick={() => setMinutes(m)}>
                {durationLabel(m)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <DayStrip
        day={day}
        bookings={busy}
        now={state.now}
        start={chosen}
        minutes={minutes}
        earliest={slots[0] ?? null}
        invalid={!!problem}
        onChange={(t, m) => { setStart(t); setMinutes(m); }}
      />
      {busy.length > 0 && (
        <ul className="day-list">
          {busy.map((b) => (
            <li key={b.id}><time>{fmt(b.start)}–{fmt(b.end)}</time> {b.by}{b.by === USERS[state.user].name ? ' (you)' : ''}</li>
          ))}
        </ul>
      )}

      {problem && <p className="notice"><Icon name="info" /><span>{problem}</span></p>}
      <button className="btn primary" disabled={chosen == null || !!problem}>
        {chosen == null ? 'Choose a start time' : problem ? 'Choose a free time' : `Book ${roomCode(roomId)}, ${relDay(day, state.now)} ${fmt(chosen)}–${fmt(chosen + minutes * MIN)}`}
      </button>
      {feedback && (
        <p className={`notice ${feedback.ok ? 'ok' : ''}`} role="status">
          <Icon name={feedback.ok ? 'check' : 'info'} />
          <span>{feedback.text}</span>
        </p>
      )}
    </form>
  );
}
