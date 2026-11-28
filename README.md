# Ask the Room

**Infineon Challenge 01 — Smart Campus Room Assistant**

AAU AI Hackathon, Universität Klagenfurt, 27–29 November 2026. [Event announcement](https://www.aau.at/en/blog/erster-aau-ki-hackathon-findet-von-27-bis-29-november-an-der-universitaet-klagenfurt-statt/)

Lena needs a place to study. The calendar shows that **O.1.09**, the meeting room on floor 1 of the Servicebau, is reserved by **Group 7**, but the room is empty. Ask the Room explains the booking, gives Group 7 time to respond, and lets Lena claim the room if the reservation is released and the room stays empty.

## Run the board demo

Use the **Seeed Studio XIAO ESP32-S3 Sense** in Velxio, the simulator approved for this project. The Arduino sketch `AskTheRoom.ino` and walkthrough `Velxio-demo.md` are in the team's separate **AskTheRoom-Velxio.zip** handoff. [Velxio editor](https://velxio.dev/editor/), [Sense board reference](https://velxio.dev/docs/boards/reference/xiao-esp32s3-sense/)

1. Add **XIAO ESP32S3 Sense**, choose **Arduino C++**, paste the sketch, and run it. Open **Serial**.
2. Send `r` to reset and `q` to query O.1.09. The board reports that the room is empty and reserved.
3. Let the room stay empty. After **10 demo seconds** the board prints a reminder for Group 7. After **5 more seconds** it releases the reservation. Send `c` to claim the room as Lena.
4. Reset, wait for the reminder, and send `p` before the grace period expires to simulate an arrival. Try `c` and show that Group 7 keeps the booking. Use `k` for manual confirmation and `e` to simulate an empty room.

The handoff records successful compilation and the no-show and arrival replays on 28 November 2026. The emulated board runs the timers, booking decisions, and claim validation. The calendar, occupancy inputs, and reminder delivery are simulated. The reminder is visible in Serial. The optional door LED circuit still needs verification.

## Run the web prototype

The separate `web` branch has a React/Vite floor map for Servicebau floors 0–2, a rule-based assistant, room details, and a Group 7 booking view. All data is simulated in the browser, including the room marked **LIVE SENSOR**. [Web branch and setup](https://github.com/vulcu1/aau-hackathon/tree/web/web)

Run these commands from the `web` directory on that branch.

```sh
npm ci
npm run dev
```

Ask “Is O.1.09 free for a study session?” Pause the simulation and use **+5 min** twice from its seeded **14:05** start to show the **14:10** warning and **14:15** release. Switch to **Group 7** to see the reminder, or reset and use **3 people enter O.1.09** during the grace period to show automatic check-in. The web thresholds are **10 simulated minutes** empty and **5 simulated minutes** of grace.

For the browser demonstration, use the Room panel and its current status when claiming. A claim button in an earlier chat message can still add a booking after the room becomes unavailable. The board demo runs independently.

## Repository

| Location | Contents |
| --- | --- |
| [`building/`](building/) | Floor plans, the canonical room data in JSON, and a matching CSV room list. Some classifications and booking permissions are team estimates. |
| [`docs/`](docs/) | Pitch research and the hackathon ideas comparison. |
| `web` branch | Browser prototype under `web/`. |
| Team Velxio handoff | Arduino firmware and serial demo walkthrough. |

## Planned work

Feed stable camera-derived occupancy into the Sense firmware, and verify the empty-room release and arrival protection paths in Velxio. Missing or stale readings should preserve an existing reservation and block new claims until availability is known. Process images on the board and expose only room status or derived occupancy metadata.

For a connected demo, show the board-backed O.1.09 state in the web assistant and enforce availability when a claim is submitted. Backend and MQTT integration, live reminders, and the door display are planned. Microphone-based recommendations, microSD logging, and lost-item detection are optional extensions.
