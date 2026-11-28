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
const { reducer, roomStatus, quietStudyStatus, ROOM_BY_ID } = await vite.ssrLoadModule('/src/sim/engine.js');
const { createInitialState, LIVE_ROOM } = await vite.ssrLoadModule('/src/sim/seed.js');
const { answer } = await vite.ssrLoadModule('/src/sim/assistant.js');
const { unreadFoundNotices } = await vite.ssrLoadModule('/src/sim/lostItems.js');
const { decodeBoardReply } = await vite.ssrLoadModule('/src/board/client.js');
const { parseSerialSnapshot } = await vite.ssrLoadModule('/src/board/serial.js');

const book = { type: 'BOOK', roomId: LIVE_ROOM, chat: true };
const boardStatus = (booking, occupancy, result = 'status') => ({ booking, occupancy, input: 'serial', result });

test('Serial import reads the last complete status and accepts older input labels', () => {
  const log = [
    'Nexus O.1.09 | RELEASED | occupancy=EMPTY | input=replay',
    'Claim refused.',
    'Nexus O.1.09 | CONFIRMED (Group 7) | occupancy=OCCUPIED | input=PRERECORDED_JPEG',
  ].join('\r\n');
  assert.deepEqual(parseSerialSnapshot(log), { booking: 'confirmed', occupancy: 'occupied', input: 'replay', soundLevel: null });
  assert.equal(parseSerialSnapshot('Nexus O.1.14 | RELEASED | occupancy=EMPTY | input=SERIAL'), null);
  assert.equal(parseSerialSnapshot('Nexus O.1.09 | UNKNOWN | occupancy=EMPTY | input=SERIAL'), null);
});

test('an imported snapshot explains the board result and never exposes a web claim', () => {
  const snapshot = parseSerialSnapshot('Nexus O.1.09 | RELEASED | occupancy=EMPTY | input=replay');
  const manual = reducer(createInitialState(), { type: 'BOARD_MODE', session: 1, serialSnapshot: snapshot });
  const reply = answer(manual, 'Is O.1.09 free?');
  assert.match(reply.text, /Imported from Velxio Serial/);
  assert.match(reply.text, /Send cq in Velxio Serial/);
  assert.ok(reply.actions.every((action) => action.type !== 'claim'));
  assert.equal(reducer(manual, book).claimFeedback.ok, false);
  assert.equal(reducer(manual, { type: 'BOARD_STATUS', session: 1, snapshot: null }), manual);
  const claimed = parseSerialSnapshot('Nexus O.1.09 | CLAIMED (Lena) | occupancy=EMPTY | input=replay');
  const refreshed = reducer(manual, { type: 'BOARD_MODE', session: 2, serialSnapshot: claimed });
  assert.equal(roomStatus(refreshed, LIVE_ROOM).owner, 'Lena');
  assert.equal(roomStatus(reducer(refreshed, { type: 'BOARD_MODE', session: null }), LIVE_ROOM).board, undefined);
});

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

const useProfile = (state, user) => reducer(state, { type: 'SET_USER', user });
const setQuiet = (state, quiet) => reducer(state, { type: 'SET_SIMULATED_QUIET', roomId: LIVE_ROOM, quiet });
const sharing = (state) => quietStudyStatus(state, LIVE_ROOM);
const studyAction = (state, change) => ({ type: 'QUIET_STUDY', roomId: LIVE_ROOM, bookingId: sharing(state).bookingId, change });

test('shared quiet study requires a host offer, quiet reading, and spare seat and keeps the booking', () => {
  const arrived = reducer(createInitialState(), { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true, count: 3 });
  const quiet = setQuiet(arrived, true);
  assert.equal(reducer(quiet, studyAction(quiet, 'open')), quiet);
  const host = useProfile(quiet, 'group7');
  const opened = reducer(host, studyAction(host, 'open'));
  const guest = useProfile(opened, 'lena');
  assert.match(answer(guest, 'Can I join a quiet study session?').text, /O\.1\.09.*one seat open/);
  assert.equal(answer(guest, 'Can I join quiet study on floor 2?').actions, undefined);
  const join = studyAction(guest, 'join');
  const noisy = setQuiet(guest, false);
  assert.equal(reducer(noisy, join), noisy);
  const full = setQuiet(reducer(guest, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true, count: ROOM_BY_ID[LIVE_ROOM].seats }), true);
  assert.equal(reducer(full, join), full);
  const joined = reducer(guest, join);
  assert.equal(sharing(joined).share.guest, 'lena');
  assert.equal(roomStatus(joined, LIVE_ROOM).booking.by, 'Group 7');
  assert.equal(reducer(joined, join), joined);
  const left = reducer(joined, studyAction(joined, 'leave'));
  assert.equal(sharing(left).canJoin, true);
  const closing = useProfile(left, 'group7');
  assert.equal(sharing(reducer(closing, studyAction(closing, 'close'))).share, null);
});

test('a paired session uses board camera and sound data and closes sharing when the booking is reset', () => {
  const serialized = '0000000000000000 confirmed occupied replay status 0123456789abcdef';
  const snapshot = decodeBoardReply(`${serialized} 20 ${'0'.repeat(64)}`).snapshot;
  const paired = reducer(createInitialState(), { type: 'BOARD_MODE', session: 1 });
  const report = (state, next) => reducer(state, { type: 'BOARD_STATUS', session: 1, snapshot: next });
  const occupied = report(paired, snapshot);
  assert.match(answer(occupied, 'Is O.1.09 free?').text, /prerecorded camera frames/);
  const host = useProfile(occupied, 'group7');
  const open = studyAction(host, 'open');
  const toneUnavailable = report(host, { ...snapshot, soundLevel: null });
  assert.equal(setQuiet(toneUnavailable, true), toneUnavailable);
  assert.equal(reducer(toneUnavailable, open), toneUnavailable);
  const guest = useProfile(reducer(host, open), 'lena');
  const join = studyAction(guest, 'join');
  assert.equal(sharing(report(guest, { ...snapshot, soundLevel: 85 })).canJoin, false);
  const disconnected = report(guest, null);
  assert.equal(sharing(disconnected), null);
  assert.equal(sharing(report(disconnected, snapshot)).canJoin, false);
  const reset = report(guest, { ...snapshot, booking: 'reserved', occupancy: 'empty' });
  const laterBooking = report(reset, snapshot);
  assert.equal(reducer(laterBooking, join), laterBooking);
});

test('a board followed through Velxio is read-only, keeps one session, and pauses when live output is lost', () => {
  const following = reducer(createInitialState(), { type: 'BOARD_MODE', session: 7, relay: true });
  assert.equal(roomStatus(following, LIVE_ROOM).kind, 'unknown');
  assert.match(answer(following, 'Is O.1.09 free?').text, /Waiting for a current reading/);
  const relay = (state, snapshot, live = true, session = 7) => reducer(state, { type: 'BOARD_RELAY', session, snapshot, live });
  const released = relay(following, { booking: 'released', occupancy: 'empty', input: 'replay', soundLevel: null });
  assert.equal(roomStatus(released, LIVE_ROOM).kind, 'free');
  assert.equal(roomStatus(released, LIVE_ROOM).live, true);
  assert.match(answer(released, 'Is O.1.09 free?').text, /Following the XIAO in Velxio live/);
  // Mira never claims for the board in relay mode, and a stray chat claim adds no browser booking.
  assert.equal(answer(released, 'Is O.1.09 free?').actions.some((action) => action.type === 'claim'), false);
  assert.equal(reducer(released, book).bookings.length, released.bookings.length);
  // Updates from an older follow period, for a paired MQTT board, or MQTT updates for a relay board are ignored.
  assert.equal(relay(released, { booking: 'claimed', occupancy: 'empty', input: 'replay' }, true, 6), released);
  const paired = reducer(createInitialState(), { type: 'BOARD_MODE', session: 8 });
  assert.equal(relay(paired, { booking: 'released', occupancy: 'empty', input: 'replay' }, true, 8), paired);
  assert.equal(reducer(released, { type: 'BOARD_STATUS', session: 7, snapshot: boardStatus('claimed', 'empty') }), released);

  // Later board events stay in the same follow period.
  const confirmed = { booking: 'confirmed', occupancy: 'occupied', input: 'replay', soundLevel: null };
  const later = relay(relay(released, confirmed), { ...confirmed, input: 'camera' });
  assert.equal(later.board.session, 7);

  // When the live output disappears, the last booker is shown as last known and claims stay paused.
  const lost = relay(later, { ...confirmed, occupancy: 'unknown' }, false);
  const status = roomStatus(lost, LIVE_ROOM);
  assert.deepEqual([status.kind, status.owner, status.live], ['unknown', 'Group 7', false]);
  const explanation = answer(lost, 'Is O.1.09 free?').text;
  assert.match(explanation, /cannot see the XIAO’s live output/);
  assert.match(explanation, /Last known booking: Group 7/);
  // A rebooting board has live output but no state yet.
  assert.equal(roomStatus(relay(lost, null, true), LIVE_ROOM).kind, 'unknown');
});
