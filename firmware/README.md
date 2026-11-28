# Nexus board firmware

The [AskTheRoom Arduino sketch](AskTheRoom/AskTheRoom.ino) runs the O.1.09 booking decisions on the XIAO ESP32-S3 Sense. Group 7 starts with the room reserved. The board sends a reminder after **10 demo seconds** of continuous known-empty occupancy and releases the booking after **5 more**. The calendar, booker actions, and reminder delivery are simulated in Serial.

## Run in Velxio

1. Open the [Velxio editor](https://velxio.dev/editor/) and select **XIAO ESP32S3 Sense** and **Arduino C++**.
2. Paste [AskTheRoom.ino](AskTheRoom/AskTheRoom.ino) into the main sketch. Add a file named `RoomLogic.h` on the same board and paste [RoomLogic.h](AskTheRoom/RoomLogic.h) into it.
3. Open **Serial** at **115200** or **Auto**, run the sketch, and send `h` for the command list. Serial simulation is the default input.

| Command | What it does |
| --- | --- |
| `r` | Reset the scenario to Group 7's reservation. In serial mode, reset also sets the simulated room to empty. |
| `q` | Query the room, booking, and occupancy source. |
| `c` | Claim the released room as Lena. |
| `k` / `x` | Confirm or release the reservation as Group 7. |
| `m` | Select serial occupancy input, initially unknown. |
| `e` / `p` / `u` | Set the serial room input to empty, occupied, or unknown. |
| `a` / `b` | Select camera input or request a new empty-room reference. |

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

Camera mode is experimental. The board decodes JPEGs at reduced resolution and compares luma to a manually captured empty-room reference. Two fresh, consistent frames are required for an empty or occupied decision. Frames expire after 2.5 seconds. The comparison can react to a stationary change, including a moved object, and can miss someone who is small in the frame or visually blends into the background. Large or ambiguous changes are treated as unknown. Keep both the camera and lighting fixed and calibrate with a known empty scene. The board processes frames in RAM and reports only occupancy through Serial. [Espressif JPEG decoder](https://components.espressif.com/components/espressif/esp_jpeg)

## Verification

- The integrated sketch compiled for `esp32:esp32:XIAO_ESP32S3:PSRAM=opi` with Arduino-ESP32 3.3.5. The build used about 368 KB of program storage and 37 KB of static RAM.
- On 28 November 2026, the integrated sketch compiled and ran in Velxio. Serial replays verified the no-show release, Lena's claim and duplicate-claim refusal, arrival during grace, arrival after release, and cancellation when occupancy became unknown.
- In Velxio camera mode, the board decoded live frames, captured a reference, and allowed release and claim while the scene matched the reference. Turning off the feed during grace reported `UNKNOWN`, preserved Group 7's reservation, and refused the claim. The controlled seated-person replay is pending.
- The [host tests](tests/RoomLogicTest.cpp) passed for booking deadlines, arrival and check-in protection, stale and unknown readings, and synthetic luma grids. The [CameraProbe sketch](CameraProbe/CameraProbe.ino) independently verified live 320×240 frame capture in Velxio.

Run these build checks from the repository root with the Espressif Arduino core and a desktop C++ compiler.

```sh
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi firmware/AskTheRoom
c++ -std=c++17 -Wall -Wextra -Werror firmware/tests/RoomLogicTest.cpp -o room-logic-tests
./room-logic-tests
```
