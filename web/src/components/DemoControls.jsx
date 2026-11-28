import { useState } from 'react';
import { ROOM_BY_ID, roomCode, fmt, vibe } from '../sim/engine.js';
import { createInitialState, LIVE_ROOM } from '../sim/seed.js';
<<<<<<< HEAD
import Icon from './Icon.jsx';
=======
import { parseSerialSnapshot } from '../board/serial.js';
>>>>>>> 9c89c5e3441ad74c22bffcda7d78cf18db508a75

// roomControls: show the sensor buttons for the room selected on the map (off on pages without the map).
export default function DemoControls({ state, dispatch, selected, onPairBoard, onImportBoard, relayWaiting, roomControls = true }) {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 800);
  const [code, setCode] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [serialText, setSerialText] = useState('');
  const [importError, setImportError] = useState(false);
  const room = selected ? ROOM_BY_ID[selected] : null;
  const canSense = room && (room.bookable || room.use === 'open_area');
  const boardControlsRoom = state.board && selected === LIVE_ROOM;
  const s = selected ? state.sensors[selected] : null;

  const importStatus = (event) => {
    event.preventDefault();
    const snapshot = parseSerialSnapshot(serialText);
    if (!snapshot) {
      setImportError(true);
      return;
    }
    onImportBoard(snapshot);
    setSerialText('');
    setImportError(false);
    setImportOpen(false);
  };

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
          {relayWaiting && <span className="hint" role="status">Waiting for the first Velxio replay result</span>}
          {state.board ? (
            <>
<<<<<<< HEAD
              <span className="hint" role="status">{state.board.error || (state.board.snapshot ? 'XIAO connected' : 'Waiting for XIAO')}</span>
              <button className="btn small" onClick={() => onPairBoard(null)}><Icon name="unlink" size={15} />Use browser simulation</button>
=======
              <span className="hint" role="status">{state.board.relay ? 'Velxio replay relayed' :
                state.board.manual ? 'Serial snapshot imported' :
                state.board.error || (state.board.snapshot ? 'XIAO connected' : 'Waiting for XIAO')}</span>
              <button className="btn small" onClick={() => onPairBoard(null)}>Use browser simulation</button>
>>>>>>> 9c89c5e3441ad74c22bffcda7d78cf18db508a75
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
          <button className="btn small" aria-expanded={importOpen} aria-controls="serial-import" onClick={() => setImportOpen(!importOpen)}>
            Import board status
          </button>
          {importOpen && (
            <form id="serial-import" className="serial-import" onSubmit={importStatus}>
              <label htmlFor="serial-status">Velxio Serial status</label>
              <p>Send <code>q</code> in Velxio and paste the latest line for Nexus O.1.09.</p>
              <textarea id="serial-status" rows={2} value={serialText} required spellCheck={false}
                onChange={(event) => { setSerialText(event.target.value); setImportError(false); }} />
              {importError && <p role="alert">No valid O.1.09 status found. Send q and copy the line starting with Nexus O.1.09.</p>}
              <button className="btn small" type="submit">Import snapshot</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
