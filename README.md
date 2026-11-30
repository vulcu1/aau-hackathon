# Mira

**Booked is not the same as used.** Mira is a smart room assistant that finds ghost bookings (rooms reserved but left empty), gives the booker a chance to show up, and frees the room for someone who needs it. It never takes a room from people who are actually there.

Built for **Infineon Challenge 01: Smart Campus Room Assistant** at the AAU AI Hackathon, Universität Klagenfurt, 27–29 November 2026, where it won **2nd place**. [Event announcement](https://www.aau.at/en/blog/erster-aau-ki-hackathon-findet-von-27-bis-29-november-an-der-universitaet-klagenfurt-statt/)

**[Pitch slides (PDF)](docs/Mira-pitch.pdf)**

## The demo in one minute

At **Nexus**, meeting room **O.1.09** is reserved by **Group 7**, but nobody is there. **Lena** needs a place to study.

| | What happens | Who decides |
| --- | --- | --- |
| **Demo 1: no-show** | The room stays empty for 10 seconds, so the board warns Group 7 and starts a 5-second grace period. Nobody comes, so the booking is released and Lena gets the room. | The XIAO, from camera frames |
| **Demo 2: they arrive** | The no-show warning starts again, but people walk in during the grace period. The on-board AI confirms a person, so Group 7 keeps the room and Lena's claim is refused. | The XIAO's camera check + person CNN |
| **Demo 3: at the door** | Group 7 presses **Check in** on the door sign, then **Done** when they leave. The room becomes free immediately. | The XIAO, from the door buttons |

Throughout, the board's own **colour door sign** shows the room status and the live noise level, and **Mira**, the website, follows every step live on the campus map, in the room panel, and on a full-screen door page.

The presenter script with setup, timing and fallbacks is in the [demo runbook](docs/demo-runbook.md).

## Features

### On the board (Seeed Studio XIAO ESP32-S3 Sense, simulated in Velxio)

- **Ghost-booking rules.** A reservation that stays empty for 10 seconds gets a reminder and a 5-second grace period, then it is released. Someone arriving or checking in keeps the booking. A claim needs a released *and* empty room. If occupancy is unknown or the data is stale, the booking is protected and claims are blocked. The demo uses seconds, while the web simulation uses minutes. [Booking rules](firmware/AskTheRoom/RoomLogic.h)
- **Camera occupancy with on-board AI.** The board compares each 320×240 frame with a picture of the empty room (an 80×60 change grid). If nothing changed, the room is **empty** and no AI runs. If something changed, a TensorFlow Lite Micro person classifier scores up to four 96×96 windows around the change, and a score of 0.70 or more means **occupied**. Anything else is **unknown**. The AI can confirm a person but can never free a room, so a moved chair or a lighting change cannot check in a ghost booking. Two agreeing readings are required for a decision. [How it works and why](firmware/README.md#hybrid-camera-check)
- **Colour door sign.** An ILI9341 screen (240×320) outside the room shows the Mira logo, the room number, the status in colour (RESERVED, NO-SHOW?, FREE, BOOKED, IN USE, CHECKING) and the noise level. It covers all 15 combinations of booking state and occupancy, with the same wording as the website. [Door sign](firmware/README.md#door-sign-outside-o109)
- **Door buttons.** **Check in** (green) confirms the booking and **Done** (red) releases it. They use the same rules as the Serial commands, and the sign confirms each press with a short banner. [Door buttons](firmware/README.md#door-buttons)
- **Quiet meter.** The Sense's PDM microphone gives a relative 0–100 noise level (quiet, talking, loud). It is shown on the door sign and in Mira, and nothing is recorded. [Quiet meter](firmware/README.md#try-the-quiet-meter)
- **Serial control.** Every action can also be triggered from Velxio's Serial monitor (`r`, `q`, `c`, `k`, `x` and more). [Command list](firmware/README.md#run-in-velxio)

### In Mira (React web app in `web/`)

- **Find a room:** an interactive map of Nexus floors 0–2, coloured by what is *really* happening in each room, with a room panel that explains "Why this status".
- **Assistant:** ask "Is O.1.09 free for a study session?", "I need a quiet room for 2" or "I lost my water bottle". It is rule-based, works offline, and offers **Claim** and **Show on map** actions.
- **Bookings:** claim a free room now (30 min to 4 h), book ahead up to 14 days, and extend, cancel or end bookings. Group 7 also gets an "Are you still coming?" notice.
- **Follows the board live:** with the Mira Velxio Serial Relay extension, O.1.09 mirrors the XIAO step by step, including the booking, occupancy, input source and noise level. If Mira loses the board, O.1.09 shows **Availability unknown** and claims pause.
- **Door page (`#/door`):** a full-screen door sign that matches the board's screen.
- **Lost & found:** search found items and report one in a room. The last booker gets a notice.
- **Shared quiet study:** an occupied room's host can offer one seat, and Lena can join while it stays quiet.
- **Demo controls:** clock, speed, +5 min, simulated people, and the board connection status, with hints when something is missing.

## How it fits together

```mermaid
flowchart LR
  subgraph Velxio["Velxio simulator (browser)"]
    CAM["Prerecorded camera frames"] --> XIAO
    MIC["PDM microphone<br/>(test tone or your mic)"] --> XIAO
    BTN["Door buttons<br/>Check in / Done"] --> XIAO
    XIAO["XIAO ESP32-S3 Sense<br/>booking rules + person CNN"] --> SIGN["ILI9341 door sign"]
    XIAO --> SER["Serial monitor"]
  end
  SER -- "Mira Velxio Serial Relay<br/>(browser extension)" --> MIRA["Mira on localhost<br/>map · room panel · #/door"]
```

The XIAO makes every booking decision. Mira displays them. The relay extension reads the board's Serial output inside the same browser and passes it to Mira, with no server and no internet connection between them.

## Run the demo

You need:
- **Microsoft Edge** (or Chrome).
- **Node.js 18 or newer.**
- Nothing else: the tested firmware is in [`firmware/prebuilt/`](firmware/prebuilt/), so no build tools are needed.

1. **Load the relay extension (once).** Open `edge://extensions`, turn on **Developer mode** and keep it on (Edge disables unpacked extensions after a restart without it). Choose **Load unpacked** and select [`tools/serial-relay`](tools/serial-relay/). Check that it shows version 2.0.0.
2. **Start Mira.**
   ```sh
   cd web
   npm ci
   npm run dev
   ```
   Open `http://localhost:5173/?serial-relay=1#/map`, using the port Vite prints. You can also open **Find a room** and choose **Follow Velxio** in the demo controls.
3. **Open the board in Velxio.** In the [Velxio editor](https://velxio.dev/editor/), choose **File → Open project** and pick [`firmware/prebuilt/Mira-XIAO-HybridReplay.zip`](firmware/prebuilt/). This adds the XIAO ESP32S3 Sense with the door screen and both buttons already wired. Then choose **File → Upload firmware** and pick `firmware/prebuilt/Mira-XIAO-HybridReplay.merged.bin`. Do not compile in Velxio, because the `.bin` already contains everything.
4. **Open the Serial panel on the XIAO tab and keep it open.** The relay reads it. If the panel covers the red button, zoom the canvas out with **−**.
5. **Keep Velxio and Mira side by side, both visible**, and press **Run**.

What you should see (times vary with the simulator's speed):

| About | Board door sign and Serial | Mira |
| --- | --- | --- |
| 0–10 s | Boots, calibrates on the empty room, then RESERVED | O.1.09 opens and shows *Booked* |
| ~20 s | NO-SHOW? (amber): reminder and grace period | *Probable ghost booking* |
| ~25 s | Released, then Lena's claim: BOOKED, "Lena: study session" | Lena's study session |
| ~40 s | Demo 2: arrival frames, the CNN confirms a person, IN USE (red) | *Occupied*, Group 7 keeps the room |
| ~50 s | Demo 3: RESERVED again. Press **Check in**, then **Done** | Confirmed, then *Free now* |

The door sign's footer shows the noise level. Velxio plays a 440 Hz test tone (about *loud 84/100*). Turn on the board's **Mic** toggle to use your own microphone. To show the full-screen door page, open `#/door` or click **Door sign** in O.1.09's room panel.

**If something goes wrong**, the demo controls in Mira say what to fix: load the extension, open Velxio, reload the Velxio tab, open the Serial panel, press Run, or reload Mira.

| Problem | Fix |
| --- | --- |
| "Relay extension not found" | Turn on Developer mode in `edge://extensions` and reload the extension, then reload Mira |
| Mira shows *Availability unknown* / *Velxio paused* | Open Velxio's Serial panel on the XIAO tab, or press Run |
| Mira updates slowly | Keep both windows visible, because browsers slow down hidden tabs |
| Mira cannot be used at all | Velxio Serial and the board's door sign still tell the whole story |
| Velxio is unavailable | Use Mira's **browser simulation**: keep the clock paused at 14:05 and press **+5 min** twice for the warning and the release |

## Try Mira without the board

Open `http://localhost:5173/#/map`. Mira starts in browser simulation with a paused clock at **14:05**: O.1.09 has been booked by Group 7 since 14:00 and is empty.
- Ask *"Is O.1.09 free for a study session?"*.
- Press **+5 min** for the 14:10 warning, and again for the 14:15 release.
- Claim the room as **Lena**, or switch to **Group 7** to see the reminder.
- Use **3 people enter O.1.09** during the grace period to show automatic check-in.

Other connection options are in the [web README](web/README.md):
- **Import board status:** paste a Serial status line into Mira.
- **Wi-Fi/MQTT pairing:** works with a reachable broker, but not inside Velxio, whose simulated network cannot resolve the broker address.

## Build the firmware from source

The firmware is an Arduino sketch in [`firmware/AskTheRoom/`](firmware/AskTheRoom/), built for `esp32:esp32:XIAO_ESP32S3:PSRAM=opi` with **Arduino-ESP32 3.3.5**.

```sh
arduino-cli lib install "Adafruit ILI9341@1.6.1"
arduino-cli lib install --no-deps "Adafruit GFX Library@1.11.11" "Adafruit BusIO@1.16.2"
arduino-cli lib install "Chirale_TensorFlowLite@2.0.0"

# Plain sketch: Serial or live camera input, door sign, buttons, quiet meter
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi firmware/AskTheRoom

# Presentation image: automatic replay from data/ppl_coming.mp4 with the person CNN
# (needs FFmpeg and Pillow; also writes the Velxio project AskTheRoom-velxio.zip)
python firmware/prepare_wide_replay.py data/ppl_coming.mp4 build/wide-room-cnn
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi --export-binaries build/wide-room-cnn/AskTheRoom
```

Notes:
- `python firmware/prepare_person_model.py` adds the person CNN to the plain sketch. It writes a generated `PersonModel.h`, which git ignores.
- Define `MIRA_NO_DOOR_DISPLAY` to leave the door sign out.
- Wiring, the Serial command list and every build option are in the [firmware README](firmware/README.md).

| Part | XIAO ESP32S3 Sense pins |
| --- | --- |
| ILI9341 door sign | SCK D8, MISO D9, MOSI D10, CS D1, D/C D2, RST D3, VCC and LED to 3V3, GND |
| Check in / Done buttons | D0 / D7, each to GND (internal pull-up) |
| PDM microphone (on board) | GPIO42 clock, GPIO41 data |
| Camera (on board) | Sense camera connector, QVGA JPEG |

## Tests and evaluation

```sh
cd web && npm test          # 38 tests: booking rules, relay extension, Serial parsing, door sign, quiet study
```

- **Web tests.** They run the real extension scripts against a simulated Velxio page. They also check the door sign table and colours against the firmware's `DoorSign.h`, and that every Serial line Mira follows is still printed by the firmware.
- **Firmware host tests** (`firmware/tests/`). `RoomLogicTest.cpp` has passed on a desktop compiler. `OccupancyVisionTest.cpp` has so far only been syntax-checked, because no desktop compiler was available on the build laptop.
- **Camera check evaluation.** `python firmware/PersonDetectionProbe/evaluate_hybrid.py data/ppl_coming.mp4` reproduces the board's camera pipeline on a desktop. On the demo footage at 4 frames per second it confirmed 78 of 87 occupied frames and 34 of 35 empty frames, and never called an occupied frame empty. The full story is in the [AI experiment notes](firmware/PersonDetectionProbe/README.md#hybrid-change-detection-and-person-cnn), including why the plain classifier failed on a wide room.

## What is real and what is simulated

| Real (runs on the XIAO in Velxio) | Simulated or prerecorded |
| --- | --- |
| Booking timers, release and claim rules | The calendar and the people (Group 7, Lena) |
| Camera change detection and the person CNN | The camera input: prerecorded frames from `data/ppl_coming.mp4`, labelled *prerecorded demo camera input* |
| Door sign drawing and button handling | Every room except O.1.09 in Mira |
| Noise level from the PDM microphone | The microphone signal: Velxio's test tone, or your own microphone via the Mic toggle |
| Mira following the board through the relay | Reminders to the booker, which appear in Serial and Mira only |

Velxio is the simulator approved by the organizers for this project, after the Infineon Live Lab slots were full.

## Repository layout

| Path | Contents |
| --- | --- |
| [`firmware/AskTheRoom/`](firmware/AskTheRoom/) | Booking firmware: `RoomLogic.h` (rules), `OccupancyVision.h` + `PersonCheck.h` (camera check), `DoorSign.h` + `DoorDisplay.h` (door sign), `DoorButtons.h`, `QuietMeter.h`, `BoardLink.h` (Wi-Fi/MQTT link) |
| [`firmware/prebuilt/`](firmware/prebuilt/) | **The tested demo firmware and Velxio project** (`Mira-XIAO-HybridReplay.merged.bin` + `.zip`), with checksums |
| [`firmware/velxio/`](firmware/velxio/) | Velxio wiring diagram for the screen and buttons |
| [`firmware/PersonDetectionProbe/`](firmware/PersonDetectionProbe/) | Person-detection experiment, model preparation and evaluators |
| [`firmware/CameraProbe/`](firmware/CameraProbe/) | Standalone camera check for the Sense |
| [`firmware/tests/`](firmware/tests/) | Host tests for the booking rules and the camera check |
| `firmware/prepare_*.py` | Build helpers for the replay image and the model header |
| [`web/`](web/) | Mira, the React/Vite web app, with its tests |
| [`tools/serial-relay/`](tools/serial-relay/) | The Mira Velxio Serial Relay browser extension |
| [`data/`](data/) | Demo video and the exact frames used by the firmware ([details](data/README.md)) |
| [`building/`](building/) | Nexus floor plans and room data |
| [`docs/`](docs/) | [Pitch slides](docs/Mira-pitch.pdf), [demo runbook](docs/demo-runbook.md), pitch research, ideas comparison |

## Limitations and next steps

- **Live camera.** Camera occupancy has been verified with prerecorded frames. A live camera has only been tested with an empty room, and a real room needs a safe way to update the empty-room picture as daylight changes.
- **Simulator networking.** Velxio's simulated Wi-Fi cannot reach the MQTT broker, so the demo uses the browser relay instead of the board's Wi-Fi link.
- **Next steps:** real campus calendar integration, real reminders to bookers (e-mail or app), people counting, a trained top-down person detector, and microSD logging.

## Team

Built in one weekend by two people:

- **Vulcu Horia-Rares**
- **Barbascu Gabriel**

## Credits

- **Demo footage.** Desk clips by MART PRODUCTION ([Pexels](https://www.pexels.com/video/a-businesswoman-sitting-down-at-her-work-desk-8869623/)). The wide-room clip `data/ppl_coming.mp4` is AI-generated by the team with Higgsfield; it shows no real people.
- **Person model.** The TensorFlow Lite Micro person-detection model from [Espressif's esp-tflite-micro example](https://github.com/espressif/esp-tflite-micro/tree/3d0b4610fffffbf211d6042824d5d4c408266d93/examples/person_detection), Apache-2.0, copyright 2019 The TensorFlow Authors. It is generated into the firmware at build time and is not committed.
- **Display libraries.** Adafruit ILI9341, Adafruit GFX and Adafruit BusIO.
- **Evaluation data.** The independent evaluation used the [University of Edinburgh office dataset](https://homepages.inf.ed.ac.uk/rbf/OFFICEDATA/) (CC BY-NC-SA). Its frames are not stored in this repository.
- **Simulator.** [Velxio](https://velxio.dev/). The Nexus room layout was redrawn by the team from the public [AAU campus plan](https://campusplan.aau.at/).
- **Fonts.** [Outfit](https://github.com/Outfitio/Outfit-Fonts) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1, bundled via Fontsource.
