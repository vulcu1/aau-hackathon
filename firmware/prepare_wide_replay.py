"""Build a standalone AskTheRoom sketch from the fixed wide-angle arrival clip."""

import argparse
import io
from pathlib import Path
import shutil
import subprocess
import zipfile

from PIL import Image, ImageOps

from prepare_person_model import write_person_model


SKETCH = Path(__file__).with_name("AskTheRoom")
# XIAO ESP32S3 Sense with the ILI9341 door sign wired (see DoorDisplay.h).
VELXIO_DIAGRAM = Path(__file__).with_name("velxio") / "diagram.json"
FRAME_SIZE = (320, 240)
ARRIVAL_START_SECONDS = 3.75
SAMPLE_INTERVAL_SECONDS = 0.75  # Matches kCameraIntervalMs in AskTheRoom.ino.
ARRIVAL_FRAME_COUNT = 7


def sample_jpeg(clip, seconds):
    image = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", str(seconds), "-i", str(clip), "-frames:v", "1",
         "-f", "image2pipe", "-c:v", "png", "-"],
        check=True, stdout=subprocess.PIPE, timeout=30,
    ).stdout
    if not image:
        raise ValueError(f"No frame at {seconds}s in {clip}")
    with Image.open(io.BytesIO(image)) as source:
        frame = ImageOps.contain(source.convert("RGB"), FRAME_SIZE, Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", FRAME_SIZE)
    canvas.paste(frame, ((canvas.width - frame.width) // 2, (canvas.height - frame.height) // 2))
    output = io.BytesIO()
    canvas.save(output, format="JPEG", quality=85)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip", type=Path, help="Wide-angle arrival video")
    parser.add_argument("output", type=Path, help="Directory in which to create an isolated AskTheRoom sketch")
    parser.add_argument("--no-person-cnn", action="store_true",
                        help="Build the luma-only rule instead of change detection + person CNN")
    parser.add_argument("--model-source", type=Path, help="Optional local copy of the pinned upstream model file")
    args = parser.parse_args()
    destination = args.output.resolve() / "AskTheRoom"
    if destination == SKETCH.resolve():
        parser.error("Choose an output directory outside the original firmware sketch.")

    times = [ARRIVAL_START_SECONDS + index * SAMPLE_INTERVAL_SECONDS for index in range(ARRIVAL_FRAME_COUNT)]
    snapshots = [("kEmptyFrame", sample_jpeg(args.clip, 0))]
    snapshots.extend((f"kArrivalFrame{index}", sample_jpeg(args.clip, seconds))
                     for index, seconds in enumerate(times))

    destination.mkdir(parents=True, exist_ok=True)
    for name in ("RoomLogic.h", "BoardLink.h", "QuietMeter.h", "OccupancyVision.h", "PersonCheck.h", "DoorSign.h", "DoorDisplay.h"):
        shutil.copyfile(SKETCH / name, destination / name)
    if args.no_person_cnn:
        (destination / "PersonModel.h").unlink(missing_ok=True)
    else:
        write_person_model(destination, args.model_source)
    sketch = (SKETCH / "AskTheRoom.ino").read_text(encoding="utf-8")
    (destination / "AskTheRoom.ino").write_text("#define MIRA_AUTO_REPLAY\n" + sketch, encoding="utf-8")
    with (destination / "ReplayFrames.h").open("w", encoding="utf-8", newline="\n") as header:
        header.write("#pragma once\n#include <stdint.h>\n\n")
        for name, jpeg in snapshots:
            # const keeps the JPEGs in flash. The sketch casts for the decoder, which only reads them.
            header.write(f"static const uint8_t {name}[] = {{\n")
            for offset in range(0, len(jpeg), 16):
                header.write("  " + ", ".join(f"0x{value:02x}" for value in jpeg[offset:offset + 16]) + ",\n")
            header.write("};\n\n")
    # A Velxio project (File > Open project): the board, the wired door sign and the sources.
    project = destination.parent / "AskTheRoom-velxio.zip"
    with zipfile.ZipFile(project, "w", zipfile.ZIP_DEFLATED) as bundle:
        bundle.write(VELXIO_DIAGRAM, "diagram.json")
        bundle.write(destination / "AskTheRoom.ino", "sketch.ino")
        for header in sorted(destination.glob("*.h")):
            bundle.write(header, header.name)
    detector = "luma-only rule" if args.no_person_cnn else "change detection + person CNN"
    print(f"Generated {destination} ({detector}) with the empty frame and arrival samples at {times} seconds.")
    print(f"Velxio project with the wired door sign: {project}")


if __name__ == "__main__":
    main()
