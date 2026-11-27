import { useEffect, useReducer, useState } from 'react';
import { reducer, USERS, ROOM_BY_ID, ROOMS, roomStatus, fmt } from './sim/engine.js';
import { createInitialState, LIVE_ROOM } from './sim/seed.js';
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

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [floor, setFloor] = useState(1);
  const [selected, setSelected] = useState(LIVE_ROOM);
  const [tab, setTab] = useState('assistant');

  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'TICK', realMs: 1000 }), 1000);
    return () => clearInterval(id);
  }, []);

  const show = (roomId) => {
    if (!roomId) return;
    setSelected(roomId);
    setFloor(ROOM_BY_ID[roomId].floor);
    setTab('room');
  };

  const me = USERS[state.user];
  const myWarnings = state.bookings.filter((b) => b.by === me.name && b.status === 'warned').length;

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
            Ask the <em>Room.</em>
          </h1>
          <p className="lede">Booked is not the same as used. Find a free room in the Servicebau, see ghost bookings, and get your things back.</p>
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
            Servicebau · <b>{fmt(state.now)}</b>
          </span>
        </div>
      </header>

      <main className="grid">
        <section className="map-card">
          <div className="map-top">
            <p className="map-title">// servicebau (O), floor {floor}, live</p>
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
            {tab === 'assistant' && <Assistant state={state} dispatch={dispatch} onShow={show} />}
            {tab === 'room' && <RoomPanel state={state} roomId={selected} dispatch={dispatch} />}
            {tab === 'bookings' && <MyBookings state={state} dispatch={dispatch} onShow={show} />}
          </div>
        </aside>
      </main>

      <footer className="foot">
        Floor plans simplified from the AAU campus plan. Bookings and sensor values are simulated, except the live sensor room once the board is connected.
      </footer>

      <DemoControls state={state} dispatch={dispatch} selected={selected} />
    </div>
  );
}
