"""Evaluate the pinned person model on labelled samples from two Edinburgh offices."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import csv
from pathlib import Path
import struct
import time
from urllib.error import URLError
from urllib.request import Request, urlopen

import flatbuffers
import numpy as np
from ai_edge_litert import schema_py_generated as schema
from ai_edge_litert.interpreter import Interpreter, OpResolverType
from scipy.io import loadmat

from prepare_probe import IMAGE_SIZE, read_model, read_views


DATASET_URL = "https://homepages.inf.ed.ac.uk/rbf/OFFICEDATA"
FRAME_COUNTS = {2: 6719, 20: 31706}
THRESHOLDS = (0.80, 0.75, 0.70, 0.65, 0.60)


def desktop_model():
    model = schema.ModelT.InitFromObj(schema.Model.GetRootAsModel(read_model(None), 0))
    for graph in model.subgraphs:
        for tensor in graph.tensors:
            quantization = tensor.quantization
            if quantization is None or quantization.scale is None or quantization.quantizedDimension < len(tensor.shape):
                continue
            if len(tensor.shape) != 1 or tensor.type != schema.TensorType.INT32:
                raise ValueError("Unexpected out-of-range model quantization axis")
            # Desktop LiteRT rejects the legacy axis on bias tensors. The XIAO uses the original model.
            quantization.quantizedDimension = 0
    builder = flatbuffers.Builder(0)
    builder.Finish(model.Pack(builder), file_identifier=b"TFL3")
    return bytes(builder.Output())


def download(request, *, interval=None, length=None):
    for attempt in range(3):
        try:
            with urlopen(request, timeout=12) as response:
                if interval and (response.status != 206 or not response.headers.get("Content-Range", "").startswith(f"bytes {interval}/")):
                    raise ValueError(f"Server did not return the requested byte range: {interval}")
                return response.read(length)
        except (URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def labelled_samples(day, cache):
    label_file = cache / f"day{day:02d}.mat"
    if not label_file.exists():
        label_file.write_bytes(download(f"{DATASET_URL}/GT/day{day:02d}.mat"))
    labels = np.stack(loadmat(label_file, simplify_cells=True)["labels"])
    if labels.shape != (FRAME_COUNTS[day], 3, 5):
        raise ValueError(f"Unexpected label shape for day {day}: {labels.shape}")
    activities = labels[:, :, 4]
    count = np.count_nonzero(activities, axis=1)
    primary = activities.max(axis=1)
    groups = {
        "empty": (count == 0, 8),
        "seated": ((count == 1) & (primary == 2), 8),
        "standing": ((count == 1) & (primary == 1), 4),
    }
    for category, (matches, limit) in groups.items():
        indices = np.flatnonzero(matches)
        if indices.size < limit:
            raise ValueError(f"Day {day} has {indices.size} frames for {category}, expected at least {limit}")
        # Take evenly spaced points among frames with the requested label.
        for position in np.linspace(0, indices.size - 1, limit + 2, dtype=int)[1:-1]:
            yield day, category, int(indices[position])


def read_range(url, start, length):
    interval = f"{start}-{start + length - 1}"
    request = Request(url, headers={"Range": f"bytes={interval}"})
    data = download(request, interval=interval, length=length)
    if len(data) != length:
        raise ValueError(f"Incomplete AVI byte range: {interval}")
    return data


def jpeg_locations(url, expected_count):
    # The AVI files publish OpenDML indexes, including separate indexes past 2 GB.
    # Use their exact frame offsets so labels line up without downloading gigabytes.
    header = read_range(url, 0, 4096)
    index_offset = header.index(b"indx")
    entry_size, subtype, kind, count, stream = struct.unpack_from("<HBBI4s", header, index_offset + 8)
    if (entry_size, subtype, kind, stream) != (4, 0, 0, b"00dc"):
        raise ValueError("Unexpected AVI superindex format")
    locations = []
    for entry in range(count):
        offset, size, duration = struct.unpack_from("<QII", header, index_offset + 32 + 16 * entry)
        index = read_range(url, offset, size)
        words, subtype, kind, frames, stream, base, _ = struct.unpack_from("<HBBI4sQI", index, 8)
        if index[:4] != b"ix00" or (words, subtype, kind, frames, stream) != (2, 0, 1, duration, b"00dc"):
            raise ValueError("Unexpected AVI frame index format")
        for frame in range(frames):
            relative, flags_and_size = struct.unpack_from("<II", index, 32 + 8 * frame)
            locations.append((base + relative, flags_and_size & 0x7fffffff))
    if len(locations) != expected_count:
        raise ValueError(f"Video has {len(locations)} indexed frames, expected {expected_count}")
    return locations


def sample_path(sample, cache):
    day, _, index = sample
    return cache / f"day-{day:02d}-frame-{index:05d}.jpg"


def load_sample(sample, cache, videos):
    day, _, index = sample
    path = sample_path(sample, cache)
    if not path.exists():
        url, locations = videos[day]
        jpeg = read_range(url, *locations[index])
        if not jpeg.startswith(b"\xff\xd8"):
            raise ValueError(f"AVI frame {index} on day {day} does not start with a JPEG marker")
        path.write_bytes(jpeg)
    return read_views(path, room_tiles=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Local scratch folder for images and scores")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)

    interpreter = Interpreter(model_content=desktop_model(),
                              experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES)
    interpreter.allocate_tensors()
    model_input, model_output = interpreter.get_input_details()[0], interpreter.get_output_details()[0]
    scale, zero = model_output["quantization"]
    samples = [sample for day in FRAME_COUNTS for sample in labelled_samples(day, args.cache)]
    videos = {}
    missing_days = {sample[0] for sample in samples if not sample_path(sample, args.cache).exists()}
    for day in sorted(missing_days):
        url = f"{DATASET_URL}/AVI/day_{day}.avi"
        videos[day] = (url, jpeg_locations(url, FRAME_COUNTS[day]))
    scores = []
    with ThreadPoolExecutor(max_workers=2) as workers:
        prepared = workers.map(lambda sample: load_sample(sample, args.cache, videos), samples)
        for (day, label, frame), views in zip(samples, prepared):
            predictions = []
            for view in views:
                pixels = np.frombuffer(view, dtype=np.uint8).reshape((1, *IMAGE_SIZE, 1))
                interpreter.set_tensor(model_input["index"], (pixels.astype(np.int16) - 128).astype(np.int8))
                interpreter.invoke()
                predictions.append((int(interpreter.get_tensor(model_output["index"]).ravel()[1]) - zero) * scale)
            scores.append((day, label, frame, predictions[0], max(predictions[1:])))

    with (args.cache / "scores.csv").open("w", newline="", encoding="utf-8") as output:
        writer = csv.writer(output)
        writer.writerow(("day", "label", "zero_based_frame", "full_person_score", "peak_crop_person_score"))
        writer.writerows(scores)
    for day in FRAME_COUNTS:
        selected = [score for score in scores if score[0] == day]
        totals = Counter(label for _, label, *_ in selected)
        for threshold in THRESHOLDS:
            detections = Counter(label for _, label, _, full, tile in selected if full >= 0.80 or tile >= threshold)
            false_alarms = f"empty_false_alarms={detections['empty']}/{totals['empty']}"
            occupied = " ".join(f"{label}_detected={detections[label]}/{totals[label]}" for label in ("seated", "standing"))
            print(f"day {day:02d} crop cutoff {threshold:.2f} {false_alarms} {occupied}")


if __name__ == "__main__":
    main()
