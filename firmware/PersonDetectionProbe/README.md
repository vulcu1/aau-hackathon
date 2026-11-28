# XIAO person detection experiment

This standalone sketch runs TensorFlow Lite Micro on the Seeed Studio XIAO ESP32-S3 Sense. It scores labelled still frames embedded in flash and prints the expected occupancy, its prediction, both model scores, and the time for inference. Keep this probe separate from the booking firmware until it passes a fixed corner-camera test.

## Build the probe

Export stills from your footage using the same camera position. Capture the empty room, someone sitting still in the farthest seat, and the empty room after a chair has been moved. Use several frames per condition when evaluating accuracy. The preparation script preserves the field of view by fitting each frame into a 96 by 96 grayscale image and padding with mid-gray. It fetches and verifies a pinned TensorFlow model from Espressif's example. [Upstream model and license](https://github.com/espressif/esp-tflite-micro/tree/3d0b4610fffffbf211d6042824d5d4c408266d93/examples/person_detection)

From the repo root, with the `esp32:esp32` Arduino core installed, run the following and substitute the paths to your stills.

```sh
python -m pip install Pillow
python firmware/PersonDetectionProbe/prepare_probe.py --frame empty EMPTY empty.jpg --frame far-seat OCCUPIED far-seat.jpg --frame moved-chair EMPTY moved-chair.jpg
arduino-cli lib install Chirale_TensorFlowLite@2.0.0
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi --export-binaries firmware/PersonDetectionProbe
```

The generated `ProbeData.h` contains model weights and frame pixels and is excluded from Git. In a separate Velxio project, add **XIAO ESP32S3 Sense**, choose **File → Upload firmware**, and select `PersonDetectionProbe.ino.merged.bin` from `firmware/PersonDetectionProbe/build/esp32.esp32.XIAO_ESP32S3/`. Open **Serial** before selecting **Run**. The fixtures are already in the binary, so the webcam and OBS can stay off.

## Initial results

On 28 November 2026, the XIAO ESP32-S3 Sense in Velxio ran the original pinned model on two frames from the existing desk footage. The whole sketch used about 711 KB of flash. Both predictions matched the labels.

| Frame | Prediction | Score for person | Inference in Velxio |
| --- | --- | ---: | ---: |
| Empty desk | `EMPTY` | 0.145 | 1,100.7 ms |
| Seated person | `OCCUPIED` | 0.945 | 732.1 ms |

In a separate desktop check of the same footage, several intermediate arrival frames fell below the provisional threshold for both classes. The desktop runtime needed a metadata compatibility adjustment that the firmware did not need. Both checks used the desk angle. The corner-camera, far-seat, and moved-chair cases are pending.

## Decide whether to integrate it

- Check that scores come from the board's Serial output and that the probe completes every frame. Times reflect inference only. Measure camera capture and preprocessing separately before choosing a live polling interval.
- The provisional decision threshold is 0.80 for either class. A low score for both classes is `UNKNOWN`. These are model scores and need validation against your footage before use in booking decisions.
- Treat a confidently empty result with someone present as a blocker. Check the far seat, a nearby seated person, and the empty room with the chair both tucked in and pulled out. Repeat under changed lighting and include footage that was never used to choose a threshold.
- If it passes, connect the occupancy output to the existing fresh-frame confirmation and booking rules. Keep uncertain and stale readings protective. The current probe neither operates a live camera nor changes room state.
