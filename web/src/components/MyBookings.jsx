import { USERS, roomTitle, fmt, GRACE_MIN, dayLabel, dayStart, sameDay, extendProblem } from '../sim/engine.js';
import { LIVE_ROOM, boardRoomStatus } from '../board/status.js';
import { unreadFoundNotices } from '../sim/lostItems.js';
import Icon from './Icon.jsx';

const STATUS = {
  active: 'Booked',
  checked_in: 'Checked in automatically',
  warned: 'Nobody there: please reply',
  released: 'Released',
  ended: 'Ended',
  cancelled: 'Cancelled',
};

function BookingRow({ b, state, dispatch, onShow, upcoming, now }) {
  const ext30 = extendProblem(state, b, 30);
  const ext60 = extendProblem(state, b, 60);
  const live = ['active', 'checked_in', 'warned'].includes(b.status);
  return (
    <li className={`booking st-row-${b.status}`}>
      <button className="booking-main" onClick={() => onShow(b.roomId)}>
        <b>{roomTitle(b.roomId)}</b>
        <small><time>{fmt(b.start)}–{fmt(b.end)}</time> · {b.title}</small>
      </button>
      <span className={`status-chip st-${b.status}`}>{upcoming && b.status === 'active' ? 'Booked' : STATUS[b.status]}</span>
      {live && (now || upcoming) && b.status !== 'warned' && (
        <div className="booking-actions">
          <button className="btn small" disabled={!!ext30} title={ext30 || 'Add 30 minutes'} onClick={() => dispatch({ type: 'EXTEND', bookingId: b.id, minutes: 30 })}>+30 min</button>
          <button className="btn small" disabled={!!ext60} title={ext60 || 'Add 1 hour'} onClick={() => dispatch({ type: 'EXTEND', bookingId: b.id, minutes: 60 })}>+1 h</button>
          {upcoming ? (
            <button className="btn small quiet" onClick={() => dispatch({ type: 'CANCEL', bookingId: b.id })}>Cancel</button>
          ) : (
            <button className="btn small quiet" onClick={() => dispatch({ type: 'RELEASE', bookingId: b.id })}>End now</button>
          )}
        </div>
      )}
    </li>
  );
}

export default function MyBookings({ state, dispatch, onShow }) {
  const me = USERS[state.user].name;
  const mine = state.bookings.filter((b) => b.by === me && (!state.board || b.roomId !== LIVE_ROOM)).sort((a, b) => a.start - b.start);
  const warned = mine.filter((b) => b.status === 'warned');
  const board = boardRoomStatus(state.board?.snapshot);
  const myBoardBooking = board.owner === me;
  const isLive = (b) => ['active', 'checked_in', 'warned'].includes(b.status);
  const current = mine.filter((b) => isLive(b) && b.start <= state.now && state.now < b.end);
  const upcoming = mine.filter((b) => isLive(b) && b.start > state.now);
  const earlier = mine.filter((b) => !current.includes(b) && !upcoming.includes(b) && sameDay(b.start, state.now));
  const days = [...new Set(upcoming.map((b) => dayStart(b.start)))];
  const feedback = state.bookingFeedback?.bookingId && mine.some((b) => b.id === state.bookingFeedback.bookingId) ? state.bookingFeedback : null;

  return (
    <div className="bookings">
      {unreadFoundNotices(state).map((item) => (
        <div key={item.id} className="alert">
          <Icon name="pin" size={20} />
          <h3>Found in {roomTitle(item.roomId)}</h3>
          <p className="meta">Lost &amp; found · you booked this room last</p>
          <p><b>{item.item}</b> · {item.where}.</p>
          <div className="msg-actions">
            <button className="btn ghost" onClick={() => onShow(item.roomId)}>Show room</button>
            <button className="btn ghost" onClick={() => dispatch({ type: 'READ_FOUND_NOTICE', id: item.id })}>Dismiss notice</button>
          </div>
        </div>
      ))}
      {state.board && !board.snapshot && <p className="muted" role="status">Waiting for the O.1.09 booking from the XIAO.</p>}
      {myBoardBooking && (
        <div className="alert">
          <Icon name="board" size={20} />
          <h3>{roomTitle(LIVE_ROOM)}</h3>
          <p>{board.snapshot.booking === 'grace' ? 'The XIAO is waiting for Group 7. Send k in Velxio Serial to confirm.' :
            board.snapshot.booking === 'reserved' ? 'The XIAO shows an active reservation for Group 7.' : 'The XIAO confirmed your booking.'}</p>
          <button className="btn ghost" onClick={() => onShow(LIVE_ROOM)}>Show room</button>
        </div>
      )}
      {warned.map((b) => {
        const left = Math.max(0, Math.ceil((b.warnedAt + GRACE_MIN * 60000 - state.now) / 60000));
        return (
          <div key={b.id} className="alert">
            <Icon name="bell" size={20} />
            <h3>Are you still coming to {roomTitle(b.roomId)}?</h3>
            <p className="meta">Reminder sent at <time>{fmt(b.warnedAt)}</time></p>
            <p>
              Your booking started at {fmt(b.start)}, but the room sensor hasn't seen anyone. Other students are looking for a room.
              If you don't reply, it's released in <b>{left} min</b>.
            </p>
            <div className="msg-actions">
              <button className="btn primary" onClick={() => dispatch({ type: 'CONFIRM', bookingId: b.id })}>
                Yes, we're coming
              </button>
              <button className="btn ghost" onClick={() => dispatch({ type: 'RELEASE', bookingId: b.id })}>
                Release the room
              </button>
            </div>
          </div>
        );
      })}

      {feedback && (
        <p className={`notice ${feedback.ok ? 'ok' : ''}`} role="status">
          <Icon name={feedback.ok ? 'check' : 'info'} />
          <span>{feedback.text}</span>
        </p>
      )}

      {current.length > 0 && (
        <section>
          <h3 className="section-title">Now</h3>
          <ul className="booking-list">
            {current.map((b) => <BookingRow key={b.id} b={b} state={state} dispatch={dispatch} onShow={onShow} now />)}
          </ul>
        </section>
      )}

      <section>
        <h3 className="section-title">Upcoming</h3>
        {upcoming.length === 0 ? (
          <p className="muted">Nothing booked ahead. Open a room and use Book this room to reserve up to 14 days ahead.</p>
        ) : (
          days.map((d) => (
            <div key={d} className="booking-day">
              <p className="booking-day-label">{dayLabel(d, state.now)}</p>
              <ul className="booking-list">
                {upcoming.filter((b) => sameDay(b.start, d)).map((b) => (
                  <BookingRow key={b.id} b={b} state={state} dispatch={dispatch} onShow={onShow} upcoming />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {earlier.length > 0 && (
        <section>
          <h3 className="section-title">Earlier today</h3>
          <ul className="booking-list">
            {earlier.map((b) => <BookingRow key={b.id} b={b} state={state} dispatch={dispatch} onShow={onShow} />)}
          </ul>
        </section>
      )}
      {mine.length === 0 && !myBoardBooking && <p className="muted">No bookings yet. Ask the assistant for a room.</p>}
    </div>
  );
}
