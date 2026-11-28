import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-test',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());
const { reducer, roomStatus } = await vite.ssrLoadModule('/src/sim/engine.js');
const { createInitialState, LIVE_ROOM } = await vite.ssrLoadModule('/src/sim/seed.js');
const { answer } = await vite.ssrLoadModule('/src/sim/assistant.js');

const book = { type: 'BOOK', roomId: LIVE_ROOM, chat: true };
const boardStatus = (booking, occupancy, result = 'status') => ({ booking, occupancy, input: 'serial', result });

function releasedRoom() {
  const initial = createInitialState();
  const warn = reducer(initial, { type: 'JUMP', minutes: 5 });
  return reducer(warn, { type: 'JUMP', minutes: 5 });
}

test('a stale chat claim after an arrival does not create a booking', () => {
  const released = releasedRoom();
  assert.ok(answer(released, 'Is O.1.09 free?').actions.some((action) => action.type === 'claim'));
  const occupied = reducer(released, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true });
  const denied = reducer(occupied, book);
  assert.deepEqual(denied.bookings, occupied.bookings);
  assert.match(denied.messages.at(-1).text, /no longer available/);
});

test('a browser claim is rechecked and duplicate claims are refused', () => {
  const accepted = reducer(releasedRoom(), book);
  const refused = reducer(accepted, book);
  assert.equal(accepted.claimFeedback.ok, true);
  assert.equal(refused.claimFeedback.ok, false);
  assert.deepEqual(refused.bookings, accepted.bookings);
});

test('O.1.09 uses board status while paired and stops offering claims when disconnected', () => {
  const paired = reducer(releasedRoom(), { type: 'BOARD_MODE', session: 1 });
  assert.equal(roomStatus(paired, LIVE_ROOM).kind, 'unknown');
  const released = reducer(paired, { type: 'BOARD_STATUS', session: 1, snapshot: boardStatus('released', 'empty') });
  assert.equal(roomStatus(released, LIVE_ROOM).kind, 'free');
  assert.equal(reducer(released, book).claimFeedback.ok, false);
  const accepted = reducer(released, { type: 'BOARD_CLAIM_DONE', session: 1, snapshot: boardStatus('claimed', 'empty', 'accepted'), chat: true });
  assert.equal(accepted.claimFeedback.ok, true);
  assert.equal(roomStatus(accepted, LIVE_ROOM).owner, 'Lena');
  assert.deepEqual(accepted.bookings, paired.bookings);
  const offline = reducer(accepted, { type: 'BOARD_STATUS', session: 1, snapshot: null });
  assert.equal(roomStatus(offline, LIVE_ROOM).kind, 'unknown');
  assert.equal(answer(offline, 'Is O.1.09 free?').actions.some((action) => action.type === 'claim'), false);
});

test('browser controls and a response from a previous connection cannot replace board state', () => {
  const paired = reducer(createInitialState(), { type: 'BOARD_MODE', session: 2 });
  const protectedRoom = reducer(paired, { type: 'BOARD_STATUS', session: 2, snapshot: boardStatus('confirmed', 'occupied') });
  assert.equal(reducer(protectedRoom, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: false }), protectedRoom);
  assert.equal(reducer(protectedRoom, { type: 'BOARD_STATUS', session: 1, snapshot: boardStatus('released', 'empty') }), protectedRoom);
  assert.equal(roomStatus(reducer(protectedRoom, { type: 'RESET', initial: createInitialState() }), LIVE_ROOM).kind, 'occupied');
});
