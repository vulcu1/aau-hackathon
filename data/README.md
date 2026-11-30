# Demo camera data

All camera input in the demo is prerecorded. Label it **prerecorded demo camera input** whenever it is shown, and say that the library clip is AI-generated.

## Video

- `ppl_coming.mp4` is an AI-generated video (made by the team with Higgsfield) of a fixed wide shot of an empty library room that students walk into. It shows no real people. It is the source of the hybrid replay and can play next to Velxio as a visual. [`firmware/prepare_wide_replay.py`](../firmware/prepare_wide_replay.py) rebuilds the replay frames from it.

## Frames the firmware uses

The board never plays a video. Each replay image contains still 320×240 JPEGs. The files below are those exact bytes, extracted from the firmware headers on 29 November 2026.

| Folder | Firmware image | Source | Frames |
| --- | --- | --- | --- |
| [`frames/hybrid-replay/`](frames/hybrid-replay/) | `Mira-XIAO-HybridReplay.merged.bin`, the presentation image | `ppl_coming.mp4` | The empty-room reference at 0 s and seven arrival frames from 3.75 s to 8.25 s, 0.75 s apart |
| [`frames/desk-replay/`](frames/desk-replay/) | `Mira-XIAO-AutomaticReplay.merged.bin`, the earlier fallback | The desk clips `01-empty-room.mp4` and `02-seated-arrival.mp4` in `Nexus-demo-media` | The empty-desk reference and seven seated-arrival frames |

In both replays, the board compares each arrival frame with the empty-room reference. In the hybrid image, the on-board person CNN then checks the areas that changed. The desk clips come from footage by MART PRODUCTION. [Source video](https://www.pexels.com/video/a-businesswoman-sitting-down-at-her-work-desk-8869623/)
