# XIAO person detection experiment

This standalone sketch runs TensorFlow Lite Micro on the Seeed Studio XIAO ESP32-S3 Sense. It scores labelled still frames embedded in flash and prints the expected occupancy, its prediction, both model scores, and the time for inference. The booking firmware uses the same model only inside the [hybrid camera check](#hybrid-change-detection-and-person-cnn).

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

## Run with the wide room videos

The experiment used [`ppl_coming.mp4`](../../data/ppl_coming.mp4) and `ppl_leaving.mp4`, copied from `feature/web-firmware` at `64d0076`. On 29 November 2026, `ppl_leaving.mp4` was removed from `data/` because no demo image uses it. To repeat the `leaving` samples below, restore a copy first. With FFmpeg installed, run these PowerShell commands from the repo root.

```powershell
python firmware/PersonDetectionProbe/prepare_probe.py --room-tiles `
  --video-range coming EMPTY data/ppl_coming.mp4 2 2 `
  --video-range coming OCCUPIED data/ppl_coming.mp4 4 4 `
  --video-range coming OCCUPIED data/ppl_coming.mp4 6 6 `
  --video-range coming OCCUPIED data/ppl_coming.mp4 10 10 `
  --video-range coming OCCUPIED data/ppl_coming.mp4 12 12 `
  --video-range leaving OCCUPIED data/ppl_leaving.mp4 1 1 `
  --video-range leaving OCCUPIED data/ppl_leaving.mp4 10 10 `
  --video-range leaving EMPTY data/ppl_leaving.mp4 13 13
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi --export-binaries firmware/PersonDetectionProbe
```

The labels come from inspecting the source frames. The prep script puts the full image and eight overlapping square crops around the tables, seats, and foreground into the binary. The XIAO scores each view and prints the full-frame `prediction` and crop-assisted `screened` result on the same Serial line. `screened` is `OCCUPIED` if the full frame reaches a person score of 0.80 or any crop reaches 0.70. Otherwise it is `UNKNOWN`. A weak person score is insufficient evidence to free a room. `inference_ms` is the total for the views in that frame.

On 28 November 2026, Velxio completed all eight samples with zero inference errors at the initial 0.80 threshold for crops. The full frame called four of the six occupied samples empty. The crops detected three of the six occupied samples, including the seated group at 10 s in the arrival clip, which the full frame called empty. The early arrival and late exit samples stayed unknown, as did both empty samples. The nine views took about 3.16–4.05 seconds per frame in this run.

For a broader desktop check, the labelled integer seconds were 0–3 empty and 4–14 occupied in the arrival clip, then 0–10 occupied and 11–14 empty in the departure clip. At 0.80, the full-frame model called **6 of 22 occupied samples empty** and the other 16 unknown. Overlapping crops detected a person in **17 of 22 occupied samples**, with no detections in the eight empty samples.

A follow-up desktop check used 28 different frames at half-second offsets from the same clips. Lowering the crop threshold from 0.80 to 0.70 raised detections from **16 to 17 of 20 occupied frames**, with none of the eight empty frames flagged. At 0.65, two empty frames were flagged. The 0.70 setting remains experimental. Three late-exit frames were missed at that setting, and the new samples share the original camera angle and lighting. This model is unsuitable for automatically declaring a wide room empty based on the evidence so far.

## Test on independent footage

The University of Edinburgh office dataset includes per-frame labels for empty rooms, seated people, and people standing or walking. The evaluator samples days 02 and 20 directly from their published videos and labels. It selects eight empty, eight single-seated, and four single-standing or walking frames per day, evenly spaced within each group. It retains the full-frame cutoff at 0.80 and compares several crop cutoffs without retraining. Keep the downloaded frames and `scores.csv` outside the repository. The source labels and footage are released under CC BY-NC-SA. [Dataset and attribution](https://homepages.inf.ed.ac.uk/rbf/OFFICEDATA/)

```sh
python -m pip install ai-edge-litert==2.1.6 scipy Pillow
python firmware/PersonDetectionProbe/evaluate_edinburgh.py build/edinburgh-benchmark
```

The desktop evaluator requests individual JPEGs from the published AVI frame indexes, then applies the same frame preparation as the probe. It adjusts legacy quantization metadata in memory for the desktop runtime.

On 28 November 2026, the baseline detected no people at the full-frame 0.80 cutoff across these 40 images. Crop screening recovered some people but raised many false alarms.

| Crop cutoff | Empty frames flagged | Seated occupants detected | Standing occupants detected |
| --- | ---: | ---: | ---: |
| 0.80 | 10 / 16 | 10 / 16 | 8 / 8 |
| 0.70 | 15 / 16 | 14 / 16 | 8 / 8 |

The lower crop cutoff helped on the wide-room clips but did not transfer to these two offices. Keep this dataset as an independent benchmark. The current model is unsuitable for booking decisions, and this benchmark did not retrain the model weights or change the firmware threshold.

## Hybrid change detection and person CNN

The classifier fails on its own because the room is wide and the camera looks down from high up. At 96×96, the full frame shrinks people to a few pixels. On the fixed crops, the empty room scores 0.45–0.57 person and occupied frames score 0.6–0.95. One person walking out from above scored about 0.35, below the empty room. On the Edinburgh footage, an empty black office chair scored 0.87. The earlier moved-chair comparison was also unsound. `ppl_leaving.mp4` uses slightly different camera framing from `ppl_coming.mp4`, so comparing it with the arrival clip's reference mostly measured the camera shift.

The hybrid method uses each part for what it does well. A comparison with the empty-room reference finds where the scene changed. The classifier only looks at 96×96 windows around those changes, where a person fills more of the input. It can confirm a person, but only the absence of change can make a frame empty. The firmware implementation is in [OccupancyVision.h](../AskTheRoom/OccupancyVision.h) and [PersonCheck.h](../AskTheRoom/PersonCheck.h). [How the booking firmware uses it](../README.md#hybrid-camera-check)

[`evaluate_hybrid.py`](evaluate_hybrid.py) reproduces the board pipeline on the desktop. Each clip is sampled at 4 fps and compared with its own empty frame: the first frame for arrival and the last for departure. Frames are labelled empty for 0–3.5 s and occupied from 3.75 s in `ppl_coming.mp4`. They are labelled occupied through 10.0 s and empty from 10.25 s in `ppl_leaving.mp4`.

```sh
python firmware/PersonDetectionProbe/evaluate_hybrid.py data/ppl_coming.mp4 --verbose
# Add the path to a copy of ppl_leaving.mp4 to repeat the two-clip table below.
```

| Method on the same 4 fps frames | Occupied confirmed | Person present but called empty | Empty confirmed |
| --- | ---: | ---: | ---: |
| Full frame plus eight fixed crops | 67/86 | 0 | 0/34 |
| Hybrid, board pipeline | 78/87 | 0 | 34/35 |

The first two run on slightly different frame sampling, which accounts for the one-frame difference in totals. Frames the hybrid misses read unknown, which keeps the booking. They are the first head at the frame edge and the last person leaving at the bottom edge. Most occupied frames are confirmed by the first window, so a frame usually needs one inference.

On 62 Edinburgh frames from days 02 and 20, each compared with the first labelled empty frame of its day, the hybrid lowered wrong check-ins of empty rooms from 8 to 3 of 32 compared with the luma-only firmware rule. It confirmed fewer single seated people (6 of 20 against 12) and all 10 standing people. Neither method reported a single Edinburgh frame as empty. A morning reference drifts 5–60% with daylight, and one reference contained a half-open door. A live installation therefore needs a safe way to update the reference before it can release rooms in real lighting. That comparison used scratch scripts and has not yet been added to this folder.

## Initial results

On 28 November 2026, the XIAO ESP32-S3 Sense in Velxio ran the original pinned model on two frames from the existing desk footage. The whole sketch used about 711 KB of flash. Both predictions matched the labels.

| Frame | Prediction | Score for person | Inference in Velxio |
| --- | --- | ---: | ---: |
| Empty desk | `EMPTY` | 0.145 | 1,100.7 ms |
| Seated person | `OCCUPIED` | 0.945 | 732.1 ms |

In a separate desktop check of the same footage, several intermediate arrival frames fell below the provisional threshold for both classes. The desktop runtime needed a metadata compatibility adjustment that the firmware did not need. Both checks used the desk angle. The later wide-angle run is documented above. A dedicated single-person far-seat test is pending.

## Decide whether to integrate it

- Check that scores come from the board's Serial output and that the probe completes every frame. Times reflect inference only. Measure camera capture and preprocessing separately before choosing a live polling interval.
- The provisional full-frame threshold is 0.80 for either class. The wide-room crop threshold is 0.70 for the person class. These model scores need validation against independent footage before use in booking decisions.
- Treat a confidently empty result with someone present as a blocker. Check the far seat, a nearby seated person, and the empty room with the chair both tucked in and pulled out. Repeat under changed lighting and include footage that was never used to choose a threshold.
- The classifier is integrated only through the hybrid method above, where it can confirm a person but not free a room. The standalone probe neither operates a live camera nor changes room state.
