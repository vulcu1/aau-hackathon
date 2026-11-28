import { useEffect, useRef } from 'react';
import { USERS, ROOMS, roomStatus, fmt } from '../sim/engine.js';
import FloorMap from '../components/FloorMap.jsx';
import Legend from '../components/Legend.jsx';
import RoomPanel from '../components/RoomPanel.jsx';
import Assistant from '../components/Assistant.jsx';
import MyBookings from '../components/MyBookings.jsx';

const TABS = [
  { id: 'assistant', label: 'Assistant' },
  { id: 'room', label: 'Room' },
  { id: 'bookings', label: 'My bookings' },
];

const FLOORS = [
  { n: 2, label: 'Floor 2' },
  { n: 1, label: 'Floor 1' },
  { n: 0, label: 'Floor 0' },
];

export default function Dashboard({ state, dispatch, floor, setFloor, selected, show, tab, setTab, claim, warnings, panelRequest, takePanelScroll }) {
  const sideRef = useRef(null);
  const tabRefs = useRef({});

  useEffect(() => {
    if (!takePanelScroll() || !window.matchMedia('(max-width: 980px)').matches) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sideRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }, [panelRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const next = e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS.at(-1) : step ? TABS[(i + step + TABS.length) % TABS.length] : null;
    if (!next) return;
    e.preventDefault();
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  const counts = ROOMS.filter((r) => r.floor === floor && r.bookable).reduce((acc, r) => {
    const k = roomStatus(state, r.id).kind;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Find a room</h1>
          <p className="page-sub">
            Nexus, live at <time>{fmt(state.now)}</time>. Colours show what is really happening in each room, not just what the calendar says.
          </p>
        </div>
        <div className="who">
          <span className="who-label" id="who-label">Viewing as</span>
          <div className="seg" role="group" aria-labelledby="who-label">
            {Object.values(USERS).map((u) => (
              <button key={u.id} aria-pressed={state.user === u.id} onClick={() => dispatch({ type: 'SET_USER', user: u.id })}>
                {u.name}
                <small>{u.role}</small>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="grid">
        <section className="map-card">
          <div className="map-top">
            <p className="map-title">Floor {floor} <span>· Nexus</span></p>
            <div className="floors" role="group" aria-label="Floor">
              {FLOORS.map((f) => (
                <button key={f.n} onClick={() => setFloor(f.n)} aria-label={f.label} aria-pressed={floor === f.n}>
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

        <aside className="side" ref={sideRef}>
          <div className="tabs" role="tablist" aria-label="Side panel" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[t.id] = el; }}
                id={`tab-${t.id}`}
                role="tab"
                aria-selected={tab === t.id}
                aria-controls="side-panel"
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
              >
                {t.label}{t.id === 'bookings' && warnings > 0 && <span className="dot" aria-label={`${warnings} new`}>{warnings}</span>}
              </button>
            ))}
            <span className="tab-indicator" aria-hidden="true" style={{ '--i': TABS.findIndex((t) => t.id === tab) }} />
          </div>
          <div className="side-body" id="side-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'assistant' && <Assistant state={state} dispatch={dispatch} onShow={show} onClaim={claim} />}
            {tab === 'room' && <RoomPanel state={state} roomId={selected} onClaim={claim} dispatch={dispatch} />}
            {tab === 'bookings' && <MyBookings state={state} dispatch={dispatch} onShow={show} />}
          </div>
        </aside>
      </main>

      <footer className="foot">
        Nexus floor plans are simplified from the AAU campus plan. {state.board?.relay ? 'O.1.09 follows the XIAO in Velxio. Other rooms use demo data.' :
          state.board?.manual ? 'O.1.09 shows the last imported XIAO status. Other rooms use demo data.' :
          state.board ? 'The XIAO controls O.1.09. Other rooms use demo data.' : 'Bookings and sensor values are simulated.'}
      </footer>
    </>
  );
}
