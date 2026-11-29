import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-door-test',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { reducer } = await vite.ssrLoadModule('/src/sim/engine.js');
const { createInitialState, LIVE_ROOM } = await vite.ssrLoadModule('/src/sim/seed.js');
const { boardDoorSign, doorSign, SIGN_TONES } = await vite.ssrLoadModule('/src/board/doorSign.js');

const firmware = readFileSync(new URL('../../firmware/AskTheRoom/DoorSign.h', import.meta.url), 'utf8');
const literals = new Set(Array.from(firmware.matchAll(/"([^"\n]*)"/g), (match) => match[1]));
const BOOKINGS = ['reserved', 'grace', 'confirmed', 'released', 'claimed'];
const OCCUPANCY = ['empty', 'occupied', 'unknown'];

test('the web door sign says exactly what the XIAO screen says for every board state', () => {
  // Same decision table as DoorSign.h, written out so a wording change on either side fails here.
  const expected = {
    'reserved/empty': ['booked', 'RESERVED', 'Group 7'],
    'grace/empty': ['noShow', 'NO-SHOW?', 'Group 7: check in now'],
    'released/empty': ['free', 'FREE', 'Released: nobody came'],
    'claimed/empty': ['booked', 'BOOKED', 'Lena: study session'],
    'confirmed/empty': ['booked', 'BOOKED', 'Group 7 confirmed'],
    'claimed/occupied': ['inUse', 'IN USE', 'Lena: study session'],
    'released/occupied': ['inUse', 'OCCUPIED', 'Not booked'],
    'confirmed/occupied': ['inUse', 'IN USE', 'Group 7 checked in'],
    'released/unknown': ['checking', 'CHECKING', 'Not booked'],
    'claimed/unknown': ['checking', 'CHECKING', 'Booked: Lena'],
    'grace/unknown': ['checking', 'CHECKING', 'Booked: Group 7'],
  };
  for (const booking of BOOKINGS) {
    for (const occupancy of OCCUPANCY) {
      const sign = boardDoorSign(booking, occupancy);
      for (const text of [sign.title, sign.detail, sign.hint]) {
        assert.ok(literals.has(text), `"${text}" (${booking}/${occupancy}) is not in DoorSign.h`);
      }
      assert.ok(Object.hasOwn(SIGN_TONES, sign.tone));
      const want = expected[`${booking}/${occupancy}`];
      if (want) assert.deepEqual([sign.tone, sign.title, sign.detail], want, `${booking}/${occupancy}`);
    }
  }
  // Colours match the RGB565 values on the board.
  const rgb565 = (hex) => `0x${(((parseInt(hex.slice(1, 3), 16) >> 3) << 11) | ((parseInt(hex.slice(3, 5), 16) >> 2) << 5) |
    (parseInt(hex.slice(5, 7), 16) >> 3)).toString(16).toUpperCase().padStart(4, '0')}`;
  for (const hex of Object.values(SIGN_TONES)) assert.ok(firmware.includes(rgb565(hex)), `${hex} missing as ${rgb565(hex)}`);
});

test('the door sign follows the simulation, a followed board, and a lost connection', () => {
  let state = createInitialState();
  assert.deepEqual([doorSign(state).title, doorSign(state).detail, doorSign(state).source], ['RESERVED', 'Group 7', 'Simulated']);
  state = reducer(state, { type: 'JUMP', minutes: 5 });
  assert.equal(doorSign(state).title, 'NO-SHOW?');
  assert.match(doorSign(state).hint, /Released at 14:15/);
  state = reducer(state, { type: 'JUMP', minutes: 5 });
  assert.deepEqual([doorSign(state).tone, doorSign(state).title, doorSign(state).detail], ['free', 'FREE', 'Released: nobody came']);
  state = reducer(state, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true, count: 2 });
  assert.deepEqual([doorSign(state).title, doorSign(state).detail], ['OCCUPIED', 'Not booked']);

  let board = reducer(createInitialState(), { type: 'BOARD_MODE', session: 3, relay: true });
  assert.deepEqual([doorSign(board).title, doorSign(board).detail, doorSign(board).source], ['CHECKING', 'Waiting for the XIAO', 'XIAO paused']);
  board = reducer(board, { type: 'BOARD_RELAY', session: 3, live: true, snapshot: { booking: 'grace', occupancy: 'empty', input: 'replay' } });
  assert.deepEqual([doorSign(board).title, doorSign(board).source], ['NO-SHOW?', 'Live from the XIAO in Velxio']);
  board = reducer(board, { type: 'BOARD_RELAY', session: 3, live: false, snapshot: { booking: 'grace', occupancy: 'unknown', input: 'replay' } });
  assert.deepEqual([doorSign(board).title, doorSign(board).detail, doorSign(board).source], ['CHECKING', 'Booked: Group 7', 'XIAO paused']);
});
