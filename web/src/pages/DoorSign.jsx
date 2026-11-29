import { ROOM_BY_ID, roomCode } from '../sim/engine.js';
import { LIVE_ROOM } from '../board/status.js';
import { doorSign, SIGN_TONES } from '../board/doorSign.js';

// Full-screen sign for a tablet or screen outside O.1.09. Same states and colours
// as the XIAO's own door display.
export default function DoorSign({ state, roomId = LIVE_ROOM }) {
  const sign = doorSign(state, roomId);
  const room = ROOM_BY_ID[roomId];
  return (
    <main className={`door door-${sign.tone}`} style={{ '--door': SIGN_TONES[sign.tone] }}>
      <header className="door-bar">
        <span className="door-logo" aria-label="Mira">Mira<em>.</em></span>
        <span className="door-room">
          {roomCode(roomId)}
          {room?.name && <small>{room.name}</small>}
        </span>
      </header>
      <section className="door-body" role="status" aria-live="polite" aria-atomic="true">
        <p className="door-title">{sign.title}</p>
        <p className="door-detail">{sign.detail}</p>
        {sign.hint && <p className="door-hint">{sign.hint}</p>}
      </section>
      <footer className="door-foot">
        <span className="door-noise">
          {sign.noise}
          {sign.level != null && (
            <meter min="0" max="100" low="30" high="60" optimum="0" value={sign.level} aria-label="Relative noise level" />
          )}
        </span>
        <span>{sign.source}</span>
      </footer>
    </main>
  );
}
