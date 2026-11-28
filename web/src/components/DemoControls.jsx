import { useState } from 'react';
import { ROOM_BY_ID, roomCode, fmt, vibe } from '../sim/engine.js';
import { createInitialState, LIVE_ROOM } from '../sim/seed.js';
import Icon from './Icon.jsx';

// roomControls: show the sensor buttons for the room selected on the map (off on pages without the map).
export default function DemoControls({ state, dispatch, selected, onPairBoard, roomControls = true }) {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 800);
  const [code, setCode] = useState('');
  const room = selected ? ROOM_BY_ID[selected] : null;
  const canSense = room && (room.bookable || room.use === 'open_area');
  const boardControlsRoom = state.board && selected === LIVE_ROOM;
  const s = selected ? state.sensors[selected] : null;

  return (
    <div className={`demo ${open ? 'open' : ''}`}>
      <button className="demo-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Hide demo controls' : 'Show demo controls'}>
        <Icon name={open ? 'close' : 'sliders'} size={17} />
        {open ? 'Hide' : 'Demo controls'}
      </button>
      {open && (
        <div className="demo-body" role="group" aria-label="Demo controls">
          <time className="clock" aria-label={`Demo clock ${fmt(state.now)}`}>{fmt(state.now)}</time>
          <button className={`btn small ${state.running ? 'on' : ''}`} onClick={() => dispatch({ type: 'SET_RUNNING', running: !state.running })}>
            <Icon name={state.running ? 'pause' : 'play'} size={15} />
            {state.running ? 'Pause' : 'Play'}
          </button>
          <select value={state.speed} onChange={(e) => dispatch({ type: 'SET_SPEED', speed: Number(e.target.value) })} aria-label="Simulation speed">
            <option value={1}>real time</option>
            <option value={20}>20× faster</option>
            <option value={60}>60× faster</option>
          </select>
          <button className="btn small" onClick={() => dispatch({ type: 'JUMP', minutes: 5 })}>
            <Icon name="forward" size={15} />
            +5 min
          </button>
          {roomControls && (<>
          <span className="sep" />
          {boardControlsRoom ? (
            <span className="hint">Use Velxio Serial to replay O.1.09.</span>
          ) : canSense ? (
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
          {!boardControlsRoom && room?.bookable && s?.present && (
            <button className="btn small" onClick={() => dispatch({ type: 'SET_SIMULATED_QUIET', roomId: selected, quiet: vibe(s.noise) !== 'quiet' })}>
              {vibe(s.noise) === 'quiet' ? 'Simulate conversation' : 'Simulate quiet'}
            </button>
          )}
          </>)}
          <span className="sep" />
          <button className="btn small" onClick={() => dispatch({ type: 'RESET', initial: createInitialState() })}>
            <Icon name="reset" size={15} />
            {state.board ? 'Reset simulated rooms' : 'Reset demo'}
          </button>
          <span className="sep" />
          {state.board ? (
            <>
              <span className="hint" role="status">{state.board.error || (state.board.snapshot ? 'XIAO connected' : 'Waiting for XIAO')}</span>
              <button className="btn small" onClick={() => onPairBoard(null)}><Icon name="unlink" size={15} />Use browser simulation</button>
            </>
          ) : (
            <form className="board-pair" onSubmit={(event) => {
              event.preventDefault();
              onPairBoard(code.trim().toLowerCase());
              setCode('');
            }}>
              <input aria-label="XIAO pairing code" placeholder="XIAO pairing code" value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <button className="btn small" disabled={!/^[0-9a-f]{32}$/i.test(code.trim())}><Icon name="link" size={15} />Connect XIAO</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
