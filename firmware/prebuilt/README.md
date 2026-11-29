# Prebuilt demo firmware

These two files are everything Velxio needs to run the Mira demo, so the demo runs on any laptop without building firmware.

| File | What it is |
| --- | --- |
| `Mira-XIAO-HybridReplay.zip` | Velxio project. Open it with **File → Open project**. It adds the XIAO ESP32S3 Sense with the ILI9341 door sign and the **Check in** / **Done** buttons already wired, plus the sketch sources. |
| `Mira-XIAO-HybridReplay.merged.bin` | Firmware image. Load it with **File → Upload firmware** after opening the project, then open **Serial** and press **Run**. |

The image runs the automatic replay (Demo 1 no-show, Demo 2 arrival, Demo 3 door buttons). It uses prerecorded frames from [`data/ppl_coming.mp4`](../../data/ppl_coming.mp4), the change-detection + person CNN camera check, the door sign, the door buttons, and the quiet meter started at boot. Do not compile the project in Velxio: it needs local libraries, and the `.bin` already contains everything. [How to run the demo](../../README.md#run-the-demo)

## Provenance

| | |
| --- | --- |
| Built | 29 November 2026, with Arduino-ESP32 3.3.5 for `esp32:esp32:XIAO_ESP32S3:PSRAM=opi` |
| Libraries | Chirale_TensorFlowLite 2.0.0, Adafruit ILI9341 1.6.1, Adafruit GFX Library 1.11.11, Adafruit BusIO 1.16.2 |
| Program storage | 1,657,167 bytes, with 140,300 bytes of static RAM |
| Tested | The same day in hosted Velxio (Edge), together with Mira and the relay extension: all three demos, both buttons, the door sign and the noise level |
| SHA-256 `.merged.bin` | `1a6cf693ad85fda96a2abee7310b28a6e33ac42a1bcfee5b05a680921017462a` |
| SHA-256 `.zip` | `2d53bd192b21890137c0b6c423f26a772e58d4139159789ae9e35a4e4109c6e4` |

The zip contains `PersonModel.h`, which embeds the Apache-2.0 TensorFlow Lite Micro person-detection model from Espressif's esp-tflite-micro example (copyright 2019 The TensorFlow Authors).

## Rebuild

From the repository root, see [Build the firmware from source](../../README.md#build-the-firmware-from-source), then copy the results here:

```sh
python firmware/prepare_wide_replay.py data/ppl_coming.mp4 build/wide-room-cnn
arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32S3:PSRAM=opi --export-binaries build/wide-room-cnn/AskTheRoom
cp build/wide-room-cnn/AskTheRoom/build/esp32.esp32.XIAO_ESP32S3/AskTheRoom.ino.merged.bin firmware/prebuilt/Mira-XIAO-HybridReplay.merged.bin
cp build/wide-room-cnn/AskTheRoom-velxio.zip firmware/prebuilt/Mira-XIAO-HybridReplay.zip
```

Test the new image in Velxio before replacing these files, and update the table above.
