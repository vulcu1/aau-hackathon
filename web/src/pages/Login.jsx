import { USERS } from '../sim/engine.js';
import { href } from '../router.js';

const ABOUT = {
  lena: 'Looking for a place to study. Finds free rooms, claims released ones, reports found items.',
  group7: 'Holds the O.1.09 reservation. Gets the “Are you still coming?” reminder and lost-item notices.',
};

export default function Login({ state, signedIn, onSignIn }) {
  return (
    <div className="login">
      <div className="login-card">
        <p className="kicker">
          <span className="caret">&gt;</span> sign in
        </p>
        <h1 className="login-title">
          Welcome to Mira<em>.</em>
        </h1>
        <p className="lede">Pick a demo profile. In a real deployment this would be your university single sign-on.</p>

        <ul className="profiles">
          {Object.values(USERS).map((u) => (
            <li key={u.id}>
              <button className={`profile ${signedIn && state.user === u.id ? 'on' : ''}`} onClick={() => onSignIn(u.id)}>
                <span className="avatar big" aria-hidden="true">{u.name[0]}</span>
                <span className="profile-text">
                  <b>{u.name}</b>
                  <small>{u.role}</small>
                  <span>{ABOUT[u.id]}</span>
                </span>
                <span className="profile-go" aria-hidden="true">→</span>
              </button>
            </li>
          ))}
        </ul>

        <p className="login-note">
          Demo only: there are no passwords and no real accounts. You can still switch profiles at any time on the <a href={href('/map')}>map</a>.
        </p>
      </div>
    </div>
  );
}
