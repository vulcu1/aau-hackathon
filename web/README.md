# Ask the Room: web app

React (Vite) website for the Smart Campus Room Assistant. It shows Nexus (floors 0–2) with simulated room status, a chat assistant, room details and booker notifications.

Right now everything runs **in the browser with simulated data**, so it works without the board or a backend. Later, the simulation is replaced by data from the backend (see "Connecting the backend").

## Run it

```bash
cd web
npm install
npm run dev
```

Open the link it prints (usually http://localhost:5173).

`npm run build` creates the production version in `dist/`.

## What you can do

- **Floor map (floors 0, 1, 2):** rooms are coloured like the Infineon slide: red = occupied, dashed = ghost booking, pale red = booked but nobody there yet, white = free, brown = open area, grey = not bookable. Click a room for details.
- **Assistant tab:** ask things like "I need a quiet room for 2, now", "Why is O.1.09 marked?", "I lost my water bottle", "Where can we hang out?". It answers with a room, explains why, and offers a **Claim** button.
- **Room tab:** status, people, noise, seats, the current booking, a plain-language "Why?", and the room's story (timeline).
- **My bookings tab + "Viewing as" switch:** switch to **Group 7** to see the booker's side: the "Are you still coming?" notification with **Yes, we're coming** / **Release the room**.
- **Demo controls (bottom bar):** clock, pause, speed, +5 min, "3 people enter / everyone leaves" for the selected room, and reset.

## The demo story (built into the seed data)

At 14:05, **O.1.09** (big meeting room, the "LIVE SENSOR" room) is booked by **Group 7** from 14:00 but nobody is there.

1. 14:10: still empty for 10 min → **ghost booking**, Group 7 gets "Are you still coming?"
2. 14:15: no reply → **room released**.
3. Lena asks the assistant, finds a room, claims it.
4. Edge case: press "3 people enter O.1.09" → **automatic check-in**, the booking is kept.

Rules live in `src/sim/engine.js`: `GHOST_AFTER_MIN = 10`, `GRACE_MIN = 5`.

## Project structure

```
web/
  index.html
  src/
    App.jsx                 page layout, tabs, floor switch
    styles.css              all styles (Infineon slide look)
    data/
      rooms.json            room list (copied from ../building/rooms.json)
      geometry.js           simplified floor plans: room shapes per floor
    sim/
      engine.js             room status, ghost-booking rules, actions (reducer)
      seed.js               demo scenario: bookings, sensors, lost items
      assistant.js          rule-based assistant (no API key needed)
    components/
      FloorMap.jsx          SVG floor plan
      RoomPanel.jsx         room details + "Why?" + timeline
      Assistant.jsx         chat
      MyBookings.jsx        booker view + notification
      DemoControls.jsx      simulation controls
      Legend.jsx
```

If you change the rooms in `../building/rooms.json`, copy it into `src/data/rooms.json` again. (It's copied, not imported from the parent folder, so Vercel can build `web/` on its own.)

## Connecting the backend (next step)

The whole app reads one `state` object: `sensors`, `bookings`, `events`, `lostItems`, `now`. To go live:

1. The backend exposes that state, for example `GET /api/state`, and actions like `POST /api/book`, `POST /api/confirm`, `POST /api/release`.
2. In `App.jsx`, replace the local `useReducer` + timer with polling `/api/state` every 1–2 seconds and sending the actions to the API.
3. The board sends its readings to the backend, for example `POST /api/sensor` with
   `{ "room": "O.1.09", "present": false, "count": 0, "noise_db": 31, "confidence": 0.94 }`.
4. Move the rules from `engine.js` to the backend, so the board's door display and the website always agree.

## Swapping in an LLM (optional)

`src/sim/assistant.js` is rule-based so the demo never breaks. To use an LLM, call it from the backend (never put an API key in the browser) and give it tools that wrap the existing functions: `roomStatus`, `explain`, `findRooms`, `book`.

## Deploying to Vercel (later)

Import the repo in Vercel, set **Root Directory** to `web`. Framework preset: Vite. Build command `npm run build`, output `dist`.

## Notes

- The Nexus floor plans are simplified from the AAU campus plan. [Nexus floor plans and room data](../building/README.md)
- Seat numbers are estimated from room size.
- All bookings, people counts and noise levels are simulated until the board and backend are connected.
