# Mira: web app

React (Vite) website for the Smart Campus Room Assistant. It shows Nexus (floors 0–2) with simulated room status, a chat assistant, room details and booker notifications.

Mira starts with simulated data. Pair a XIAO to make the board control **O.1.09** while the other rooms continue to use demo data.

## Run it

```bash
cd web
npm install
npm run dev
```

Open the link it prints (usually http://localhost:5173).

## Pages

Hash routes, so the site stays static (no server rewrites needed):

- `#/` **Home**: pitch, live building numbers, how it works, privacy.
- `#/map` **Find a room**: the map dashboard with assistant, room panel and bookings.
- `#/lost-found` **Lost & found**: search all found items, filter by floor, report an item for any room.
- `#/login` **Sign in**: pick a demo profile (Lena or Group 7). No passwords; the choice is saved in this browser.
- `#/door` **Door sign**: a full-screen sign for a screen outside O.1.09, with no navigation. It uses the same states, wording and colours as the XIAO's own door display. It follows the board when Mira follows Velxio (`?serial-relay=1#/door`) and the browser simulation otherwise. Open it from **Door sign** in O.1.09's room panel, which opens in the same tab so the sign shows this exact Mira session. Use the browser's Back button to return. The footer shows the noise level from the XIAO's microphone.

The simulation, clock and XIAO pairing live in `App.jsx`, so they keep running when you switch pages. Demo controls show on the map and lost & found pages.

`npm run build` creates the production version in `dist/`.

## What you can do

- **Floor map (floors 0, 1, 2):** rooms are coloured like the Infineon slide: red = occupied, dashed = ghost booking, pale red = booked but nobody there yet, white = free, brown = open area, grey = not bookable. Click a room for details.
- **Assistant tab:** ask things like "I need a quiet room for 2, now", "Why is O.1.09 marked?", "I lost my water bottle", "Where can we hang out?". It answers with a room, explains why, and offers a **Claim** button.
- **Room tab:** status, people, noise, seats, the current booking, a plain-language "Why?", and the room's story (timeline).
- **Book ahead (Room tab):** pick a day (today plus 14 days), a half-hour start time and a duration from 30 min to 4 h. A timeline shows the day's bookings; taken times are disabled with the reason. Opening hours 08:00–22:00. Claiming a free room now uses the same limits.
- **My bookings:** grouped into Now, Upcoming (by day) and Earlier today, with **+30 min**, **+1 h**, **Cancel** (future) and **End now** (current). Extensions stop at 4 h or at the next booking. While the XIAO is paired, O.1.09 is booked through the board and its calendar is read-only.
- **My bookings tab + "Viewing as" switch:** switch to **Group 7** to see the booker's side: the "Are you still coming?" notification with **Yes, we're coming** / **Release the room**.
- **Demo controls (bottom bar):** clock, pause, speed, +5 min, "3 people enter / everyone leaves" for the selected room, and reset.

## The demo story (built into the seed data)

At 14:05, **O.1.09** is booked by **Group 7** from 14:00 and the room is empty.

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
    App.jsx                 shared state, board link, page switch
    router.js               hash routes (#/, #/map, #/lost-found, #/login)
    pages.css               styles for the nav and the new pages
    pages/
      Home.jsx              landing page
      Dashboard.jsx         map + assistant/room/bookings tabs
      LostFound.jsx         found items list + report form
      Login.jsx             demo profile picker
    styles.css              all styles (Infineon slide look)
    data/
      rooms.json            room list (copied from ../building/rooms.json)
      geometry.js           simplified floor plans: room shapes per floor
    sim/
      engine.js             room status, ghost-booking rules, actions (reducer)
      seed.js               demo scenario: bookings, sensors, lost items
      assistant.js          rule-based assistant (no API key needed)
    components/
      SiteNav.jsx           top navigation
      FloorMap.jsx          SVG floor plan
      RoomPanel.jsx         room details + "Why?" + timeline
      Assistant.jsx         chat
      MyBookings.jsx        booker view + notification
      DemoControls.jsx      simulation controls
      Legend.jsx
```

If you change the rooms in `../building/rooms.json`, copy it into `src/data/rooms.json` again. (It's copied, not imported from the parent folder, so Vercel can build `web/` on its own.)

## Connected XIAO demo

1. Run the current [booking firmware](../firmware/README.md) on **XIAO ESP32S3 Sense** in Velxio. In Serial, send `w`. Wait for **Mira board link ready** and copy the pairing code printed in the same console.
2. Open the Vite app over localhost or HTTPS. In **demo controls**, paste the code into **XIAO pairing code** and select **Connect XIAO**. Wait for **XIAO connected**.
3. Send `r` in Serial to start Group 7’s reservation. Ask “Is O.1.09 free?” in Mira or open **Room**. If nobody comes, the board releases the room after 10 demo seconds plus five seconds of grace. Select **Claim as Lena** in Room or use the assistant’s claim action.
4. Replay with `r` and send `p` during the five-second grace period. Mira should show Group 7’s confirmed booking and no new offer to claim. A previously displayed claim action still requires a board decision. Use `u` to simulate an uncertain reading. The web clock and arrival buttons control browser simulation only.

The pairing lasts for the current board run. This demo uses a public MQTT broker and sends fictional booking state and coarse occupancy only. When the board stops responding, Mira marks availability unknown and pauses claims. **Use browser simulation** in demo controls switches back explicitly. [EMQX public broker](https://www.emqx.com/en/mqtt/public-mqtt5-broker)

The connected demo passed in Edge and Velxio on 28 November 2026 with simulated occupancy entered through Serial. The assistant showed the released room, the board accepted a claim from the chat, and Mira showed the confirmation. During the arrival replay, the Room tab showed Group 7’s confirmed booking and the board refused the earlier chat claim. Stopping the board while a claim was available removed the claim action and showed **Availability unknown**. Keep Mira and Velxio open in separate windows for the rehearsal.

Run `npm test` for stale and duplicate claims, board status, and disconnected behavior.

## Mirror Velxio Serial automatically

The **Mira Velxio Serial Relay** extension (version 2) mirrors the XIAO's Serial output into Mira in the same Edge or Chrome profile. Mira follows every board event live: the reminder and grace period, the release, Lena's claim, and Group 7's check-in. The XIAO still makes every decision.

1. Open `edge://extensions` or `chrome://extensions`. Enable **Developer mode**, choose **Load unpacked**, and select [the Serial relay folder](../tools/serial-relay/). After changing the extension files, select **Reload** on its card.
2. Open the Velxio editor at any address, including language versions such as `/de/editor`. Upload a Mira firmware image such as `Mira-XIAO-HybridReplay.merged.bin` or `Mira-XIAO-AutomaticReplay.merged.bin`. **Open the Serial panel on the XIAO tab and keep it open.**
3. Open Mira locally at `http://localhost:5173/?serial-relay=1#/map`, using the port printed by Vite. Alternatively, open **Find a room** and choose **Follow Velxio** in demo controls. Then press **Run** in Velxio. Mira opens O.1.09 at the first board event and updates as the board prints each change.

How it reads the board: by default, Velxio runs the XIAO ESP32S3 Sense inside the browser in a Web Worker and shows its output only in the Serial panel, so the extension reads that panel. When Velxio runs the board on its server (QEMU mode, for example `?esp32sim=qemu`), a small page hook also reads the simulator WebSocket, and the panel may be closed. The extension also reports whether Velxio shows the board as running. Velxio tabs opened before the extension was loaded receive the reader automatically. With several Velxio tabs, Mira follows the one that is running. Stopping and running again starts a new run in Mira.

Whenever Mira cannot see live output, O.1.09 shows **Availability unknown** and the badges change to **XIAO PAUSED** or **Velxio paused**. The cases are the Serial panel being closed, the board stopping, the tab closing, or the extension disappearing. Mira names the last known booker and keeps claims paused, as with the MQTT link. Velxio keeps old output in the panel when Run is pressed again. The board's `ESP-ROM:` boot banner therefore starts a new run in Mira, which waits for the new firmware state instead of showing the previous run. The board prints its noise level whenever it changes, so the room panel's quiet meter, the door sign and quiet sharing use the live level while following Velxio. Demo controls say what to fix: load the extension, open Velxio, reload the Velxio tab, open the Serial panel, press Run, or reload Mira after the extension was reloaded. Choose **Use browser simulation** to stop following.

Relay mode is read-only for O.1.09. The automatic replay runs Lena's claim on the board, or you can send `c` in Velxio Serial. The extension only exchanges messages inside the browser between `velxio.dev` and Mira on `localhost` or `127.0.0.1`.

On 29 November 2026, version 2 passed in a separate Edge 158 profile, driven through the DevTools protocol, with hosted Velxio, XIAO ESP32S3 Sense, and `Mira-XIAO-HybridReplay.merged.bin`. Mira followed the run live through the reminder, release, Lena's claim, the cancelled grace period, and Group 7's occupied room. Mira also behaved as designed in four failure cases:
- Closing the Serial panel showed **Velxio paused / Availability unknown** with the panel hint.
- **Stop** showed the stopped hint.
- **Stop → Run** never showed the previous run.
- Reloading the extension asked to reload Mira. Mira then followed again without reloading Velxio.

The relay round trip took 2–3 ms. Hidden or covered browser windows update about once a second, so keep both windows visible.

## Import a Velxio Serial snapshot

In **Find a room → demo controls**, choose **Import board status**. Send `q` in Velxio, copy the latest line beginning with `Nexus O.1.09`, paste it and choose **Import snapshot**. Mira shows the imported booking and occupancy on the map and in the room panel. A new reading requires a new import.

Send `cq` in Velxio to attempt a claim and print the result, then import the new line. The XIAO makes the claim decision. The Serial snapshot carries booking and occupancy. For the quiet-study demo, switch to **Use browser simulation**. Live pairing remains available through **Connect XIAO**.

## Quiet meter and lost & found

- **Quiet meter.** In a paired run, send `s` in Velxio Serial, then open **Room** for O.1.09 or ask Mira “How quiet is O.1.09?” Mira displays the board’s relative sound level and labels it quiet, conversation level, or loud. Other rooms use simulated noise. [Firmware quiet meter](../firmware/README.md#try-the-quiet-meter)
- **Found items.** Open a room, fill in **Report a found item**, and save. The report appears in the room and when you ask Mira about lost items there. In the demo, the most recent known booker gets a notice in **My bookings** if they have a Mira demo profile and someone else submitted the report. For example, report an item as Lena in O.1.09 during the Group 7 booking, then switch to Group 7. Reports and dismissed notices are saved in this browser. The preloaded examples are marked as sample listings.

On 28 November 2026, Mira matched the Velxio Serial quiet-meter value, showed it as unavailable after the meter was disabled, and accepted a board-backed booking claim while the meter was on. In Edge, a found-item report appeared in the room, Group 7 received and dismissed the notice, and the assistant could find the report after a page reload.

## Shared quiet study

1. Open **Find a room** and keep the demo clock paused (it starts paused). In browser simulation, select O.1.09 and use **Reset demo**, **3 people enter O.1.09**, and **Simulate quiet**.
2. Switch to **Group 7**, open **Room**, and choose **Offer one spare seat** under **Shared quiet study**. The host can end the offer in the same panel.
3. Switch to **Lena** and ask “Can I join a quiet study session?” Open the suggested room and choose **Join quiet study**. Mira confirms the guest's place and Group 7 remains the booker.
4. To show how the sound reading affects the offer, choose **Simulate conversation** before joining. New joins pause until the room is quiet again. The guest can leave using the room panel.

For paired O.1.09, the board must show an occupied room with a confirmed or claimed booking and a sound reading below 30/100. The host confirms one physical spare seat by offering it. Missing audio or a louder reading pauses new joins. Shared-study state is limited to the current browser session. The browser flow passed in Edge, and tests cover the paired occupancy and audio rules.

## Swapping in an LLM (optional)

`src/sim/assistant.js` is rule-based so the demo never breaks. To use an LLM, call it from the backend (never put an API key in the browser) and give it tools that wrap the existing functions: `roomStatus`, `explain`, `findRooms`, `book`.

## Deploying to Vercel (later)

Import the repo in Vercel, set **Root Directory** to `web`. Framework preset: Vite. Build command `npm run build`, output `dist`.

## Notes

- The Nexus floor plans are simplified from the AAU campus plan. [Nexus floor plans and room data](../building/README.md)
- Seat numbers are estimated from room size.
- The demo calendar, identities, people counts, and sample listings are fictional. The paired room uses the board’s booking state, occupancy result, and optional quiet meter. Found-item reports entered by users are shown in this browser.
