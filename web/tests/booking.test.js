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
const { unreadFoundNotices } = await vite.ssrLoadModule('/src/sim/lostItems.js');
const { decodeBoardReply } = await vite.ssrLoadModule('/src/board/client.js');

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

const found = { type: 'REPORT_FOUND', id: 'found-test', roomId: LIVE_ROOM, item: ' Blue notebook ', where: ' Front desk ' };

test('a found report appears in Mira and creates a notice for the last booker', () => {
  const reported = reducer(createInitialState(), found);
  assert.equal(reported.lostItems[0].notifyUser, 'group7');
  assert.match(answer(reported, 'I lost my notebook in O.1.09').text, /Blue notebook.+Front desk/);
  assert.equal(unreadFoundNotices(reported).length, 0);
  const read = { type: 'READ_FOUND_NOTICE', id: found.id };
  const booker = reducer(reducer(reported, read), { type: 'SET_USER', user: 'group7' });
  assert.equal(unreadFoundNotices(booker).length, 1);
  assert.equal(unreadFoundNotices(reducer(booker, read)).length, 0);
  assert.ok(reducer(reported, { type: 'RESET', initial: createInitialState() }).lostItems.some((item) => item.id === found.id));
  assert.equal(reducer(reported, found), reported);
});

test('found reports use the board owner when known and skip notices while the board is offline', () => {
  const offline = reducer(createInitialState(), { type: 'BOARD_MODE', session: 1 });
  assert.equal(reducer(offline, found).lostItems[0].notifyUser, null);
  const paired = reducer(offline, { type: 'BOARD_STATUS', session: 1, snapshot: boardStatus('claimed', 'empty') });
  const group7 = reducer(paired, { type: 'SET_USER', user: 'group7' });
  assert.equal(reducer(group7, found).lostItems[0].notifyUser, 'lena');
  assert.equal(reducer(paired, { ...found, item: ' ' }), paired);
});

test('signed reply parsing accepts old firmware and carries a fresh relative mic level', () => {
  const body = '0000000000000000 released empty serial status 0123456789abcdef';
  const signature = '0'.repeat(64);
  assert.equal(decodeBoardReply(`${body} ${signature}`).snapshot.soundLevel, null);
  assert.equal(decodeBoardReply(`${body} -1 ${signature}`).snapshot.soundLevel, null);
  assert.equal(decodeBoardReply(`${body} 0 ${signature}`).snapshot.soundLevel, 0);
  assert.equal(decodeBoardReply(`${body} 101 ${signature}`), null);
  const snapshot = decodeBoardReply(`${body} 19 ${signature}`).snapshot;
  const paired = reducer(createInitialState(), { type: 'BOARD_MODE', session: 1 });
  const connected = reducer(paired, { type: 'BOARD_STATUS', session: 1, snapshot });
  assert.match(answer(connected, 'How quiet is O.1.09?').text, /19\/100 \(quiet\)/);
  const offline = reducer(connected, { type: 'BOARD_STATUS', session: 1, snapshot: null });
  assert.match(answer(offline, 'How quiet is O.1.09?').text, /quiet meter is unavailable/);
});
