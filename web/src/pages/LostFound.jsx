import { useMemo, useState } from 'react';
import { ROOMS, USERS, roomTitle, fmt } from '../sim/engine.js';
import { FOUND_ITEM_MAX, FOUND_LOCATION_MAX, foundDetails, unreadFoundNotices } from '../sim/lostItems.js';

const FLOOR_FILTERS = [
  { value: 'all', label: 'All floors' },
  { value: '0', label: 'Floor 0' },
  { value: '1', label: 'Floor 1' },
  { value: '2', label: 'Floor 2' },
];

const REPORT_ROOMS = ROOMS.filter((r) => r.clickable).sort((a, b) => a.floor - b.floor || roomTitle(a.id).localeCompare(roomTitle(b.id)));
const FLOOR_OF = Object.fromEntries(ROOMS.map((r) => [r.id, r.floor]));

// Reports saved in this browser on earlier days keep their date.
function foundWhen(t, now) {
  const day = (x) => new Date(x).toDateString();
  if (day(t) === day(now)) return fmt(t);
  return `${new Date(t).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' })} ${fmt(t)}`;
}

function ReportForm({ state, dispatch }) {
  const [roomId, setRoomId] = useState('');
  const [item, setItem] = useState('');
  const [where, setWhere] = useState('');
  const [postedId, setPostedId] = useState(null);
  const details = roomId ? foundDetails(item, where) : null;
  const posted = state.lostItems.find((report) => report.id === postedId);

  return (
    <form
      className="lf-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!details) return;
        const id = `found-${crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
        dispatch({ type: 'REPORT_FOUND', roomId, id, ...details });
        setPostedId(id);
        setItem('');
        setWhere('');
      }}
    >
      <h2 className="section-title">Report a found item</h2>
      <p className="muted">Found something? Tell Mira where it was and where the owner can pick it up.</p>
      <label>
        Room where you found it
        <select value={roomId} onChange={(e) => setRoomId(e.target.value)} required>
          <option value="">Choose a room…</option>
          {[0, 1, 2].map((floor) => (
            <optgroup key={floor} label={`Floor ${floor}`}>
              {REPORT_ROOMS.filter((r) => r.floor === floor).map((r) => (
                <option key={r.id} value={r.id}>{roomTitle(r.id)}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        Item
        <input value={item} onChange={(e) => setItem(e.target.value)} maxLength={FOUND_ITEM_MAX} required placeholder="Blue notebook" />
      </label>
      <label>
        Where to pick it up
        <input value={where} onChange={(e) => setWhere(e.target.value)} maxLength={FOUND_LOCATION_MAX} required placeholder="At the Nexus front desk" />
      </label>
      <button className="btn primary" disabled={!details}>Save report</button>
      {posted && (
        <p className="notice" role="status">
          Report saved for {roomTitle(posted.roomId)}.
          {posted.notifyUser ? ` ${USERS[posted.notifyUser].name} was the last booker and has a notice.` : ''}
        </p>
      )}
    </form>
  );
}

export default function LostFound({ state, dispatch, onShow }) {
  const [query, setQuery] = useState('');
  const [floor, setFloor] = useState('all');
  const notices = unreadFoundNotices(state);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.lostItems
      .filter((l) => floor === 'all' || String(FLOOR_OF[l.roomId]) === floor)
      .filter((l) => !q || `${l.item} ${l.where} ${roomTitle(l.roomId)}`.toLowerCase().includes(q))
      .sort((a, b) => b.foundAt - a.foundAt);
  }, [state.lostItems, query, floor]);

  return (
    <div className="lf">
      <header className="page-head">
        <p className="kicker">
          <span className="caret">&gt;</span> lost &amp; found · nexus
        </p>
        <h1 className="page-title">
          Lost &amp; found<em>.</em>
        </h1>
        <p className="lede">Everything people have handed in at Nexus. Search for your item, or report something you found.</p>
      </header>

      {notices.length > 0 && (
        <section className="lf-notices" aria-label="Your notices">
          {notices.map((n) => (
            <div key={n.id} className="alert">
              <p className="eyebrow">for {USERS[state.user].name} · you booked this room last</p>
              <h3>{n.item} found in {roomTitle(n.roomId)}</h3>
              <p>Pick it up: {n.where}.</p>
              <div className="msg-actions">
                <button className="btn ghost" onClick={() => onShow(n.roomId)}>Show room</button>
                <button className="btn ghost" onClick={() => dispatch({ type: 'READ_FOUND_NOTICE', id: n.id })}>Dismiss</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="lf-grid">
        <section className="lf-list" aria-label="Found items">
          <div className="lf-filters">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search: bottle, scarf, O.1.09…"
              aria-label="Search found items"
            />
            <div className="seg-small" role="group" aria-label="Floor">
              {FLOOR_FILTERS.map((f) => (
                <button key={f.value} className={floor === f.value ? 'on' : ''} aria-pressed={floor === f.value} onClick={() => setFloor(f.value)}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <p className="lf-count" role="status">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </p>
          {items.length === 0 ? (
            <div className="lf-empty">
              <p><b>Nothing matches.</b></p>
              <p className="muted">Try another word or floor. If you lost something today, check back later or ask at the front desk.</p>
            </div>
          ) : (
            <ul className="lf-items">
              {items.map((l) => (
                <li key={l.id} className="lf-item">
                  <div className="lf-item-main">
                    <h3>{l.item}</h3>
                    <p>
                      <span className="muted">Found in</span> {roomTitle(l.roomId)} <span className="muted">· floor {FLOOR_OF[l.roomId]}</span>
                    </p>
                    <p><span className="muted">Pick up:</span> {l.where}</p>
                  </div>
                  <div className="lf-item-side">
                    <time dateTime={new Date(l.foundAt).toISOString()}>{foundWhen(l.foundAt, state.now)}</time>
                    <span className={`tag ${l.source === 'report' ? 'tag-report' : ''}`}>{l.source === 'report' ? 'reported' : 'sample'}</span>
                    <button className="btn small ghost" onClick={() => onShow(l.roomId)}>Show on map</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="lf-side">
          <ReportForm state={state} dispatch={dispatch} />
        </aside>
      </div>

      <footer className="foot">Reports are saved in this browser. Sample listings are fictional.</footer>
    </div>
  );
}
