# Nexus board firmware

For the separate on-device person-classification experiment, see the [XIAO person detection probe](PersonDetectionProbe/README.md).

The [AskTheRoom Arduino sketch](AskTheRoom/AskTheRoom.ino) runs the O.1.09 booking decisions on the XIAO ESP32-S3 Sense. Group 7 starts with the room reserved. The board sends a reminder after **10 demo seconds** of continuous known-empty occupancy and releases the booking after **5 more**. The calendar, booker actions, and reminder delivery are simulated in Serial.

## Run in Velxio

1. Open the [Velxio editor](https://velxio.dev/editor/) and select **XIAO ESP32S3 Sense** and **Arduino C++**.
2. Paste [AskTheRoom.ino](AskTheRoom/AskTheRoom.ino) into the main sketch. Add [RoomLogic.h](AskTheRoom/RoomLogic.h), [BoardLink.h](AskTheRoom/BoardLink.h), and [QuietMeter.h](AskTheRoom/QuietMeter.h) to the same board under those filenames.
3. Open **Serial** at **115200** or **Auto**, run the sketch, and send `h` for the command list. Serial simulation is the default input.

| Command | What it does |
| --- | --- |
| `r` | Reset the scenario to Group 7's reservation. In serial mode, reset also sets the simulated room to empty. |
| `q` | Query the room, booking, and occupancy source. |
| `c` | Claim the released room as Lena. |
| `k` / `x` | Confirm or release the reservation as Group 7. |
| `m` | Select serial occupancy input, initially unknown. |
| `e` / `p` / `u` | Set the serial room input to empty, occupied, or unknown. |
| `a` / `b` | Select live camera input or request a new empty-room reference. |
| `1` / `2` | Select the prerecorded empty scene or start the arrival in a replay-enabled build. |
| `w` | Start the optional Mira demo link and print this run’s pairing code. |
| *Check in* / *Done* buttons | Same as `k` / `x`, from the door. See [Door buttons](#door-buttons). |
| `s` | Turn the quiet meter on or off. It starts off, except in the automatic replay images. |
| `l` | Print the current relative sound level or say that it is unavailable. |

The Mira link uses Wi-Fi on `Velxio-GUEST` and the EMQX public test broker. The pairing code stays in Serial and the paired web app. The broker relays signed demo status and claim requests. Wi-Fi starts only after `w`, and the same board rules handle claims from Serial or the web. [Connected rehearsal](../web/README.md#connected-xiao-demo)

### Rehearse the booking rules

| Scenario | What to send | Expected result |
| --- | --- | --- |
| No-show | Send `r`, then `q`. Wait for the reminder and release, then send `c`. | The board confirms Lena's study session. A repeat claim is refused. |
| Arrival during grace | Send `r`, wait for the reminder, send `p` before release, then send `c`. | Group 7 keeps the booking and Lena's claim is refused. Send `k` in place of `p` to rehearse explicit check-in. |
| Arrival after release | Send `r`, wait for release, then send `p` followed by `c`. | The room is released and the claim is refused while someone is inside. |
| Uncertain occupancy | Send `r`, wait for the reminder, then send `u` before release. Wait past the deadline and send `c`. | The grace period is cancelled. Group 7 keeps the reservation. A new empty reading starts a fresh 10-second window. |

### Try camera input in a controlled scene

1. Keep the camera fixed and point it at a well-lit, empty scene. Enable the board's camera input in Velxio. Send `a`, then `b` once the feed is active.
2. After calibration, wait for `occupancy=EMPTY`. Send `r` and check that a stable empty scene can progress through the reminder, release, and claim.
3. Reset again. After the reminder, place a visible person in the frame and keep them seated. Confirm `occupancy=OCCUPIED` and that the original booking is protected.
4. Replay the warning and stop the camera input during grace. Confirm `occupancy=UNKNOWN` and that release is cancelled. Send `m` and `r` to return to the reproducible serial demo.

Camera mode is experimental. The board decodes JPEGs at reduced resolution and compares luma to an empty-room reference. Calibration requires the operator to show a known empty room and two fresh frames that agree. After calibration, two fresh, consistent frames are required for an empty or occupied decision. Frames expire after 2.5 seconds. A moved object can look like occupancy, and someone who is small in the frame or blends into the background can be missed. Large or ambiguous changes are treated as unknown. Keep both the camera and lighting fixed. Frames stay in board memory and Mira receives the derived occupancy and input source. [Espressif JPEG decoder](https://components.espressif.com/components/espressif/esp_jpeg)

### Door sign outside O.1.09

The XIAO drives a colour ILI9341 screen (240×320, portrait) as the sign outside the room, using [DoorDisplay.h](AskTheRoom/DoorDisplay.h). The wording and colours come from [DoorSign.h](AskTheRoom/DoorSign.h) and match Mira's door page (`#/door`).

| ILI9341 pin | XIAO ESP32S3 Sense |
| --- | --- |
| SCK, MOSI, MISO | D8, D10, D9 (hardware SPI) |
| CS, D/C, RST | D1, D2, D3 |
| VCC, LED | 3V3 |
| GND | GND |

| Board state | Sign |
| --- | --- |
| Reserved, room empty | Blue **RESERVED**, "Group 7 / Not here yet" |
| Grace period | Amber **NO-SHOW?**, "Group 7: check in now" |
| Released, empty | Green **FREE**, "Booking released / Free to claim" |
| Claimed or confirmed, empty | Blue **BOOKED** |
| Occupied | Mira red **IN USE** (or **OCCUPIED** when nobody holds the booking) |
| Unknown occupancy | Grey **CHECKING**, "Booking kept for now" |

The header shows the Mira logo (the word with a red dot) and the room number. The footer shows the microphone's noise level as a word (quiet below 30, talking below 60, loud), the exact 0–100 value, and a bar. That is the same value Serial prints and Mira shows. A noise-only change redraws just the footer. The bottom line names the place rather than claiming a live feed, because the last frame stays on screen if the board stops. All 15 booking × occupancy combinations are listed in `kDoorSigns`, and Mira's door page uses the same table. Drawing runs in its own FreeRTOS task with a one-slot queue, so the booking loop only posts the newest state and never waits for the screen. Serial prints `Door sign: <title> | <detail>` on every change. Building needs `Adafruit ILI9341@1.6.1`, `Adafruit GFX Library@1.11.11` and `Adafruit BusIO@1.16.2`. Define `MIRA_NO_DOOR_DISPLAY` to leave the sign out.

In Velxio, the project from `prepare_wide_replay.py` (`AskTheRoom-velxio.zip`, team copy `Mira-XIAO-HybridReplay.zip`) already wires the screen above the board using [velxio/diagram.json](velxio/diagram.json). Open it with **File → Open project**, then upload the matching `.merged.bin`.

On 29 November 2026 in Velxio, through a separate Edge profile, the hybrid replay drove the screen through RESERVED, NO-SHOW?, BOOKED (Lena), CHECKING and IN USE (Group 7) in the right colours. Mira's door page changed at the same moments. After review fixes and the noise footer, the plain sketch used 1,144,843 bytes and the hybrid replay 1,653,903 bytes. The same day, the rebuilt image's footer, Serial and Mira's room panel and door page all showed `loud 84/100` from Velxio's 440 Hz test tone throughout the replay. The review fixes made the wording true in every state, set the amber to #b45309 for contrast, removed the claim of liveness from the screen, and held the microSD chip select (GPIO21) high on real hardware.

### Door buttons

Two push buttons on the door sign let Group 7 act at the door, using [DoorButtons.h](AskTheRoom/DoorButtons.h). Each button connects its pin to GND, with the internal pull-up and a 30 ms debounce.

| Button | Pin | What it does |
| --- | --- | --- |
| **Check in** (green) | D0 | Confirms a reserved booking or one in its grace period, exactly like `k`. The sign turns blue **BOOKED** with a "Checked in" banner. |
| **Done** (red) | D7 | Releases Group 7's booking, exactly like `x`. The sign turns green **FREE** (or **OCCUPIED** if people are still inside) with a "Room released" banner. A claim still needs an empty room. |

A press that the booking rules refuse shows "Nothing to check in" or "Nothing to release" and changes nothing. Serial prints `Door button: Check in` or `Door button: Done` and then the same lines as `k` and `x`, so Mira follows a press through the relay with no change. The banner clears after 2.5 s. The Velxio project wires both buttons next to the board. If the Serial panel covers the red button, zoom the canvas out.

In the automatic replay, about 10 seconds after "Automatic replay complete", the board prints `Demo 3: Door buttons.` and resets to an empty room reserved for Group 7. Press **Check in** within 10 seconds to stop the no-show warning, then **Done** to free the room. If nobody presses, the no-show cycle runs again.

On 29 November 2026, in Velxio through a separate Edge profile, Demo 3 started 41 s into the run. **Check in** showed BOOKED with the "Checked in" banner on the board, and Mira showed Group 7's confirmed reservation. **Done** showed FREE with "Room released", and Mira showed the room as free. A second **Done** showed "Nothing to release" without changing the booking. Both banners cleared on their own. The plain sketch used 1,147,991 bytes and the hybrid replay 1,657,167 bytes.

### Try the quiet meter

1. Send `s` to start the XIAO Sense PDM microphone on GPIO42 and GPIO41 at 16 kHz. The automatic replay images start it at boot. With Velxio's Mic toggle off, the board hears a 440 Hz test tone, about 84/100. Turn the toggle on to use your computer's microphone, after the browser asks for permission.
2. Send `l` to read the current level. Pair with Mira using `w` to see the same reading in the O.1.09 room panel.
3. Send `s` again to stop the meter. Mira shows the reading as unavailable when the meter stops or samples expire.

While the meter runs, Serial prints `O.1.09 quiet meter=<level>/100` whenever the level changes. It prints at most once a second, unless the word changes or the level moves by 4 or more, and prints `O.1.09 quiet meter unavailable.` when samples stop. Mira's Velxio relay therefore always has the current level. The board computes a relative 0–100 level from short audio windows. The MQTT packet contains the level. The firmware keeps no recording and the booking code continues to use its own occupancy input. The scale describes the microphone signal and requires calibration to measure environmental sound pressure. [Seeed microphone guide](https://wiki.seeedstudio.com/xiao_esp32s3_sense_mic/), [Velxio Sense reference](https://velxio.dev/xiao-esp32s3-sense-simulator/)

On 28 November 2026, Velxio’s built-in tone measured **85/100** in Serial and in Mira over MQTT. A room-panel claim succeeded while the meter ran. Turning the meter off made the reading unavailable in Mira and preserved Lena’s booking.

### Rehearse with prerecorded frames

The team media folder contains `Nexus-AskTheRoom-Prerecorded.zip` and `Nexus-AskTheRoom-Prerecorded.merged.bin`. In Velxio, open the ZIP through **File > Open project**, load the binary through **File > Upload firmware**, then run. Open **Serial** and turn off the webcam toggle if the simulator starts it automatically.

1. Send `a1b` to select the prerecorded input, select the empty clip, and calibrate. Wait for `occupancy=EMPTY`.
2. Send `r`. Wait for the reminder and release, then send `cq` to claim and query.
3. Send `1r` to reset on the empty clip. As soon as the reminder appears, send `2` to start the sampled arrival frames. Wait for `occupancy=OCCUPIED`, then send `cq` to check the refusal.

The rehearsal build decodes JPEG samples from the team clips on the XIAO and applies the shared occupancy and booking logic. The original demo sketch includes the camera driver. The rehearsal reports `input=PRERECORDED_JPEG`. If showing the clips alongside the simulator, label them **prerecorded demo camera input**.

### Run the automatic camera replay

In Velxio, select **XIAO ESP32S3 Sense**, load `Mira-XIAO-AutomaticReplay.merged.bin` from `Nexus-demo-media`, open **Serial**, and select **Run**. After boot, the board calibrates on prerecorded empty frames, releases O.1.09 after the grace period, and attempts Lena's claim. It then resets the demo, starts the arrival frames during the next grace period, and attempts a second claim. Serial shows the two results and stops on the second result. Restart the simulator to replay.

The automatic build uses prerecorded JPEGs and the normal booking rules. To rebuild it, add `ReplayFrames.h` as below and define `MIRA_AUTO_REPLAY` before the includes in the sketch. The team media folder also contains `Mira-XIAO-AutomaticReplay.zip` with that configuration. The results appear in Velxio Serial.

On 28 November 2026, this image compiled and completed both scenarios in Velxio with zero Serial commands. The log showed `CLAIMED (Lena)` on the empty scene, `CONFIRMED (Group 7)` on the occupied scene, and the refused second claim.

#### Build the wide-angle hybrid replay

The wide-angle variant uses [`ppl_coming.mp4`](../data/ppl_coming.mp4) for both scenarios. The preparation script takes the first frame as the empty reference and seven frames from 3.75 to 8.25 seconds for the arrival. The replay starts those samples during the grace period, so the simulator does not have to wait through the opening seconds of the whole clip. Mira receives the same Serial status format.

By default the script also generates `PersonModel.h`, which switches the camera check to the [hybrid method](#hybrid-camera-check). Pass `--no-person-cnn` to build the earlier luma-only rule.

From the repo root, with FFmpeg, Pillow, and the `Chirale_TensorFlowLite@2.0.0` Arduino library installed, run these commands.

```sh
python firmware/prepare_wide_replay.py data/ppl_coming.mp4 build/wide-room-cnn
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi --export-binaries build/wide-room-cnn/AskTheRoom
```

Upload `build/wide-room-cnn/AskTheRoom/build/esp32.esp32.XIAO_ESP32S3/AskTheRoom.ino.merged.bin` via **File → Upload firmware** in Velxio. The team media copies are `Mira-XIAO-HybridReplay.merged.bin` and its source `Mira-XIAO-HybridReplay.zip`. `Mira-XIAO-WideRoomReplay.merged.bin` is the earlier luma-only build. Open **Serial**, then press **Run**. The optional Mira relay uses the [same setup](../web/README.md#mirror-velxio-serial-automatically). Turn off the Velxio webcam toggle if it activates automatically. Label the source footage as prerecorded and use `ppl_coming.mp4` as an optional visual alongside the run.

#### Hybrid camera check

A generated `PersonModel.h` next to the sketch enables [OccupancyVision.h](AskTheRoom/OccupancyVision.h) and [PersonCheck.h](AskTheRoom/PersonCheck.h). Without it, camera input keeps the luma-only rule. To use the hybrid with a live camera or another replay, run `python firmware/prepare_person_model.py`, which writes the ignored header into `firmware/AskTheRoom/`.

1. The camera task decodes each 320×240 JPEG at full resolution and averages it into an 80×60 luma grid. It compares the grid with the empty-room reference, using a cell change of at least 24 and removing isolated speckle.
2. If no 4-connected changed region has at least 6 cells, the frame reads **EMPTY**. No inference runs.
3. Otherwise the pinned TensorFlow Lite Micro person classifier scores up to four 96×96 windows with the most change. A person score of at least 0.70 reads **OCCUPIED**. The first confident window ends the check.
4. Anything else is **UNKNOWN**, including a change across more than 55% of the frame. The CNN can confirm a person but can never declare a room empty, so a moved chair or changed lighting protects the booking without checking in a ghost booking.

The booking rules are unchanged. Camera readings still need two agreeing results. In the hybrid build, readings may be up to 4.5 seconds old (`kResultFreshMs`), instead of 2.5. In Velxio a CNN result can be ready about 1.9 seconds after capture, and the next one arrives about as long after that. With 2.5 seconds the occupied reading dropped to unknown between frames. Serial prints a `Camera check:` line whenever the result changes, with the person score, windows scored, and the time from capture to result. A result that arrives after the 2.5-second limit is reported and treated as unknown.

On a desktop run of [the reference evaluator](PersonDetectionProbe/evaluate_hybrid.py) with the board's pipeline over both clips at 4 fps, each against its own empty frame, the hybrid confirmed 78 of 87 occupied frames and 34 of 35 empty frames. It called no occupied frame empty. The remaining frames read unknown. [Experiment notes](PersonDetectionProbe/README.md#hybrid-change-detection-and-person-cnn)

### Run a paired camera replay

Open `Mira-XIAO-CameraReplay.zip` from the team media folder in Velxio, load its matching `Mira-XIAO-CameraReplay.merged.bin`, and run on **XIAO ESP32S3 Sense**. Keep the host camera off. Pair Mira with the code printed by `w`. This build combines the board link, microphone support, and optional prerecorded frames.

1. Send `1b` and wait until Serial reports `occupancy=EMPTY`. Send `r`. After the reminder and release, claim as Lena from the **Room** panel in Mira. Mira identifies the occupancy source as prerecorded camera frames.
2. Send `1r` and wait for the reminder. Send `2` during the five-second grace period. Mira should show Group 7's confirmed reservation after the XIAO reports occupied. A brief unknown reading pauses claims while the scene changes.

To rebuild this variant, add `ReplayFrames.h` from the existing `Nexus-AskTheRoom-Prerecorded.zip` beside `AskTheRoom.ino` before compiling. The normal sketch builds with live camera and Serial when the replay header is absent.

On 28 November 2026, both builds compiled with Arduino-ESP32 3.3.5. The combined image ran in Velxio. Serial confirmed Lena's claim on empty replay frames and kept Group 7's booking when the arrival frames began during grace. On two pairing attempts, the XIAO joined Velxio Wi-Fi but could not resolve the MQTT broker hostname. If that happens, use `c` and `q` in Serial for the same replay and demonstrate quiet sharing in the browser simulation.

## Verification

- The integrated sketch compiled for `esp32:esp32:XIAO_ESP32S3:PSRAM=opi` with Arduino-ESP32 3.3.5. The build used about 368 KB of program storage and 37 KB of static RAM.
- On 28 November 2026, the integrated sketch compiled and ran in Velxio. Serial replays verified the no-show release, Lena's claim and duplicate-claim refusal, arrival during grace, arrival after release, and cancellation when occupancy became unknown.
- In Velxio camera mode, the board decoded live frames, captured a reference, and allowed release and claim while the scene matched the reference. Turning off the feed during grace reported `UNKNOWN`, preserved Group 7's reservation, and refused the claim. A seated arrival through the live camera driver remains unverified.
- The prerecorded build compiled locally for the Sense and ran in Velxio from the merged image on 28 November 2026. The empty input led to `CLAIMED (Lena)`. The arrival input started during grace, cancelled release during an unknown reading, then reported `OCCUPIED` and `CONFIRMED (Group 7)`. Lena's claim was refused. Edge continued opening the built-in camera despite the OBS selection, so the webcam path from OBS remains unverified.
- On 28 November 2026, the hybrid wide-room replay compiled with Arduino-ESP32 3.3.5 and Chirale_TensorFlowLite 2.0.0. It used 1,615,879 bytes of program storage and 140,084 bytes of static RAM. The replay JPEGs are stored in flash. The plain sketch without `PersonModel.h` still compiled at its previous size. [OccupancyVisionTest](tests/OccupancyVisionTest.cpp) passed a syntax check with the ESP32 cross-compiler, but no desktop compiler was available to run it. The new test has not been run yet.
- On 28 November 2026, `Mira-XIAO-HybridReplay.merged.bin` ran in hosted Velxio with no Serial commands. The empty check took 166 ms with no inference and led to `CLAIMED (Lena)`. In the arrival replay, the first frame read unknown (person score 0.19, four windows, ready in 858 ms) and cancelled grace. The next frame read occupied (score 0.93, one window, 391 ms of inference, ready in 521 ms) and led to `CONFIRMED (Group 7)` and a refused claim. On 29 November 2026, after the 4.5-second change, the rebuilt image ran in Velxio through a separate Edge profile with Mira following via the relay. The CNN confirmed the arrival with a score of 0.79 from one window in 913–961 ms. O.1.09 then stayed `OCCUPIED` for more than 30 seconds without dropping to unknown. The earlier 2.5-second image alternated between `UNKNOWN` and `OCCUPIED` every ~1.4 s after the replay ended.
- The [host tests](tests/RoomLogicTest.cpp) passed for booking deadlines, arrival and check-in protection, stale and unknown readings, and synthetic luma grids. The [CameraProbe sketch](CameraProbe/CameraProbe.ino) independently verified live 320×240 frame capture in Velxio.

Run these build checks from the repository root with the Espressif Arduino core and a desktop C++ compiler.

```sh
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi firmware/AskTheRoom
c++ -std=c++17 -Wall -Wextra -Werror firmware/tests/RoomLogicTest.cpp -o room-logic-tests
./room-logic-tests
c++ -std=c++17 -Wall -Wextra -Werror firmware/tests/OccupancyVisionTest.cpp -o occupancy-vision-tests
./occupancy-vision-tests
```
