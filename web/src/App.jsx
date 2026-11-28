import { useEffect, useReducer, useRef, useState } from 'react';
import { reducer, USERS, ROOM_BY_ID, ROOMS, roomStatus, fmt } from './sim/engine.js';
import { createInitialState, LIVE_ROOM } from './sim/seed.js';
import { loadFoundReports, saveFoundReports, unreadFoundNotices } from './sim/lostItems.js';
import { useBoardLink } from './board/useBoardLink.js';
import FloorMap from './components/FloorMap.jsx';
import Legend from './components/Legend.jsx';
import RoomPanel from './components/RoomPanel.jsx';
import Assistant from './components/Assistant.jsx';
import MyBookings from './components/MyBookings.jsx';
import DemoControls from './components/DemoControls.jsx';

const FLOORS = [
  { n: 2, label: 'Floor 2' },
  { n: 1, label: 'Floor 1' },
  { n: 0, label: 'Floor 0' },
];

function createAppState() {
  const demo = createInitialState();
  return { ...demo, lostItems: [...loadFoundReports(ROOM_BY_ID, USERS), ...demo.lostItems] };
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, createAppState);
  const [floor, setFloor] = useState(1);
  const [selected, setSelected] = useState(LIVE_ROOM);
  const [tab, setTab] = useState('assistant');
  const [pairing, setPairing] = useState(null);
  const nextSession = useRef(0);
  const claimOnBoard = useBoardLink(pairing, dispatch);

  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'TICK', realMs: 1000 }), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => saveFoundReports(state.lostItems), [state.lostItems]);

  const show = (roomId) => {
    if (!roomId) return;
    setSelected(roomId);
    setFloor(ROOM_BY_ID[roomId].floor);
    setTab('room');
  };

  const pairBoard = (code) => {
    nextSession.current += 1;
    const session = code ? nextSession.current : null;
    dispatch({ type: 'BOARD_MODE', session });
    setPairing(code ? { code, session } : null);
  };

  const claim = (roomId, chat = false) => {
    if (roomId !== LIVE_ROOM || !state.board) {
      dispatch({ type: 'BOOK', roomId, minutes: 60, chat });
    } else if (state.user === 'lena') {
      claimOnBoard(state.board.session, chat);
    } else {
      dispatch({ type: 'CLAIM_FEEDBACK', roomId, chat, text: 'Switch to Lena to claim O.1.09 in the board demo.' });
    }
  };

  const me = USERS[state.user];
  const myWarnings = state.bookings.filter((b) => b.by === me.name && b.status === 'warned' && (!state.board || b.roomId !== LIVE_ROOM)).length
    + Number(state.user === 'group7' && state.board?.snapshot?.booking === 'grace') + unreadFoundNotices(state).length;

  const counts = ROOMS.filter((r) => r.floor === floor && r.bookable).reduce((acc, r) => {
    const k = roomStatus(state, r.id).kind;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <p className="kicker">
            <span className="caret">&gt;</span> campus_compile · challenge_01 · infineon
          </p>
          <h1>
            Mira<em>.</em>
          </h1>
          <p className="lede">Booked is not the same as used. Find a free room at Nexus, see ghost bookings, and get your things back.</p>
        </div>
        <div className="who">
          <span className="eyebrow">viewing as</span>
          <div className="seg" role="tablist">
            {Object.values(USERS).map((u) => (
              <button key={u.id} className={state.user === u.id ? 'on' : ''} onClick={() => dispatch({ type: 'SET_USER', user: u.id })}>
                {u.name}
                <small>{u.role}</small>
              </button>
            ))}
          </div>
          <span className="now">
            Nexus · <b>{fmt(state.now)}</b>
          </span>
        </div>
      </header>

      <main className="grid">
        <section className="map-card">
          <div className="map-top">
            <p className="map-title">Nexus · Floor {floor}</p>
            <div className="floors" role="tablist" aria-label="Floor">
              {FLOORS.map((f) => (
                <button key={f.n} className={floor === f.n ? 'on' : ''} onClick={() => setFloor(f.n)} aria-label={f.label}>
                  {f.n}
                </button>
              ))}
            </div>
          </div>
          <FloorMap state={state} floor={floor} selected={selected} onSelect={show} />
          <div className="map-bottom">
            <Legend />
            <p className="counts">
              <b>{counts.free || 0}</b> free · <b>{counts.occupied || 0}</b> occupied · <b>{(counts.ghost || 0) + (counts.booked || 0)}</b> booked but empty
            </p>
          </div>
        </section>

        <aside className="side">
          <nav className="tabs" role="tablist">
            <button className={tab === 'assistant' ? 'on' : ''} onClick={() => setTab('assistant')}>
              Assistant
            </button>
            <button className={tab === 'room' ? 'on' : ''} onClick={() => setTab('room')}>
              Room
            </button>
            <button className={tab === 'bookings' ? 'on' : ''} onClick={() => setTab('bookings')}>
              My bookings {myWarnings > 0 && <span className="dot">{myWarnings}</span>}
            </button>
          </nav>
          <div className="side-body">
            {tab === 'assistant' && <Assistant state={state} dispatch={dispatch} onShow={show} onClaim={claim} />}
            {tab === 'room' && <RoomPanel state={state} roomId={selected} onClaim={claim} dispatch={dispatch} />}
            {tab === 'bookings' && <MyBookings state={state} dispatch={dispatch} onShow={show} />}
          </div>
        </aside>
      </main>

      <footer className="foot">
        Nexus floor plans are simplified from the AAU campus plan. {state.board ? 'The XIAO controls O.1.09. Other rooms use demo data.' : 'Bookings and sensor values are simulated.'}
      </footer>

      <DemoControls state={state} dispatch={dispatch} selected={selected} onPairBoard={pairBoard} />
    </div>
  );
}
