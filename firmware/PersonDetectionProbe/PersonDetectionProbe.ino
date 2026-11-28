#include <Arduino.h>
#include <Chirale_TensorFlowLite.h>
#include <esp_heap_caps.h>
#include <memory>
#include <tensorflow/lite/micro/micro_interpreter.h>
#include <tensorflow/lite/micro/micro_mutable_op_resolver.h>
#include <tensorflow/lite/schema/schema_generated.h>

#include "ProbeData.h"

namespace {
constexpr size_t kArenaBytes = 192 * 1024;
constexpr int kImageSide = 96;
constexpr int kImagePixels = kImageSide * kImageSide;
constexpr float kMinimumScore = 0.80f;
constexpr float kRoomTilePersonScore = 0.70f;

float score(const TfLiteTensor& output, int label) {
  return (output.data.int8[label] - output.params.zero_point) * output.params.scale;
}

void runProbe() {
  const auto* model = tflite::GetModel(kModel);
  if (model->version() != TFLITE_SCHEMA_VERSION) {
    Serial.println("ERROR unsupported model schema");
    return;
  }

  tflite::MicroMutableOpResolver<5> ops;
  if (ops.AddAveragePool2D() != kTfLiteOk || ops.AddConv2D() != kTfLiteOk ||
      ops.AddDepthwiseConv2D() != kTfLiteOk || ops.AddReshape() != kTfLiteOk ||
      ops.AddSoftmax() != kTfLiteOk) {
    Serial.println("ERROR model operator registration");
    return;
  }

  std::unique_ptr<uint8_t, decltype(&heap_caps_free)> arena(
      static_cast<uint8_t*>(heap_caps_aligned_alloc(16, kArenaBytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT)),
      heap_caps_free);
  if (!arena) {
    Serial.println("ERROR unable to allocate tensor arena in PSRAM");
    return;
  }

  tflite::MicroInterpreter interpreter(model, ops, arena.get(), kArenaBytes);
  if (interpreter.AllocateTensors() != kTfLiteOk) {
    Serial.println("ERROR tensor allocation");
    return;
  }

  auto* input = interpreter.input(0);
  const auto* output = interpreter.output(0);
  if (input->type != kTfLiteInt8 || input->bytes != kImagePixels || input->dims->size != 4 ||
      input->dims->data[0] != 1 || input->dims->data[1] != kImageSide ||
      input->dims->data[2] != kImageSide || input->dims->data[3] != 1 ||
      output->type != kTfLiteInt8 || output->bytes != 2 || output->params.scale <= 0) {
    Serial.println("ERROR unexpected input or output tensor");
    return;
  }

  for (const auto& frame : kFrames) {
    float fullPersonScore = -1.0f;
    float fullEmptyScore = -1.0f;
    float maxTilePersonScore = -1.0f;
    uint32_t totalMicros = 0;
    int failures = 0;
    for (int view = 0; view < kViewsPerFrame; ++view) {
      const auto* pixels = frame.pixels + view * kImagePixels;
      for (int i = 0; i < kImagePixels; ++i) {
        input->data.int8[i] = static_cast<int>(pixels[i]) - 128;
      }
      const uint32_t started = micros();
      const auto result = interpreter.Invoke();
      totalMicros += micros() - started;
      if (result != kTfLiteOk) {
        ++failures;
      } else if (view == 0) {
        fullPersonScore = score(*output, 1);
        fullEmptyScore = score(*output, 0);
      } else {
        const float tileScore = score(*output, 1);
        if (tileScore > maxTilePersonScore) maxTilePersonScore = tileScore;
      }
      delay(1);
    }
    const char* prediction = fullPersonScore >= kMinimumScore ? "OCCUPIED" :
                             fullEmptyScore >= kMinimumScore ? "EMPTY" : "UNKNOWN";
    Serial.printf("frame=%s expected=%s prediction=%s person=%.3f no_person=%.3f",
                  frame.label, frame.expected, prediction, fullPersonScore, fullEmptyScore);
    if (kViewsPerFrame > 1) {
      // No detection across these crops is insufficient evidence to free a room.
      const char* screened = fullPersonScore >= kMinimumScore || maxTilePersonScore >= kRoomTilePersonScore
                                 ? "OCCUPIED" : "UNKNOWN";
      Serial.printf(" screened=%s peak_tile=%.3f", screened, maxTilePersonScore);
    }
    Serial.printf(" inference_ms=%.1f errors=%d\n", totalMicros / 1000.0, failures);
  }
  Serial.println("Person detection probe complete.");
}
}  // namespace

void setup() {
  Serial.begin(115200);
  delay(1500);
  Serial.println("Mira XIAO person detection probe | prerecorded frames");
  runProbe();
}

void loop() { delay(1000); }
