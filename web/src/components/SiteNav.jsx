import { USERS } from '../sim/engine.js';
import { href } from '../router.js';
import Icon from './Icon.jsx';

const LINKS = [
  { path: '/', label: 'Home' },
  { path: '/map', label: 'Find a room' },
  { path: '/lost-found', label: 'Lost & found' },
  { path: '/about', label: 'About Mira' },
];

export default function SiteNav({ path, state, signedIn, notices, onSignOut, onOpenBookings }) {
  const me = USERS[state.user];
  return (
    <nav className="site-nav" aria-label="Main">
      <a className="nav-logo" href={href('/')} aria-label="Mira home">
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
          <span className={`nav-live ${state.board.snapshot && (!state.board.relay || state.board.live) ? 'on' : ''}`} role="status">
            {state.board.relay ? (!state.board.snapshot ? 'Waiting for Velxio' : state.board.live ? 'XIAO via Velxio' : 'Velxio paused') : state.board.manual ? 'XIAO Serial snapshot' : state.board.snapshot ? 'XIAO live' : 'XIAO offline'}
          </span>
        )}
        {signedIn ? (
          <>
            <a className="nav-me" href={href('/map')} title="My bookings" onClick={onOpenBookings}>
              <span className="avatar" aria-hidden="true">{me.name[0]}</span>
              {me.name}
              {notices > 0 && <span className="dot" aria-label={`${notices} notices`}>{notices}</span>}
            </a>
            <button className="btn quiet small" onClick={onSignOut} aria-label="Sign out">
              <Icon name="signOut" size={17} />
              <span className="sign-out-text">Sign out</span>
            </button>
          </>
        ) : (
          path !== '/login' && <a className="btn small primary" href={href('/login')}>Sign in</a>
        )}
      </div>
    </nav>
  );
}
