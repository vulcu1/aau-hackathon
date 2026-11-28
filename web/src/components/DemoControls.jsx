import { useState } from 'react';
import { ROOM_BY_ID, roomCode, fmt } from '../sim/engine.js';
import { createInitialState } from '../sim/seed.js';

// Stand-in for the real sensors until the board and backend are connected.
export default function DemoControls({ state, dispatch, selected }) {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 800);
  const room = selected ? ROOM_BY_ID[selected] : null;
  const canSense = room && (room.bookable || room.use === 'open_area');
  const s = selected ? state.sensors[selected] : null;

  return (
    <div className={`demo ${open ? 'open' : ''}`}>
      <button className="demo-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '× demo controls' : '⚙ demo controls'}
      </button>
      {open && (
        <div className="demo-body">
          <span className="clock">{fmt(state.now)}</span>
          <button className="btn small" onClick={() => dispatch({ type: 'SET_RUNNING', running: !state.running })}>
            {state.running ? 'Pause' : 'Play'}
          </button>
          <select value={state.speed} onChange={(e) => dispatch({ type: 'SET_SPEED', speed: Number(e.target.value) })} aria-label="Simulation speed">
            <option value={1}>real time</option>
            <option value={20}>20× faster</option>
            <option value={60}>60× faster</option>
          </select>
          <button className="btn small" onClick={() => dispatch({ type: 'JUMP', minutes: 5 })}>
            +5 min
          </button>
          <span className="sep" />
          {canSense ? (
            s?.present ? (
              <button className="btn small" onClick={() => dispatch({ type: 'SET_PRESENCE', roomId: selected, present: false })}>
                Everyone leaves {roomCode(selected)}
              </button>
            ) : (
              <button className="btn small" onClick={() => dispatch({ type: 'SET_PRESENCE', roomId: selected, present: true, count: 3 })}>
                3 people enter {roomCode(selected)}
              </button>
            )
          ) : (
            <span className="hint">select a room to simulate its sensor</span>
          )}
          <span className="sep" />
          <button className="btn small" onClick={() => dispatch({ type: 'RESET', initial: createInitialState() })}>
            Reset demo
          </button>
        </div>
      )}
    </div>
  );
}
