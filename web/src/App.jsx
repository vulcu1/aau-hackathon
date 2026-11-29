import { useEffect, useReducer, useRef, useState } from 'react';
import { reducer, USERS, ROOM_BY_ID } from './sim/engine.js';
import { createInitialState, LIVE_ROOM } from './sim/seed.js';
import { loadFoundReports, saveFoundReports, unreadFoundNotices } from './sim/lostItems.js';
import { useBoardLink } from './board/useBoardLink.js';
import { relayHint, useVelxioRelay } from './board/useVelxioRelay.js';
import { useRoute, navigate } from './router.js';
import SiteNav from './components/SiteNav.jsx';
import DemoControls from './components/DemoControls.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import LostFound from './pages/LostFound.jsx';
import About from './pages/About.jsx';
import DoorSign from './pages/DoorSign.jsx';

const SESSION_KEY = 'mira-session-v1';

function loadSession() {
  try {
    const id = localStorage.getItem(SESSION_KEY);
    return Object.hasOwn(USERS, id) ? id : null;
  } catch {
    return null;
  }
}

function saveSession(id) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // The demo sign-in still works for this page when storage is blocked.
  }
}

function createAppState() {
  const demo = createInitialState();
  const user = loadSession() ?? demo.user;
  return { ...demo, user, lostItems: [...loadFoundReports(ROOM_BY_ID, USERS), ...demo.lostItems] };
}

export default function App() {
  const path = useRoute();
  const [state, dispatch] = useReducer(reducer, undefined, createAppState);
  const [signedIn, setSignedIn] = useState(() => loadSession() != null);
  const [floor, setFloor] = useState(1);
  const [selected, setSelected] = useState(LIVE_ROOM);
  const [tab, setTab] = useState('assistant');
  const [pairing, setPairing] = useState(null);
  const nextSession = useRef(0);
  const panelScroll = useRef(false);
  const [panelRequest, setPanelRequest] = useState(0);
  const claimOnBoard = useBoardLink(pairing, dispatch);
  // ?serial-relay=1 starts Mira already following Velxio. Otherwise use Follow Velxio in demo controls.
  const relay = useVelxioRelay({
    initiallyOn: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('serial-relay') === '1',
    dispatch,
    nextSession,
    onFirstSnapshot: () => {
      setSelected(LIVE_ROOM);
      setFloor(ROOM_BY_ID[LIVE_ROOM].floor);
      setTab('room');
    },
  });

  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'TICK', realMs: 1000 }), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => saveFoundReports(state.lostItems), [state.lostItems]);
  useEffect(() => saveSession(signedIn ? state.user : null), [signedIn, state.user]);

  const show = (roomId) => {
    if (!roomId) return;
    setSelected(roomId);
    setFloor(ROOM_BY_ID[roomId].floor);
    setTab('room');
    panelScroll.current = true;
    setPanelRequest((n) => n + 1);
    navigate('/map');
  };

  // On narrow screens the room panel sits below the map: Dashboard scrolls to it once per request.
  const takePanelScroll = () => {
    const pending = panelScroll.current;
    panelScroll.current = false;
    return pending;
  };

  const signIn = (user) => {
    dispatch({ type: 'SET_USER', user });
    setSignedIn(true);
    navigate('/map');
  };

  const signOut = () => {
    setSignedIn(false);
    dispatch({ type: 'SET_USER', user: 'lena' });
    navigate('/');
  };

  const openBookings = () => {
    setTab('bookings');
    navigate('/map');
  };

  const pairBoard = (code) => {
    relay.setOn(false);
    nextSession.current += 1;
    const session = code ? nextSession.current : null;
    dispatch({ type: 'BOARD_MODE', session });
    setPairing(code ? { code, session } : null);
  };

  const followVelxio = () => {
    setPairing(null);
    relay.setOn(true);
  };

  const importBoardStatus = (serialSnapshot) => {
    relay.setOn(false);
    nextSession.current += 1;
    dispatch({ type: 'BOARD_MODE', session: nextSession.current, serialSnapshot });
    setPairing(null);
    show(LIVE_ROOM);
  };

  const claim = (roomId, chat = false, minutes = 60) => {
    if (roomId !== LIVE_ROOM || !state.board) {
      dispatch({ type: 'BOOK', roomId, minutes, chat });
    } else if (state.board.relay) {
      dispatch({ type: 'CLAIM_FEEDBACK', roomId, chat, text: 'Mira is following Velxio, so the XIAO runs the claim: the automatic replay claims for Lena, or send c in Velxio Serial.' });
    } else if (state.board.manual) {
      dispatch({ type: 'CLAIM_FEEDBACK', roomId, chat, text: 'Send cq in Velxio Serial to attempt the claim and import the result.' });
    } else if (state.user === 'lena') {
      claimOnBoard(state.board.session, chat);
    } else {
      dispatch({ type: 'CLAIM_FEEDBACK', roomId, chat, text: 'Switch to Lena to claim O.1.09 in the board demo.' });
    }
  };

  const me = USERS[state.user];
  const myWarnings = state.bookings.filter((b) => b.by === me.name && b.status === 'warned' && (!state.board || b.roomId !== LIVE_ROOM)).length
    + Number(state.user === 'group7' && state.board?.snapshot?.booking === 'grace') + unreadFoundNotices(state).length;

  // The door sign is a kiosk view: no site navigation or demo controls.
  if (path === '/door') return <DoorSign state={state} />;

  return (
    <div className="app">
      <SiteNav path={path} state={state} signedIn={signedIn} notices={myWarnings} onSignOut={signOut} onOpenBookings={openBookings} />

      {path === '/' && <Home state={state} onShow={show} />}
      {path === '/login' && <Login state={state} signedIn={signedIn} onSignIn={signIn} />}
      {path === '/lost-found' && <LostFound state={state} dispatch={dispatch} onShow={show} />}
      {path === '/about' && <About />}
      {path === '/map' && (
        <Dashboard
          state={state}
          dispatch={dispatch}
          floor={floor}
          setFloor={setFloor}
          selected={selected}
          show={show}
          tab={tab}
          setTab={setTab}
          claim={claim}
          warnings={myWarnings}
          panelRequest={panelRequest}
          takePanelScroll={takePanelScroll}
        />
      )}

      {(path === '/map' || path === '/lost-found') && (
        <DemoControls state={state} dispatch={dispatch} selected={selected} onPairBoard={pairBoard}
          onImportBoard={importBoardStatus} onFollowVelxio={followVelxio}
          relayHint={relayHint({ on: relay.on, info: relay.info, missing: relay.missing, following: Boolean(state.board?.relay && state.board.snapshot) })}
          canFollowVelxio={!relay.on && Boolean(relay.info?.extension)}
          roomControls={path === '/map'} />
      )}
    </div>
  );
}
