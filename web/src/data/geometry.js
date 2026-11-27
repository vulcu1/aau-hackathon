// Simplified floor plans of the Servicebau (O), traced from the AAU campus plan.
// Coordinates: each floor is a 1000 x 1000 box (north = top), straightened (the real
// building is rotated a few degrees on the campus map).
// Every key matches a room id in rooms.json.
//
// shape: { x, y, w, h } rectangle, or { points: [[x, y], ...] } polygon
// name:  human name shown in the side panel
// tag:   short text drawn on the map (falls back to the room label)
// labelAt: [x, y] where to draw the tag (defaults to the centre of the first shape)

const r = (x, y, w, h) => ({ x, y, w, h });
const poly = (...points) => ({ points });

// ---------- Floor 0: social floor ----------
const FLOOR_0 = {
  'O.0.staff-nw': { shapes: [r(0, 80, 90, 200), r(90, 80, 125, 100), r(90, 180, 125, 100)], tag: 'Staff', name: 'Staff rooms' },
  'O.0.F': { shapes: [r(230, 0, 80, 80)], name: 'Storage' },
  'O.0.stairs': { shapes: [r(215, 80, 110, 200)] },
  'O.0.toilets': { shapes: [r(325, 80, 85, 90), r(325, 170, 85, 100)], tag: 'WC', name: 'Toilets' },
  'O.0.D': { shapes: [r(325, 270, 50, 55)], tag: 'Lift', name: 'Elevator' },
  'O.0.event-room': { shapes: [r(420, 60, 450, 250)], tag: 'Event room', name: 'Event room' },
  'O.0.cloakroom': { shapes: [r(870, 40, 80, 220)], tag: 'Cloak', name: 'Cloakroom' },
  'O.0.abc': { shapes: [r(325, 330, 370, 50)], name: 'Corridor' },
  'O.0.corridor-ne': { shapes: [r(695, 310, 175, 110)], tag: '', name: 'Corridor' },
  'O.0.C': { shapes: [poly([330, 385], [690, 385], [690, 425], [335, 505])], labelAt: [470, 420], tag: 'Under stairs', name: 'Under the stairs' },
  'O.0.14': {
    shapes: [poly([10, 290], [320, 285], [330, 505], [690, 425], [700, 700], [395, 705], [395, 790], [20, 800])],
    labelAt: [190, 560],
    tag: 'Lounge',
    name: 'Lounge',
  },
  'O.0.staff-mid': { shapes: [r(700, 430, 75, 120), r(700, 550, 75, 130)], tag: 'Staff', name: 'Staff rooms' },
  'O.0.I-gaming': { shapes: [r(775, 425, 200, 230)], tag: 'Gaming', name: 'Gaming room' },
  'O.0.I-corridor': { shapes: [r(395, 705, 520, 60)], tag: 'O.0.I', name: 'Corridor' },
  'O.0.meeting-room': { shapes: [r(30, 805, 225, 170)], tag: 'Meeting room', name: 'Meeting room' },
  'O.0.H': { shapes: [r(255, 805, 115, 150)], name: 'Entrance' },
  'O.0.cafe-back': { shapes: [r(370, 770, 160, 230)], tag: 'Café back', name: 'Café back area' },
  'O.0.123': { shapes: [r(530, 770, 420, 200)], tag: 'Café', name: 'Café' },
  'O.0.annex-west': { shapes: [r(-80, 480, 80, 130)], tag: '', name: 'Annex' },
};

// ---------- Floors 1 and 2 share the same structure ----------
// Outer ring of rooms, a hallway ring, and a central core with the main stairs.

const FLOOR_1 = {
  'O.1.B': { shapes: [r(225, 215, 535, 550)], labelAt: [287, 480], name: 'Main hallway' },
  'O.1.01': { shapes: [r(0, 60, 225, 190)] },
  'O.1.02': { shapes: [r(0, 250, 225, 180)] },
  'O.1.03': { shapes: [r(0, 430, 225, 90)] },
  'O.1.04': { shapes: [r(0, 520, 225, 85)] },
  'O.1.05': { shapes: [r(0, 605, 225, 85)] },
  'O.1.06': { shapes: [r(0, 690, 225, 75)] },
  'O.1.07': { shapes: [r(0, 765, 180, 235)] },
  'O.1.C': { shapes: [r(180, 765, 133, 40)] },
  'O.1.08': { shapes: [r(180, 805, 133, 195)] },
  'O.1.09': { shapes: [r(313, 765, 364, 235)], name: 'Sitzungszimmer Servicebau' },
  'O.1.D': { shapes: [r(677, 765, 133, 40)] },
  'O.1.11': { shapes: [r(677, 805, 133, 195)] },
  'O.1.12': { shapes: [r(810, 720, 190, 280)] },
  'O.1.13': { shapes: [r(770, 610, 230, 110)] },
  'O.1.14': { shapes: [r(770, 490, 230, 120)] },
  'O.1.15': { shapes: [r(770, 340, 230, 150)] },
  'O.1.17': { shapes: [r(770, 245, 230, 95)] },
  'O.1.E': { shapes: [r(760, 200, 105, 45)] },
  'O.1.18': { shapes: [r(865, 0, 135, 200)] },
  'O.1.19': { shapes: [r(725, 5, 140, 195)] },
  'O.1.20': { shapes: [r(638, 10, 87, 205)] },
  'O.1.21': { shapes: [r(545, 15, 93, 200)] },
  'O.1.22': { shapes: [r(455, 20, 90, 195)] },
  'O.1.26': { shapes: [r(330, 150, 125, 65)], name: 'Service room' },
  'O.1.toilets': { shapes: [r(330, 0, 125, 80), r(330, 80, 125, 70)], tag: 'WC', name: 'Toilets' },
  'O.1.stairs': { shapes: [r(225, 0, 105, 215), r(345, 365, 340, 285)] },
  'O.1.elevator': { shapes: [r(330, 300, 55, 60)], tag: 'Lift', name: 'Elevator' },
  'O.1.27': { shapes: [r(385, 300, 55, 60)], name: 'Server room' },
  'O.1.28': { shapes: [r(440, 300, 75, 60)], name: 'Kitchen' },
  'O.1.10': { shapes: [r(400, 662, 240, 100)], name: 'Staff room' },
};

const FLOOR_2 = {
  'O.2.C': { shapes: [r(225, 215, 535, 555)], labelAt: [287, 480], name: 'Main hallway' },
  'O.2.02': { shapes: [r(0, 60, 165, 190)] },
  'O.2.01': { shapes: [r(165, 60, 60, 115)] },
  'O.2.B': { shapes: [r(165, 175, 60, 75)] },
  'O.2.03': { shapes: [r(0, 250, 225, 85)] },
  'O.2.04': { shapes: [r(0, 335, 225, 125)] },
  'O.2.05': { shapes: [r(0, 460, 225, 170)] },
  'O.2.06': { shapes: [r(0, 630, 225, 135)] },
  'O.2.07': { shapes: [r(0, 765, 128, 235)] },
  'O.2.D': { shapes: [r(128, 765, 97, 40)] },
  'O.2.08': { shapes: [r(128, 805, 92, 195)] },
  'O.2.09': { shapes: [r(220, 780, 138, 220)] },
  'O.2.10': { shapes: [r(358, 775, 134, 225)] },
  'O.2.12': { shapes: [r(492, 770, 180, 230)] },
  'O.2.13': { shapes: [r(672, 785, 92, 215)] },
  'O.2.E': { shapes: [r(764, 760, 92, 40)] },
  'O.2.14': { shapes: [r(764, 800, 92, 200)] },
  'O.2.15': { shapes: [r(856, 760, 144, 240)] },
  'O.2.16': { shapes: [r(770, 645, 230, 115)] },
  'O.2.17': { shapes: [r(770, 555, 230, 90)] },
  'O.2.18': { shapes: [r(770, 425, 230, 130)] },
  'O.2.19': { shapes: [r(770, 335, 230, 90)] },
  'O.2.20': { shapes: [r(770, 245, 230, 90)] },
  'O.2.F': { shapes: [r(760, 200, 105, 45)] },
  'O.2.21': { shapes: [r(865, 0, 135, 200)] },
  'O.2.22': { shapes: [r(725, 5, 140, 195)] },
  'O.2.23': { shapes: [r(638, 10, 87, 205)] },
  'O.2.24': { shapes: [r(545, 15, 93, 200)] },
  'O.2.25': { shapes: [r(455, 20, 90, 195)] },
  'O.2.toilets': { shapes: [r(355, 0, 100, 72), r(355, 72, 100, 72), r(355, 144, 100, 71)], tag: 'WC', name: 'Toilets' },
  'O.2.G': { shapes: [r(325, 0, 30, 215)], tag: '' },
  'O.2.stairs': { shapes: [r(225, 0, 100, 215), r(345, 365, 340, 285)] },
  'O.2.elevator': { shapes: [r(330, 300, 55, 60)], tag: 'Lift', name: 'Elevator' },
  'O.2.30': { shapes: [r(385, 300, 60, 60)], name: 'Server room' },
  'O.2.31': { shapes: [r(445, 300, 70, 60)], name: 'Kitchen' },
  'O.2.11': { shapes: [r(380, 665, 280, 90)], name: 'Staff room' },
};

// The dark block behind the central stairs on floors 1 and 2.
export const CORE = { 1: r(330, 300, 370, 362), 2: r(330, 300, 370, 365) };

export const GEOMETRY = { ...FLOOR_0, ...FLOOR_1, ...FLOOR_2 };

export function shapeCenter(shape) {
  if (shape.points) {
    const xs = shape.points.map((p) => p[0]);
    const ys = shape.points.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }
  return [shape.x + shape.w / 2, shape.y + shape.h / 2];
}

export function shapeBox(shape) {
  if (shape.points) {
    const xs = shape.points.map((p) => p[0]);
    const ys = shape.points.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  return shape;
}

// Rough seat estimate from floor area (we don't know real capacities).
export function estimateSeats(id) {
  const g = GEOMETRY[id];
  if (!g) return null;
  const area = g.shapes.reduce((sum, s) => {
    const b = shapeBox(s);
    return sum + b.w * b.h;
  }, 0);
  return Math.max(2, Math.min(30, Math.round(area / 4500)));
}
