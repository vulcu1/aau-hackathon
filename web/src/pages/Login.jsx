import { USERS } from '../sim/engine.js';
import { href } from '../router.js';
import Icon from '../components/Icon.jsx';

const ABOUT = {
  lena: 'Looking for a place to study. Finds free rooms, claims released ones, reports found items.',
  group7: 'Holds the O.1.09 reservation. Gets the “Are you still coming?” reminder and lost-item notices.',
};

export default function Login({ state, signedIn, onSignIn }) {
  return (
    <div className="login">
      <div className="login-card">
        <h1 className="page-title">Sign in to Mira</h1>
        <p className="page-sub">Pick a demo profile. In a real deployment this would be your university single sign-on.</p>

        <ul className="profiles">
          {Object.values(USERS).map((u) => (
            <li key={u.id}>
              <button className="profile" aria-current={signedIn && state.user === u.id ? 'true' : undefined} onClick={() => onSignIn(u.id)}>
                <span className="avatar big" aria-hidden="true">{u.name[0]}</span>
                <span className="profile-text">
                  <b>{u.name}</b>
                  <small>{u.role}</small>
                  <span>{ABOUT[u.id]}</span>
                </span>
                <Icon name="arrowRight" className="go" size={20} />
              </button>
            </li>
          ))}
        </ul>

        <p className="login-note">
          Demo only: there are no passwords and no real accounts. You can switch profiles at any time on the <a href={href('/map')}>map</a>.
        </p>
      </div>
    </div>
  );
}
