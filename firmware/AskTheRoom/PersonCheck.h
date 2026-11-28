#pragma once

#include <Arduino.h>
#include <Chirale_TensorFlowLite.h>
#include <esp_heap_caps.h>
#include <new>
#include <tensorflow/lite/micro/micro_interpreter.h>
#include <tensorflow/lite/micro/micro_mutable_op_resolver.h>
#include <tensorflow/lite/schema/schema_generated.h>

#include "OccupancyVision.h"
#include "PersonModel.h"

namespace mira {

// Pinned Espressif/TensorFlow person classifier (96x96 grayscale, int8).
// Only the camera task calls this class.
class PersonCheck {
 public:
  bool begin() {
    if (interpreter_ != nullptr) return true;
    if (failed_) return false;
    const tflite::Model* model = tflite::GetModel(kPersonModel);
    if (model->version() != TFLITE_SCHEMA_VERSION) return fail("unsupported model schema");
    if (ops_.AddAveragePool2D() != kTfLiteOk || ops_.AddConv2D() != kTfLiteOk ||
        ops_.AddDepthwiseConv2D() != kTfLiteOk || ops_.AddReshape() != kTfLiteOk ||
        ops_.AddSoftmax() != kTfLiteOk) return fail("operator registration");
    arena_ = static_cast<uint8_t*>(heap_caps_aligned_alloc(16, kArenaBytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT));
    if (arena_ == nullptr) return fail("no PSRAM for the tensor arena");
    interpreter_ = new (std::nothrow) tflite::MicroInterpreter(model, ops_, arena_, kArenaBytes);
    if (interpreter_ == nullptr || interpreter_->AllocateTensors() != kTfLiteOk) return fail("tensor allocation");
    const TfLiteTensor* input = interpreter_->input(0);
    const TfLiteTensor* output = interpreter_->output(0);
    if (input->type != kTfLiteInt8 || input->bytes != kSide * kSide || output->type != kTfLiteInt8 ||
        output->bytes != 2 || output->params.scale <= 0) return fail("unexpected tensors");
    Serial.println("Person CNN ready. The camera check confirms people in changed areas.");
    return true;
  }

  // Person score for the 96x96 window of a 320x240 grayscale frame, or -1 on error.
  float score(const uint8_t* gray, int x, int y) {
    if (interpreter_ == nullptr) return -1.0f;
    int8_t* input = interpreter_->input(0)->data.int8;
    for (int row = 0; row < kSide; ++row) {
      const uint8_t* source = gray + (y + row) * nexus::vision::kFrameWidth + x;
      for (int column = 0; column < kSide; ++column) input[row * kSide + column] = static_cast<int>(source[column]) - 128;
    }
    if (interpreter_->Invoke() != kTfLiteOk) return -1.0f;
    const TfLiteTensor* output = interpreter_->output(0);
    return (output->data.int8[1] - output->params.zero_point) * output->params.scale;
  }

 private:
  static constexpr int kSide = nexus::vision::kWindow;
  static constexpr size_t kArenaBytes = 192 * 1024;
  tflite::MicroMutableOpResolver<5> ops_;
  tflite::MicroInterpreter* interpreter_ = nullptr;
  uint8_t* arena_ = nullptr;
  bool failed_ = false;

  bool fail(const char* reason) {
    Serial.printf("Person CNN unavailable (%s). Camera input will report UNKNOWN for changed scenes.\n", reason);
    delete interpreter_;
    interpreter_ = nullptr;
    heap_caps_free(arena_);
    arena_ = nullptr;
    failed_ = true;
    return false;
  }
};

}  // namespace mira
