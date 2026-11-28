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
    for (int i = 0; i < kImagePixels; ++i) {
      input->data.int8[i] = static_cast<int>(frame.pixels[i]) - 128;
    }
    const uint32_t started = micros();
    if (interpreter.Invoke() != kTfLiteOk) {
      Serial.printf("frame=%s expected=%s prediction=UNKNOWN error=inference\n", frame.label, frame.expected);
      continue;
    }
    const uint32_t elapsed = micros() - started;
    const float emptyScore = score(*output, 0);
    const float personScore = score(*output, 1);
    const char* prediction = personScore >= kMinimumScore ? "OCCUPIED" :
                            emptyScore >= kMinimumScore ? "EMPTY" : "UNKNOWN";
    Serial.printf("frame=%s expected=%s prediction=%s person=%.3f no_person=%.3f inference_ms=%.1f\n",
                  frame.label, frame.expected, prediction, personScore, emptyScore, elapsed / 1000.0);
    delay(1);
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
