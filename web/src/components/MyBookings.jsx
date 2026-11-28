import { USERS, roomTitle, fmt, GRACE_MIN } from '../sim/engine.js';
import { LIVE_ROOM, boardRoomStatus } from '../board/status.js';
import { unreadFoundNotices } from '../sim/lostItems.js';

const STATUS = {
  active: 'Booked',
  checked_in: 'Checked in automatically',
  warned: 'Nobody there: please reply',
  released: 'Released',
  ended: 'Ended',
  cancelled: 'Cancelled',
};

export default function MyBookings({ state, dispatch, onShow }) {
  const me = USERS[state.user].name;
  const mine = state.bookings.filter((b) => b.by === me && (!state.board || b.roomId !== LIVE_ROOM)).sort((a, b) => a.start - b.start);
  const warned = mine.filter((b) => b.status === 'warned');
  const board = boardRoomStatus(state.board?.snapshot);
  const myBoardBooking = board.owner === me;

  return (
    <div className="bookings">
      {unreadFoundNotices(state).map((item) => (
        <div key={item.id} className="alert">
          <p className="eyebrow">Lost &amp; found</p>
          <h3>Found in {roomTitle(item.roomId)}</h3>
          <p><b>{item.item}</b> · {item.where}. You were the most recent booker in Mira.</p>
          <div className="msg-actions">
            <button className="btn ghost" onClick={() => onShow(item.roomId)}>Show room</button>
            <button className="btn ghost" onClick={() => dispatch({ type: 'READ_FOUND_NOTICE', id: item.id })}>Dismiss notice</button>
          </div>
        </div>
      ))}
      {state.board && !board.snapshot && <p className="muted" role="status">Waiting for the O.1.09 booking from the XIAO.</p>}
      {myBoardBooking && (
        <div className="alert">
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
            <p className="eyebrow">notification · {fmt(b.warnedAt)}</p>
            <h3>Are you still coming to {roomTitle(b.roomId)}?</h3>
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

      <h3 className="section-title">My bookings today</h3>
      {mine.length === 0 && !myBoardBooking && <p className="muted">No bookings yet. Ask the assistant for a room.</p>}
      <ul className="booking-list">
        {mine.map((b) => (
          <li key={b.id} onClick={() => onShow(b.roomId)}>
            <div>
              <b>{roomTitle(b.roomId)}</b>
              <small>
                {fmt(b.start)}–{fmt(b.end)} · {b.title}
              </small>
            </div>
            <span className={`status-chip st-${b.status}`}>{STATUS[b.status]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
