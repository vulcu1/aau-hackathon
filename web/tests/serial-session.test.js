import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { parseSerialSession, SESSION_EVENTS } from '../src/board/serial.js';
import { isLive, relayHint, snapshotFromRelay } from '../src/board/useVelxioRelay.js';

// Serial output from the hybrid replay image in hosted Velxio on 28 November 2026.
const VELXIO_LOG = `ESP-ROM:esp32s3-20210327
entry 0x403c88b8
Nexus | Ask the Room | O.1.09
r reset | q query | c Lena claims | k Group 7 confirms | x Group 7 releases
1 prerecorded empty scene | 2 start prerecorded arrival
Camera occupancy: change detection + on-board person CNN
Serial scenario started. O.1.09 is empty and reserved for Group 7. Send r to replay.
O.1.09 occupancy=EMPTY
Demo 1 of 2: An empty reserved room. Prerecorded camera input.
Camera input selected. Send b with an empty room in view.
Prerecorded empty scene selected.
Reset. O.1.09 is reserved for Group 7.
Calibration requested. Keep the empty room in view.
O.1.09 occupancy=UNKNOWN
Person CNN ready. The camera check confirms people in changed areas.
Empty-room reference captured. Waiting for two fresh, consistent readings.
Camera check: EMPTY | no changed region against the empty-room reference | ready in 166 ms
O.1.09 occupancy=EMPTY
Possible no-show. Reminder to Group 7. Grace period is 5 seconds.
O.1.09 released after an empty grace period. Lena can send c to claim.
Claim confirmed. O.1.09 is booked for Lena's study session.
Nexus O.1.09 | CLAIMED (Lena) | occupancy=EMPTY | input=replay
Demo 2 of 2: Someone arrives during the grace period.
Prerecorded empty scene selected.
Reset. O.1.09 is reserved for Group 7.
O.1.09 occupancy=UNKNOWN
O.1.09 occupancy=EMPTY
Possible no-show. Reminder to Group 7. Grace period is 5 seconds.
Prerecorded arrival started.
O.1.09 occupancy=UNKNOWN
Occupancy is unknown. Grace cancelled. Group 7 keeps the reservation.
Camera check: UNKNOWN | changed region of 15 cells, best person score 0.19 | ready in 858 ms
Camera check: OCCUPIED | person CNN score 0.93 | 1 window(s), 391 ms | ready in 521 ms
O.1.09 occupancy=OCCUPIED
O.1.09 is occupied. Group 7 keeps the booking.
Claim refused. O.1.09 is CONFIRMED (Group 7) and occupancy is OCCUPIED.
Nexus O.1.09 | CONFIRMED (Group 7) | occupancy=OCCUPIED | input=replay
Automatic replay complete. Lena claimed the empty room. Group 7 kept the occupied room.`;

const upTo = (line) => {
  const lines = VELXIO_LOG.split('\n');
  return lines.slice(0, lines.indexOf(line) + 1).join('\r\n');
};
const at = (line) => parseSerialSession(upTo(line));

test('Mira follows every step of the Velxio replay, not only the summary lines', () => {
  assert.equal(parseSerialSession('ESP-ROM:esp32s3-20210327\nentry 0x403c88b8'), null);
  assert.deepEqual(at('O.1.09 occupancy=EMPTY'), { booking: 'reserved', occupancy: 'empty', input: 'serial', soundLevel: null });
  assert.deepEqual(at('Prerecorded empty scene selected.'), { booking: 'reserved', occupancy: 'empty', input: 'replay', soundLevel: null });
  assert.equal(at('Calibration requested. Keep the empty room in view.').booking, 'reserved');
  const grace = at('Possible no-show. Reminder to Group 7. Grace period is 5 seconds.');
  assert.deepEqual([grace.booking, grace.occupancy, grace.input], ['grace', 'empty', 'replay']);
  assert.equal(at('O.1.09 released after an empty grace period. Lena can send c to claim.').booking, 'released');
  assert.deepEqual(at("Claim confirmed. O.1.09 is booked for Lena's study session."),
    { booking: 'claimed', occupancy: 'empty', input: 'replay', soundLevel: null });
  assert.equal(at('Demo 2 of 2: Someone arrives during the grace period.').booking, 'claimed');
  const cancelled = at('Occupancy is unknown. Grace cancelled. Group 7 keeps the reservation.');
  assert.deepEqual([cancelled.booking, cancelled.occupancy], ['reserved', 'unknown']);
  const kept = at('O.1.09 is occupied. Group 7 keeps the booking.');
  assert.deepEqual([kept.booking, kept.occupancy], ['confirmed', 'occupied']);
  assert.deepEqual(parseSerialSession(VELXIO_LOG), { booking: 'confirmed', occupancy: 'occupied', input: 'replay', soundLevel: null });
});

test('a status line overrides the event history and other firmware events are followed', () => {
  assert.deepEqual(parseSerialSession('Nexus O.1.09 | RELEASED | occupancy=EMPTY | input=PRERECORDED_JPEG'),
    { booking: 'released', occupancy: 'empty', input: 'replay', soundLevel: null });
  const manual = parseSerialSession([
    'Serial scenario started. O.1.09 is empty and reserved for Group 7. Send r to replay.',
    'Group 7 confirmed O.1.09.',
    'O.1.09 quiet meter=85/100',
  ].join('\n'));
  assert.deepEqual(manual, { booking: 'confirmed', occupancy: 'unknown', input: 'serial', soundLevel: 85 });
  assert.equal(parseSerialSession('Group 7 released O.1.09. A claim still requires an empty room.').booking, 'released');
  assert.equal(parseSerialSession('Claim confirmed through Mira. O.1.09 is booked for Lena.').booking, 'claimed');
  const meterOff = parseSerialSession('Reset. O.1.09 is reserved for Group 7.\nO.1.09 quiet meter=40/100\nQuiet meter off.');
  assert.equal(meterOff.soundLevel, null);
  // A refused claim or a command echo never changes the booking.
  assert.equal(parseSerialSession('Reset. O.1.09 is reserved for Group 7.\nClaim refused. O.1.09 is RELEASED and occupancy is OCCUPIED.').booking, 'reserved');
});

test('door button presses on the XIAO reach Mira through the same Serial lines as k and x', () => {
  const demo3 = [
    'Automatic replay complete. Lena claimed the empty room. Group 7 kept the occupied room.',
    'Demo 3: Door buttons. Group 7 can press Check in (green) or Done (red).',
    'Prerecorded empty scene selected.',
    'Reset. O.1.09 is reserved for Group 7.',
    'O.1.09 occupancy=UNKNOWN',
    'O.1.09 occupancy=EMPTY',
  ];
  const base = `${VELXIO_LOG}\n${demo3.join('\n')}`;
  assert.equal(parseSerialSession(base).booking, 'reserved');
  const checkedIn = `${base}\nDoor button: Check in\nGroup 7 confirmed O.1.09.\nDoor sign: BOOKED | Group 7 confirmed`;
  assert.deepEqual([parseSerialSession(checkedIn).booking, parseSerialSession(checkedIn).occupancy], ['confirmed', 'empty']);
  const done = `${checkedIn}\nDoor button: Done\nGroup 7 released O.1.09. A claim still requires an empty room.\nDoor sign: FREE | Booking released`;
  assert.equal(parseSerialSession(done).booking, 'released');
  // A refused press changes nothing.
  const again = `${done}\nDoor button: Done\nGroup 7 has no active reservation to release.`;
  assert.equal(parseSerialSession(again).booking, 'released');
  const firmware = readFileSync(new URL('../../firmware/AskTheRoom/AskTheRoom.ino', import.meta.url), 'utf8');
  for (const line of ['Door button: Check in', 'Door button: Done', 'Demo 3: Door buttons.']) assert.ok(firmware.includes(line), line);
});

test('every Serial line Mira follows is still printed by the firmware', () => {
  const firmware = new URL('../../firmware/AskTheRoom/', import.meta.url);
  const source = readdirSync(firmware).filter((name) => /\.(ino|h)$/.test(name) && name !== 'PersonModel.h' && name !== 'ReplayFrames.h')
    .map((name) => readFileSync(new URL(name, firmware), 'utf8')).join('\n');
  const literals = Array.from(source.matchAll(/"((?:[^"\\\n]|\\.)*)"/g), (match) => match[1]
    .replace(/\\n$/, '').replace(/%d/g, '42').replace(/%s/g, 'EMPTY'));
  for (const [pattern] of SESSION_EVENTS) {
    assert.ok(literals.some((literal) => pattern.test(literal)), `No firmware line matches ${pattern}`);
  }
  for (const label of ['RESERVED (Group 7)', 'GRACE PERIOD (Group 7)', 'CONFIRMED (Group 7)', 'RELEASED', 'CLAIMED (Lena)']) {
    assert.ok(literals.includes(label), `Firmware no longer prints ${label}`);
  }
  assert.ok(literals.includes('Nexus O.1.09 | EMPTY | occupancy=EMPTY | input=EMPTY'), 'The status line format changed');
});

test('Mira says what is missing when it cannot follow Velxio', () => {
  const ok = { extension: true, error: null, tabs: 1, responding: 1, receiving: true };
  assert.equal(relayHint({ on: false, info: ok }), null);
  assert.match(relayHint({ on: true, info: null, missing: false }), /Looking for/);
  assert.match(relayHint({ on: true, info: null, missing: true }), /Relay extension not found/);
  assert.match(relayHint({ on: true, info: { ...ok, error: 'extension-reloaded' } }), /Reload this page/);
  assert.match(relayHint({ on: true, info: { ...ok, tabs: 0 } }), /Open the Velxio editor/);
  assert.match(relayHint({ on: true, info: { ...ok, responding: 0 } }), /Reload the Velxio tab/);
  assert.match(relayHint({ on: true, info: { ...ok, receiving: false } }), /press Run/);
  assert.match(relayHint({ on: true, info: { ...ok, receiving: false, running: true } }), /Serial panel open on the XIAO tab/);
  assert.match(relayHint({ on: true, info: { ...ok, running: false }, following: true }), /stopped in Velxio/);
  assert.match(relayHint({ on: true, info: { ...ok, error: 'read-failed' } }), /Retrying/);
  assert.match(relayHint({ on: true, info: ok, following: false }), /Waiting for the board/);
  assert.equal(relayHint({ on: true, info: ok, following: true }), 'Following Velxio live');

  assert.equal(isLive({ ...ok, running: true }), true);
  assert.equal(isLive({ ...ok, running: null }), true);
  for (const lost of [{ running: false }, { receiving: false }, { tabs: 0 }, { responding: 0 }, { error: 'read-failed' }]) {
    assert.equal(isLive({ ...ok, ...lost }), false, JSON.stringify(lost));
  }
  assert.equal(snapshotFromRelay({ text: 'x'.repeat(300_001) }), null);
  assert.equal(snapshotFromRelay({ text: null }), null);
  assert.equal(snapshotFromRelay({ text: VELXIO_LOG }).booking, 'confirmed');
  // The firmware prints the level whenever it changes, so the last line is the current reading.
  assert.equal(snapshotFromRelay({ text: `${VELXIO_LOG}\nQuiet meter on.\nO.1.09 quiet meter=12/100` }).soundLevel, 12);
  assert.equal(snapshotFromRelay({ text: `${VELXIO_LOG}\nO.1.09 quiet meter=40/100\nO.1.09 quiet meter unavailable.` }).soundLevel, null);
  assert.equal(snapshotFromRelay({ text: `${VELXIO_LOG}\nQuiet meter could not initialize the PDM microphone.` }).soundLevel, null);
});
