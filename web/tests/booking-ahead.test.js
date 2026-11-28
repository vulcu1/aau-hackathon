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
const E = await vite.ssrLoadModule('/src/sim/engine.js');
const { createInitialState, LIVE_ROOM } = await vite.ssrLoadModule('/src/sim/seed.js');
const { reducer, bookingProblem, addDays, roomStatus } = E;

const MIN = 60_000;
const at = (state, days, h, m = 0) => addDays(state.now, days) + (h * 60 + m) * MIN;
const reserve = (state, roomId, start, minutes) => reducer(state, { type: 'RESERVE', roomId, start, minutes });
const mineFor = (state, by) => state.bookings.filter((b) => b.by === by);

test('advance bookings follow the 30 min to 4 h rule, opening hours and the 14-day window', () => {
  const s = createInitialState();
  const room = 'O.1.13';
  const ok = reserve(s, room, at(s, 3, 10), 90);
  assert.equal(ok.bookingFeedback.ok, true);
  assert.equal(ok.bookings.length, s.bookings.length + 1);
  assert.equal(ok.bookings.at(-1).by, 'Lena');

  const problem = (start, minutes) => bookingProblem(s, { roomId: room, start, end: start + minutes * MIN });
  assert.match(problem(at(s, 3, 10), 20), /at least 30/);
  assert.match(problem(at(s, 3, 10), 270), /at most 4 hours/);
  assert.match(problem(at(s, 3, 10, 15), 60), /half hour/);
  assert.match(problem(at(s, 3, 7), 60), /open at 08:00/);
  assert.match(problem(at(s, 3, 21, 30), 60), /end by 22:00/);
  assert.match(problem(at(s, 15, 10), 60), /14 days/);
  assert.equal(problem(at(s, 14, 10), 60), null);
  assert.match(problem(s.now - 30 * MIN, 60), /already passed/);
});

test('overlapping bookings are refused and the rejected booking is not added', () => {
  const s = createInitialState();
  const clash = reserve(s, 'O.1.15', at(s, 1, 11), 60); // Lena's seeded exam prep is 10:00–12:00 tomorrow
  assert.equal(clash.bookingFeedback.ok, false);
  assert.match(clash.bookingFeedback.text, /Lena has it tomorrow 10:00–12:00/);
  assert.equal(clash.bookings.length, s.bookings.length);
  assert.equal(reserve(s, 'O.1.15', at(s, 1, 12), 60).bookingFeedback.ok, true);
});

test('extending stays within 4 hours and stops at the next booking', () => {
  const s = createInitialState();
  const exam = mineFor(s, 'Lena').find((b) => b.title === 'Exam prep'); // 2 h
  const plus1 = reducer(s, { type: 'EXTEND', bookingId: exam.id, minutes: 60 });
  assert.equal(plus1.bookings.find((b) => b.id === exam.id).end, exam.end + 60 * MIN);
  const plus2 = reducer(plus1, { type: 'EXTEND', bookingId: exam.id, minutes: 60 });
  const tooLong = reducer(plus2, { type: 'EXTEND', bookingId: exam.id, minutes: 30 });
  assert.match(tooLong.bookingFeedback.text, /at most 4 hours/);

  const blocked = reserve(s, 'O.1.15', at(s, 1, 12), 60);
  const stopped = reducer(blocked, { type: 'EXTEND', bookingId: exam.id, minutes: 30 });
  assert.equal(stopped.bookingFeedback.ok, false);
  assert.equal(stopped.bookings.find((b) => b.id === exam.id).end, exam.end);

  const asGroup7 = reducer(reducer(s, { type: 'SET_USER', user: 'group7' }), { type: 'EXTEND', bookingId: exam.id, minutes: 30 });
  assert.match(asGroup7.bookingFeedback.text, /Only the booker/);
});

test('only the booker can cancel a future booking, and the slot opens up again', () => {
  const s = createInitialState();
  const exam = mineFor(s, 'Lena').find((b) => b.title === 'Exam prep');
  const asGroup7 = reducer(s, { type: 'SET_USER', user: 'group7' });
  assert.equal(reducer(asGroup7, { type: 'CANCEL', bookingId: exam.id }), asGroup7);
  const cancelled = reducer(s, { type: 'CANCEL', bookingId: exam.id });
  assert.equal(cancelled.bookings.find((b) => b.id === exam.id).status, 'cancelled');
  assert.equal(reserve(cancelled, 'O.1.15', at(s, 1, 10), 120).bookingFeedback.ok, true);
});

test('claiming now uses the same limits and O.1.09 stays with the board while paired', () => {
  const released = reducer(reducer(createInitialState(), { type: 'JUMP', minutes: 5 }), { type: 'JUMP', minutes: 5 });
  const claimed = reducer(released, { type: 'BOOK', roomId: LIVE_ROOM, minutes: 240 });
  const b = claimed.bookings.at(-1);
  assert.equal(b.end, addDays(released.now, 0) + (16 * 60 + 30) * MIN); // capped by the 16:30 board meeting
  assert.equal(roomStatus(claimed, LIVE_ROOM).booking.by, 'Lena');

  const paired = reducer(createInitialState(), { type: 'BOARD_MODE', session: 1 });
  const locked = reserve(paired, LIVE_ROOM, at(paired, 2, 10), 60);
  assert.match(locked.bookingFeedback.text, /through the XIAO/);
  assert.equal(locked.bookings.length, paired.bookings.length);
});
