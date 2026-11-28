"""Desktop reference for the XIAO hybrid camera check (OccupancyVision.h + PersonCheck.h).

Mirrors the firmware: 320x240 JPEG -> gray (77R+150G+29B)>>8 -> 80x60 grid by 4x4 average ->
change mask against the empty-room reference -> largest region -> person CNN on up to four
96x96 windows. EMPTY needs no changed region. OCCUPIED needs a CNN person score of 0.70 or more.
Everything else is UNKNOWN.

Evaluates the wide-room clips at 4 fps. Each clip uses its own empty frame as the reference,
because the two clips use slightly different camera framing. Labels come from frame inspection:
ppl_coming is empty for 0-3.5 s and occupied from 3.75 s, ppl_leaving is occupied through
10.0 s and empty from 10.25 s.

    python -m pip install ai-edge-litert==2.1.6 flatbuffers Pillow numpy
    python firmware/PersonDetectionProbe/evaluate_hybrid.py data/ppl_coming.mp4

ppl_leaving.mp4 is no longer kept in data/ (the demo does not use it). Pass a copy of it as a second
argument to repeat the two-clip results in the probe README.
"""

import argparse
from collections import Counter
import io
from pathlib import Path
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from prepare_wide_replay import sample_jpeg  # noqa: E402

FRAME_W, FRAME_H, CELL = 320, 240, 4
GRID_W, GRID_H = FRAME_W // CELL, FRAME_H // CELL
LUMA_CHANGE = 24
MIN_REGION_CELLS = 6
MAX_CHANGED_PERCENT = 55
WINDOW, STRIDE, MAX_WINDOWS, MIN_WINDOW_CELLS = 96, 48, 4, 12
PERSON_SCORE = 0.70
SAMPLES_PER_SECOND = 4
CLIPS = {
    # name: (reference frame index, first occupied index, last occupied index) at 4 fps, 0-based
    "ppl_coming": (0, 15, None),
    "ppl_leaving": (-1, 0, 40),
}


def board_gray(jpeg_bytes):
    with Image.open(io.BytesIO(jpeg_bytes)) as image:
        rgb = np.asarray(image.convert("RGB")).astype(np.uint32)
    if rgb.shape != (FRAME_H, FRAME_W, 3):
        raise ValueError(f"Expected a 320x240 frame, got {rgb.shape}")
    return ((77 * rgb[..., 0] + 150 * rgb[..., 1] + 29 * rgb[..., 2]) >> 8).astype(np.uint8)


def grid_from_gray(gray):
    blocks = gray.reshape(GRID_H, CELL, GRID_W, CELL).astype(np.uint32).sum(axis=(1, 3))
    return ((blocks + 8) // 16).astype(np.uint8)


def analyse(reference, current):
    """Returns (changed_cells, largest_region, windows) exactly as ChangeMap::analyse."""
    raw = np.abs(current.astype(np.int16) - reference.astype(np.int16)) >= LUMA_CHANGE
    padded = np.pad(raw, 1).astype(np.uint8)
    neighbours = sum(padded[1 + dy:GRID_H + 1 + dy, 1 + dx:GRID_W + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1))
    mask = raw & (neighbours >= 3)
    grown = mask.copy()
    padded_mask = np.pad(mask, 1)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        grown |= padded_mask[1 + dy:GRID_H + 1 + dy, 1 + dx:GRID_W + 1 + dx]
    seen = np.zeros_like(grown)
    largest = 0
    for start in zip(*np.nonzero(grown)):
        if seen[start]:
            continue
        seen[start] = True
        stack, cells = [start], 0
        while stack:
            y, x = stack.pop()
            cells += int(mask[y, x])
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < GRID_H and 0 <= nx < GRID_W and grown[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        largest = max(largest, cells)
    side = WINDOW // CELL
    windows = []
    for y in range(0, FRAME_H - WINDOW + 1, STRIDE):
        for x in range(0, FRAME_W - WINDOW + 1, STRIDE):
            changed = int(mask[y // CELL:y // CELL + side, x // CELL:x // CELL + side].sum())
            if changed >= MIN_WINDOW_CELLS:
                windows.append((changed, x, y))
    windows.sort(reverse=True)  # most change, then larger x, then larger y
    return int(mask.sum()), largest, [(x, y) for _, x, y in windows[:MAX_WINDOWS]]


def decide(analysis, score):
    changed, largest, windows = analysis
    if changed * 100 > GRID_W * GRID_H * MAX_CHANGED_PERCENT:
        return "UNKNOWN", 0, -1.0
    if largest < MIN_REGION_CELLS:
        return "EMPTY", 0, -1.0
    best = -1.0
    for count, (x, y) in enumerate(windows, start=1):
        best = max(best, score(x, y))
        if best >= PERSON_SCORE:
            return "OCCUPIED", count, best
    return "UNKNOWN", len(windows), best


class PersonModel:
    def __init__(self):
        from ai_edge_litert.interpreter import Interpreter, OpResolverType
        from evaluate_edinburgh import desktop_model
        self.interpreter = Interpreter(model_content=desktop_model(),
                                       experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES)
        self.interpreter.allocate_tensors()
        self.input = self.interpreter.get_input_details()[0]
        self.output = self.interpreter.get_output_details()[0]
        self.scale, self.zero = self.output["quantization"]

    def scorer(self, gray):
        def score(x, y):
            window = gray[y:y + WINDOW, x:x + WINDOW].astype(np.int16) - 128
            self.interpreter.set_tensor(self.input["index"], window.astype(np.int8).reshape(1, WINDOW, WINDOW, 1))
            self.interpreter.invoke()
            return (int(self.interpreter.get_tensor(self.output["index"]).ravel()[1]) - self.zero) * self.scale
        return score


def clip_frames(path):
    seconds = 0.0
    frames = []
    while True:
        try:
            frames.append(sample_jpeg(path, seconds))
        except ValueError:  # FFmpeg returns no frame past the end of the clip
            if not frames:
                raise
            return frames
        seconds += 1 / SAMPLES_PER_SECOND


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clips", nargs="+", type=Path, help="ppl_coming.mp4 and/or ppl_leaving.mp4")
    parser.add_argument("--verbose", action="store_true", help="Print every frame")
    args = parser.parse_args()
    model = PersonModel()
    totals = Counter()
    for path in args.clips:
        if path.stem not in CLIPS:
            parser.error(f"Unknown clip {path.name}. Expected one of {', '.join(CLIPS)}.")
        reference_index, first_occupied, last_occupied = CLIPS[path.stem]
        grays = [board_gray(jpeg) for jpeg in clip_frames(path)]
        reference = grid_from_gray(grays[reference_index])
        last = len(grays) - 1 if last_occupied is None else last_occupied
        for index, gray in enumerate(grays):
            label = "OCCUPIED" if first_occupied <= index <= last else "EMPTY"
            analysis = analyse(reference, grid_from_gray(gray))
            result, scored, best = decide(analysis, model.scorer(gray))
            totals[(label, result)] += 1
            if args.verbose:
                print(f"{path.stem} {index / SAMPLES_PER_SECOND:5.2f}s {label:8s} changed={analysis[0]:4d} "
                      f"region={analysis[1]:4d} windows={scored} best={best:.2f} -> {result}")
    occupied = sum(v for (label, _), v in totals.items() if label == "OCCUPIED")
    empty = sum(v for (label, _), v in totals.items() if label == "EMPTY")
    print(f"Occupied confirmed: {totals[('OCCUPIED', 'OCCUPIED')]}/{occupied}, "
          f"left UNKNOWN: {totals[('OCCUPIED', 'UNKNOWN')]}, called EMPTY: {totals[('OCCUPIED', 'EMPTY')]}")
    print(f"Empty confirmed: {totals[('EMPTY', 'EMPTY')]}/{empty}, left UNKNOWN: {totals[('EMPTY', 'UNKNOWN')]}, "
          f"called OCCUPIED: {totals[('EMPTY', 'OCCUPIED')]}")


if __name__ == "__main__":
    main()
