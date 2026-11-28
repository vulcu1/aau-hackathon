"""Embed the upstream model and labelled image fixtures for a board-only inference run."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
from urllib.request import urlopen

from PIL import Image, ImageOps


REVISION = "3d0b4610fffffbf211d6042824d5d4c408266d93"
MODEL_URL = (
    f"https://raw.githubusercontent.com/espressif/esp-tflite-micro/{REVISION}"
    "/examples/person_detection/main/person_detect_model_data.cc"
)
SOURCE_SHA256 = "d3a286821416bc96a09ac57c1c437c127d02cb1cd8750462424348ed50bbfa3a"
IMAGE_SIZE = (96, 96)


def read_model(source):
    if source:
        data = source.read_bytes()
    else:
        with urlopen(MODEL_URL, timeout=30) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != SOURCE_SHA256:
        raise ValueError("The model source differs from the pinned upstream file.")
    model_array = re.search(rb'g_person_detect_model_data\[\]\s*=\s*\{([^}]+)\}', data)
    if model_array is None:
        raise ValueError("The upstream model array is missing.")
    model = bytes(int(value, 16) for value in re.findall(rb'0x([0-9a-fA-F]{2})', model_array[1]))
    if model[4:8] != b"TFL3":
        raise ValueError("The model does not have a TensorFlow Lite header.")
    return model


def read_views(path, *, room_tiles=False):
    with Image.open(path) as source:
        gray = ImageOps.exif_transpose(source).convert("L")
    resized = ImageOps.contain(gray, IMAGE_SIZE, Image.Resampling.LANCZOS)
    frame = Image.new("L", IMAGE_SIZE, 128)
    frame.paste(resized, ((frame.width - resized.width) // 2, (frame.height - resized.height) // 2))
    views = [frame.tobytes()]
    if room_tiles:
        side = max(1, round(min(gray.size) * 0.62))
        # For the fixed wide room shot, emphasize tables, seats, and the near edge.
        for y in (round((gray.height - side) * 0.55), gray.height - side):
            for column in range(4):
                x = round(column * (gray.width - side) / 3)
                crop = gray.crop((x, y, x + side, y + side))
                views.append(crop.resize(IMAGE_SIZE, Image.Resampling.LANCZOS).tobytes())
    return views


def video_frame(video, second):
    pixels = subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", str(second), "-i", video,
         "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
        check=True, stdout=subprocess.PIPE,
    ).stdout
    if not pixels:
        raise ValueError(f"No frame at {second}s in {video}")
    return io.BytesIO(pixels)


def write_array(header, name, values):
    header.write(f"alignas(16) constexpr uint8_t {name}[] = {{\n")
    for offset in range(0, len(values), 16):
        header.write("  " + ", ".join(f"0x{value:02x}" for value in values[offset:offset + 16]) + ",\n")
    header.write("};\n\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-source", type=Path, help="Optional local copy of the pinned upstream C++ file")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("ProbeData.h"))
    parser.add_argument("--frame", action="append", nargs=3, default=[], metavar=("LABEL", "EXPECTED", "IMAGE"),
                        help="Expected occupancy must be EMPTY or OCCUPIED")
    parser.add_argument("--video-range", action="append", nargs=5, default=[],
                        metavar=("PREFIX", "EXPECTED", "VIDEO", "FIRST_SECOND", "LAST_SECOND"),
                        help="Sample each whole second in an inclusive, labelled range using FFmpeg")
    parser.add_argument("--room-tiles", action="store_true", help="Also score eight overlapping square room crops")
    args = parser.parse_args()
    if not (args.frame or args.video_range):
        parser.error("Provide at least one --frame or --video-range.")

    inputs = [(label, expected, path, None) for label, expected, path in args.frame]
    for prefix, expected, video, first, last in args.video_range:
        if not (first.isdecimal() and last.isdecimal() and int(last) >= int(first)):
            parser.error("Video ranges must use nonnegative whole seconds in ascending order.")
        inputs.extend((f"{prefix}-{second:02d}s", expected, video, second)
                      for second in range(int(first), int(last) + 1))

    frames = []
    seen = set()
    for label, expected, path, second in inputs:
        if not re.fullmatch(r"[A-Za-z0-9_-]+", label) or label in seen:
            parser.error("Each label must be unique and contain only letters, numbers, hyphens or underscores.")
        if expected not in {"EMPTY", "OCCUPIED"}:
            parser.error("Expected occupancy must be EMPTY or OCCUPIED.")
        seen.add(label)
        image = path if second is None else video_frame(path, second)
        frames.append((label, expected, read_views(image, room_tiles=args.room_tiles)))

    model = read_model(args.model_source)
    with args.output.open("w", encoding="utf-8", newline="\n") as header:
        header.write("// Generated by prepare_probe.py. Model copyright 2019 The TensorFlow Authors.\n")
        header.write(f"// Apache-2.0 model source: {MODEL_URL}\n#pragma once\n#include <stdint.h>\n\n")
        write_array(header, "kModel", model)
        for index, (_, _, views) in enumerate(frames):
            write_array(header, f"kFrame{index}", b"".join(views))
        header.write(f"constexpr int kViewsPerFrame = {len(frames[0][2])};\n")
        header.write("struct ProbeFrame { const char* label; const char* expected; const uint8_t* pixels; };\n")
        header.write("constexpr ProbeFrame kFrames[] = {\n")
        for index, (label, expected, _) in enumerate(frames):
            header.write(f"  {{{json.dumps(label)}, {json.dumps(expected)}, kFrame{index}}},\n")
        header.write("};\n")
    print(f"Embedded {len(model)} model bytes and {len(frames)} labelled frames "
          f"with {len(frames[0][2])} views each in {args.output}")


if __name__ == "__main__":
    main()
