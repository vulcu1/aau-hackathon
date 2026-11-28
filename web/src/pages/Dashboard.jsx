import { USERS, ROOMS, roomStatus, fmt } from '../sim/engine.js';
import FloorMap from '../components/FloorMap.jsx';
import Legend from '../components/Legend.jsx';
import RoomPanel from '../components/RoomPanel.jsx';
import Assistant from '../components/Assistant.jsx';
import MyBookings from '../components/MyBookings.jsx';

const FLOORS = [
  { n: 2, label: 'Floor 2' },
  { n: 1, label: 'Floor 1' },
  { n: 0, label: 'Floor 0' },
];

export default function Dashboard({ state, dispatch, floor, setFloor, selected, show, tab, setTab, claim, warnings }) {
  const counts = ROOMS.filter((r) => r.floor === floor && r.bookable).reduce((acc, r) => {
    const k = roomStatus(state, r.id).kind;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  return (
    <>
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
              My bookings {warnings > 0 && <span className="dot">{warnings}</span>}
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
    </>
  );
}
