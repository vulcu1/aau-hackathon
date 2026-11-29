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
const { BOARD_DOOR_SIGNS, boardDoorSign, doorSign, noiseWord, SIGN_TONES } = await vite.ssrLoadModule('/src/board/doorSign.js');

const firmware = readFileSync(new URL('../../firmware/AskTheRoom/DoorSign.h', import.meta.url), 'utf8');
const lowerFirst = (name) => name[0].toLowerCase() + name.slice(1);

test('the web door sign matches the XIAO table row by row, including colours', () => {
  const rows = Array.from(firmware.matchAll(
    /\{BookingState::(\w+), Occupancy::(\w+), \{SignTone::(\w+), "([^"]*)", "([^"]*)", "([^"]*)"\}\}/g,
  ), ([, booking, occupancy, tone, title, detail, hint]) => [`${lowerFirst(booking)}/${lowerFirst(occupancy)}`, { tone: lowerFirst(tone), title, detail, hint }]);
  assert.equal(rows.length, 15, 'DoorSign.h should list every booking x occupancy pair');
  assert.deepEqual(Object.fromEntries(rows), JSON.parse(JSON.stringify(BOARD_DOOR_SIGNS)));
  for (const [key, row] of rows) {
    const [booking, occupancy] = key.split('/');
    assert.deepEqual({ ...boardDoorSign(booking, occupancy) }, row, key);
  }

  const colours = Object.fromEntries(Array.from(firmware.matchAll(/case SignTone::(\w+): return (0x[0-9A-F]{4});/g),
    ([, tone, value]) => [lowerFirst(tone), value]));
  const rgb565 = (hex) => `0x${(((parseInt(hex.slice(1, 3), 16) >> 3) << 11) | ((parseInt(hex.slice(3, 5), 16) >> 2) << 5) |
    (parseInt(hex.slice(5, 7), 16) >> 3)).toString(16).toUpperCase().padStart(4, '0')}`;
  assert.deepEqual(Object.keys(colours).sort(), Object.keys(SIGN_TONES).sort());
  for (const [tone, hex] of Object.entries(SIGN_TONES)) assert.equal(colours[tone], rgb565(hex), tone);

  // Same noise words and thresholds as noiseWord() on the board.
  for (const [level, word] of [[-1, 'no reading'], [0, 'quiet'], [29, 'quiet'], [30, 'talking'], [59, 'talking'], [60, 'loud'], [100, 'loud']]) {
    assert.equal(noiseWord(level), word);
  }
  for (const word of ['no reading', 'quiet', 'talking', 'loud']) assert.ok(firmware.includes(`"${word}"`), word);
});

test('white sign text meets WCAG large-text contrast on every tone', () => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const [tone, hex] of Object.entries(SIGN_TONES)) {
    const ratio = 1.05 / (luminance(hex) + 0.05);
    assert.ok(ratio >= 3, `${tone} ${hex} gives ${ratio.toFixed(2)}:1`);
  }
});

test('the door sign follows the simulation, a followed board, its noise level, and a lost connection', () => {
  let state = createInitialState();
  let sign = doorSign(state);
  assert.deepEqual([sign.title, sign.detail, sign.source], ['RESERVED', 'Group 7', 'Simulated']);
  state = reducer(state, { type: 'JUMP', minutes: 5 });
  assert.equal(doorSign(state).title, 'NO-SHOW?');
  assert.match(doorSign(state).hint, /Released at 14:15/);
  state = reducer(state, { type: 'JUMP', minutes: 5 });
  sign = doorSign(state);
  assert.deepEqual([sign.tone, sign.title, sign.detail, sign.hint], ['free', 'FREE', 'Booking released', 'Claim it in Mira']);
  // Lena's claim in the simulation reads like the board's claimed state.
  const claimed = reducer(state, { type: 'BOOK', roomId: LIVE_ROOM, minutes: 60 });
  assert.deepEqual([doorSign(claimed).title, doorSign(claimed).detail], ['BOOKED', 'Lena: study session']);
  state = reducer(state, { type: 'SET_PRESENCE', roomId: LIVE_ROOM, present: true, count: 2 });
  assert.deepEqual([doorSign(state).title, doorSign(state).detail], ['OCCUPIED', 'Not booked']);
  assert.match(doorSign(state).noise, /\(simulated\)$/);

  let board = reducer(createInitialState(), { type: 'BOARD_MODE', session: 3, relay: true });
  sign = doorSign(board);
  assert.deepEqual([sign.title, sign.detail, sign.source, sign.noise], ['CHECKING', 'Waiting for the XIAO', 'XIAO paused', 'Noise: no reading']);
  board = reducer(board, { type: 'BOARD_RELAY', session: 3, live: true, snapshot: { booking: 'grace', occupancy: 'empty', input: 'replay', soundLevel: 24 } });
  sign = doorSign(board);
  assert.deepEqual([sign.title, sign.source, sign.noise, sign.level], ['NO-SHOW?', 'Live from the XIAO in Velxio', 'Noise: quiet 24/100', 24]);
  board = reducer(board, { type: 'BOARD_RELAY', session: 3, live: false, snapshot: { booking: 'grace', occupancy: 'unknown', input: 'replay', soundLevel: 24 } });
  sign = doorSign(board);
  assert.deepEqual([sign.title, sign.detail, sign.source, sign.level], ['CHECKING', 'Booked: Group 7', 'XIAO paused', null]);
});
