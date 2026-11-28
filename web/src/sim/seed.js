// Demo scenario: today, 14:05, Nexus.
// All bookings and sensor values here are simulated.
// O.1.09 is the room that will be connected to the real (simulated) XIAO board.

import { ROOMS } from './engine.js';

export const LIVE_ROOM = 'O.1.09';

const at = (h, m) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

// A time `days` from today, for the advance calendar.
const onDay = (days, h, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

export function createInitialState() {
  const sensors = {};
  for (const r of ROOMS) {
    if (r.bookable || r.use === 'open_area') {
      sensors[r.id] = { present: false, count: 0, noise: 31, baseNoise: 31, lastSeen: at(12, 0) };
    }
  }
  const occupy = (id, count, noise) => {
    sensors[id] = { present: true, count, noise, baseNoise: noise, lastSeen: at(14, 5) };
  };

  // Rooms in use right now
  occupy('O.1.03', 3, 47);
  occupy('O.1.05', 2, 44);
  occupy('O.1.20', 4, 52);
  occupy('O.1.21', 2, 46); // walk-in, not booked
  occupy('O.2.05', 5, 55);
  occupy('O.2.12', 1, 36); // walk-in, not booked
  occupy('O.2.17', 3, 49);

  // Open areas on floor 0
  occupy('O.0.14', 14, 50); // lounge
  occupy('O.0.123', 9, 60); // café
  occupy('O.0.I-gaming', 4, 70); // gaming room
  occupy('O.0.C', 1, 40); // under the stairs

  sensors['O.2.22'].lastSeen = at(13, 48);

  const bookings = [
    // The main demo: booked, but nobody comes.
    { id: 'b1', roomId: 'O.1.09', by: 'Group 7', title: 'Project meeting', start: at(14, 0), end: at(16, 0), status: 'active' },
    { id: 'b2', roomId: 'O.1.03', by: 'Anna', title: 'Tutorial prep', start: at(13, 30), end: at(15, 0), status: 'checked_in' },
    { id: 'b3', roomId: 'O.1.05', by: 'Marco', title: 'Exam study', start: at(14, 0), end: at(15, 30), status: 'checked_in' },
    { id: 'b4', roomId: 'O.1.20', by: 'Sara', title: 'Group work', start: at(14, 0), end: at(15, 0), status: 'checked_in' },
    { id: 'b5', roomId: 'O.1.14', by: 'Lab team', title: 'Weekly sync', start: at(13, 0), end: at(14, 30), status: 'released', releasedAt: at(13, 15) },
    { id: 'b6', roomId: 'O.2.05', by: 'Study group B', title: 'Statistics', start: at(13, 30), end: at(15, 30), status: 'checked_in' },
    { id: 'b7', roomId: 'O.2.17', by: 'Jonas', title: 'Thesis meeting', start: at(14, 0), end: at(15, 0), status: 'checked_in' },
    // A second ghost booking on floor 2, already warned.
    { id: 'b8', roomId: 'O.2.22', by: 'Max', title: 'Presentation practice', start: at(13, 30), end: at(15, 0), status: 'warned', warnedAt: at(14, 2) },
    // Later today
    { id: 'b9', roomId: 'O.2.04', by: 'Study group C', title: 'Seminar prep', start: at(14, 30), end: at(16, 0), status: 'active' },
    { id: 'b10', roomId: 'O.0.meeting-room', by: 'Student council', title: 'Council meeting', start: at(15, 0), end: at(16, 0), status: 'active' },
    { id: 'b11', roomId: 'O.0.event-room', by: 'Hackathon team', title: 'Pitch night', start: at(18, 0), end: at(22, 0), status: 'active' },
    { id: 'b12', roomId: 'O.1.09', by: 'Faculty board', title: 'Board meeting', start: at(16, 30), end: at(18, 0), status: 'active' },
    // The coming two weeks (advance bookings)
    { id: 'f1', roomId: 'O.1.15', by: 'Lena', title: 'Exam prep', start: onDay(1, 10), end: onDay(1, 12), status: 'active' },
    { id: 'f2', roomId: 'O.1.04', by: 'Lena', title: 'Thesis writing', start: onDay(5, 14), end: onDay(5, 15, 30), status: 'active' },
    { id: 'f3', roomId: 'O.1.09', by: 'Group 7', title: 'Project meeting', start: onDay(1, 14), end: onDay(1, 16), status: 'active' },
    { id: 'f4', roomId: 'O.1.09', by: 'Group 7', title: 'Project meeting', start: onDay(7, 14), end: onDay(7, 16), status: 'active' },
    { id: 'f5', roomId: 'O.1.01', by: 'Anna', title: 'Tutorial', start: onDay(1, 9), end: onDay(1, 11), status: 'active' },
    { id: 'f6', roomId: 'O.1.02', by: 'Marco', title: 'Exam study', start: onDay(1, 15), end: onDay(1, 16, 30), status: 'active' },
    { id: 'f7', roomId: 'O.2.05', by: 'Study group B', title: 'Statistics', start: onDay(2, 13), end: onDay(2, 17), status: 'active' },
    { id: 'f8', roomId: 'O.0.meeting-room', by: 'Student council', title: 'Council meeting', start: onDay(3, 10), end: onDay(3, 11, 30), status: 'active' },
    { id: 'f9', roomId: 'O.1.09', by: 'Faculty board', title: 'Board meeting', start: onDay(9, 16, 30), end: onDay(9, 18), status: 'active' },
    { id: 'f10', roomId: 'O.2.22', by: 'Max', title: 'Presentation practice', start: onDay(4, 11), end: onDay(4, 12), status: 'active' },
  ];

  const events = [
    { id: 'e3', t: at(14, 2), roomId: 'O.2.22', kind: 'warn', text: 'Booked, but nobody here for 10 min. Probable ghost booking. Asked Max: "Are you still coming?"' },
    { id: 'e2', t: at(14, 0), roomId: 'O.1.09', kind: 'info', text: 'Booking by Group 7 started. Waiting for people to arrive.' },
    { id: 'e1', t: at(13, 15), roomId: 'O.1.14', kind: 'good', text: 'No reply from Lab team within 5 min. Room released: anyone can claim it now.' },
  ];

  const lostItems = [
    { id: 'l1', roomId: 'O.0.14', item: 'Black water bottle', foundAt: at(13, 40), where: 'on a table near the booths', pos: [150, 700] },
    { id: 'l2', roomId: 'O.1.14', item: 'Grey scarf', foundAt: at(13, 20), where: 'on a chair, after the room was released', pos: [960, 520], small: true },
  ];

  const messages = [
    {
      from: 'assistant',
      text: 'Hi! I know which rooms at Nexus are booked and which are actually in use. Ask me for a room, why a room is marked, or about lost items.',
    },
  ];

  return {
    now: at(14, 5),
    // Starts paused so the 14:05 scene waits for the presenter (and for anyone opening the link).
    running: false,
    speed: 20, // simulated seconds per real second, once Play is pressed
    user: 'lena',
    sensors,
    bookings,
    events,
    lostItems,
    messages,
  };
}
