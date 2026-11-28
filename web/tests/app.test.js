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
const { reducer, roomStatus, endOfDay } = await vite.ssrLoadModule('/src/sim/engine.js');
const { createInitialState, LIVE_ROOM } = await vite.ssrLoadModule('/src/sim/seed.js');
const { answer } = await vite.ssrLoadModule('/src/sim/assistant.js');

test('reset keeps the signed-in profile and returns the building to 14:05', () => {
  const start = createInitialState();
  const moved = reducer(reducer(start, { type: 'SET_USER', user: 'group7' }), { type: 'JUMP', minutes: 30 });
  const reset = reducer(moved, { type: 'RESET', initial: createInitialState() });
  assert.equal(reset.user, 'group7');
  assert.equal(reset.now, start.now);
});

test('the demo clock starts paused and stops at the end of the day', () => {
  const start = createInitialState();
  assert.equal(start.running, false);
  assert.equal(reducer(start, { type: 'TICK', realMs: 1000 }), start);

  let s = reducer(reducer(start, { type: 'SET_RUNNING', running: true }), { type: 'SET_SPEED', speed: 60 });
  for (let i = 0; i < 3600; i++) s = reducer(s, { type: 'TICK', realMs: 1000 });
  assert.equal(s.now, endOfDay(start.now));
  assert.equal(s.running, false);
  assert.equal(new Date(s.now).getDate(), new Date(start.now).getDate());
  assert.equal(reducer(s, { type: 'JUMP', minutes: 5 }).now, s.now);
});

test('a claim message disappears once the room status changes', () => {
  const released = reducer(reducer(createInitialState(), { type: 'JUMP', minutes: 5 }), { type: 'JUMP', minutes: 5 });
  const claimed = reducer(released, { type: 'BOOK', roomId: LIVE_ROOM });
  assert.equal(claimed.claimFeedback.ok, true);
  assert.equal(claimed.claimFeedback.kind, roomStatus(claimed, LIVE_ROOM).kind);
  const arrived = reducer(claimed, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true });
  assert.notEqual(arrived.claimFeedback.kind, roomStatus(arrived, LIVE_ROOM).kind);
});

test('the assistant understands quietly, room requests with social words, and "can" questions', () => {
  const s = createInitialState();
  assert.match(answer(s, 'Where can I study quietly?').text, /noise level/);
  assert.doesNotMatch(answer(s, 'I need a room to talk with my group').text, /Open areas/);
  assert.match(answer(s, 'Can I play music in O.1.09?').text, /^O\.1\.09/);
  assert.match(answer(s, 'Where can we hang out?').text, /Open areas/);
});
