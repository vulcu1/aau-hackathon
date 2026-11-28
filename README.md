# Mira

**Infineon Challenge 01 — Smart Campus Room Assistant**

AAU AI Hackathon, Universität Klagenfurt, 27–29 November 2026. [Event announcement](https://www.aau.at/en/blog/erster-aau-ki-hackathon-findet-von-27-bis-29-november-an-der-universitaet-klagenfurt-statt/)

Lena needs a place to study at **Nexus**. In the demo, **O.1.09** is a meeting room reserved by **Group 7**, but the room is empty. Mira explains the booking, gives Group 7 time to respond, and lets Lena claim the room if the reservation is released and the room stays empty. [Demo room data](building/README.md)

The [demo runbook](docs/demo-runbook.md) has the presentation script, rehearsal steps, and fallbacks.

For the presentation, use the automatic camera replay and local browser relay. The XIAO makes both booking decisions from prerecorded camera frames, and Mira shows each outcome as it arrives. This flow passed in Edge and Velxio. [Automatic rehearsal setup](web/README.md#mirror-velxio-serial-automatically)

## Run the board demo

Use the **Seeed Studio XIAO ESP32-S3 Sense** in Velxio, the simulator approved for this project. The repository contains the Nexus booking firmware and its repeatable serial demo. A separate handoff, **AskTheRoom-Velxio.zip**, contains the earlier verified serial sketch. [Firmware setup and demo scenarios](firmware/README.md), [Velxio editor](https://velxio.dev/editor/)

1. Add **XIAO ESP32S3 Sense**, choose **Arduino C++**, and load `AskTheRoom.ino`, `RoomLogic.h`, `BoardLink.h`, and `QuietMeter.h`. Run the sketch and open **Serial** at **115200**.
2. Send `r` to reset and `q` to query O.1.09. The board reports that the room is empty and reserved.
3. Let the room stay empty. After **10 demo seconds** the board prints a reminder for Group 7. After **5 more seconds** it releases the reservation. Send `c` to claim the room as Lena.
4. Reset, wait for the reminder, and send `p` before the grace period expires to simulate an arrival. Try `c` and show that Group 7 keeps the booking. Use `k` for manual confirmation and `e` to simulate an empty room.

The board runs all booking decisions in this demo. Serial mode uses simulated occupancy and prints the reminder and claim result. The experimental camera mode verified release with a stable reference scene and protection when the feed stopped during grace. A separate prerecorded rehearsal decoded frames on the XIAO in Velxio and verified both the empty-room claim and protection when someone arrived during grace. [Firmware rehearsal and verification](firmware/README.md)

### Check camera input

The standalone [CameraProbe sketch](firmware/CameraProbe/CameraProbe.ino) checks the Sense camera path before occupancy is wired into the booking demo.

1. In a separate Velxio workspace, select **XIAO ESP32S3 Sense** and **Arduino C++**. Paste the probe into the sketch editor.
2. Open **Serial**, select **115200** or **Auto**, and run the sketch. To test with a webcam, use the board's **Camera** control and approve access in the browser.
3. Look for successive `frame=` lines with **320×240** dimensions, a nonzero byte count, and increasing timestamps. The checksum compares the JPEG bytes between frames. The timestamp shows when the sketch received the frame, and `capture_ms` shows how long the driver call took.

Live frame capture was verified in Velxio on 28 November 2026. The Serial log shows 204 consecutive 320×240 JPEG frames after the camera input started. If Serial reports an initialization error, check the selected board. If initialization succeeds and Serial reports missing frames, check the camera source. [Velxio Sense camera example](https://velxio.dev/example/xiao-esp32s3-sense-camera)

## Run the web prototype

The `web/` directory contains a React/Vite map based on the Nexus floor plans, a rule-based assistant, room details, and a Group 7 booking view. It starts in browser simulation mode. Pair the XIAO to use its booking state and claim decisions for **O.1.09**. [Web setup](web/README.md)

Run these commands from the `web/` directory.

```sh
npm ci
npm run dev
```

Ask “Is O.1.09 free for a study session?” The browser clock starts paused at its seeded **14:05** start. Use **+5 min** twice to show the **14:10** warning and **14:15** release. Switch to **Group 7** to see the reminder, or reset and use **3 people enter O.1.09** during the grace period to show automatic check-in. The web thresholds are **10 simulated minutes** empty and **5 simulated minutes** of grace.

To use the board, send `w` in Velxio Serial and enter its pairing code in the app’s demo controls. Ask “Is O.1.09 free?” or open the room on the map. The app waits for the board’s claim decision. If board status becomes unavailable, the app pauses claims for O.1.09. [Connected rehearsal](web/README.md#connected-xiao-demo)

Send `s` to enable the board’s quiet meter for O.1.09. To try lost & found, open a room in Mira and save a found-item report. The latest known booker can see the notice in their demo profile. [Quiet meter and lost & found](web/README.md#quiet-meter-and-lost--found)

An occupied room's host can offer one spare seat for **Shared quiet study**. Mira checks the quiet reading and keeps the existing reservation when someone joins. In a paired camera replay, the board processes the prerecorded frames and Mira shows their effect on the booking. [Quiet-study walkthrough](web/README.md#shared-quiet-study) · [Paired camera replay](firmware/README.md#run-a-paired-camera-replay)

## Repository

| Location | Contents |
| --- | --- |
| [`building/`](building/) | Nexus floor plans and matching JSON and CSV room data. Room classifications and some booking permissions are team estimates. |
| [`docs/`](docs/) | Pitch research and the hackathon ideas comparison. |
| [`firmware/AskTheRoom/`](firmware/AskTheRoom/) | Nexus O.1.09 booking rules, serial demo, and experimental camera input. |
| [`firmware/CameraProbe/`](firmware/CameraProbe/) | Standalone Sense camera diagnostic. |
| [`web/`](web/) | Browser prototype. |
| Team Velxio handoff | Arduino firmware, serial walkthrough, and a prerecorded rehearsal with a prebuilt firmware image. |

## Planned work

Rehearse both verified prerecorded paths before the demo. Test on-device person detection before relying on camera occupancy for real bookings. The booking rules preserve an existing reservation and block new claims when camera evidence is unknown or stale.

Campus calendar integration, external reminders, camera-based lost-item detection, microSD logging, and the door display are planned extensions.
