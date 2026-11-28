import { USERS } from '../sim/engine.js';
import { href } from '../router.js';

const LINKS = [
  { path: '/', label: 'Home' },
  { path: '/map', label: 'Find a room' },
  { path: '/lost-found', label: 'Lost & found' },
];

export default function SiteNav({ path, state, signedIn, notices, onSignOut, onOpenBookings }) {
  const me = USERS[state.user];
  return (
    <nav className="site-nav" aria-label="Main">
      <a className="nav-logo" href={href('/')}>
        Mira<em>.</em>
      </a>
      <ul className="nav-links">
        {LINKS.map((l) => (
          <li key={l.path}>
            <a href={href(l.path)} aria-current={path === l.path ? 'page' : undefined}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
      <div className="nav-account">
        {state.board && (
          <span className={`nav-live ${state.board.snapshot ? 'on' : ''}`}>
            {state.board.manual ? 'XIAO Serial snapshot' : state.board.snapshot ? 'XIAO live' : 'XIAO offline'}
          </span>
        )}
        {signedIn ? (
          <>
            <a className="nav-me" href={href('/map')} title="My bookings" onClick={onOpenBookings}>
              <span className="avatar" aria-hidden="true">{me.name[0]}</span>
              {me.name}
              {notices > 0 && <span className="dot" aria-label={`${notices} notices`}>{notices}</span>}
            </a>
            <button className="nav-out" onClick={onSignOut}>Sign out</button>
          </>
        ) : (
          path !== '/login' && <a className="btn small primary" href={href('/login')}>Sign in</a>
        )}
      </div>
    </nav>
  );
}
