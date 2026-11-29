#pragma once

#include <Arduino.h>
#include <ESP_I2S.h>
#include <atomic>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>
#include <math.h>

namespace mira {

class QuietMeter {
 public:
  void toggle() {
    if (enabled_.load()) {
      enabled_.store(false);
      Serial.println("Quiet meter off.");
      return;
    }
    if (samples_ == nullptr) samples_ = xQueueCreate(1, sizeof(Reading));
    if (samples_ == nullptr ||
        (task_ == nullptr && xTaskCreate(run, "QuietMeter", 8192, this, 1, &task_) != pdPASS)) {
      Serial.println("Could not start the quiet meter.");
      return;
    }
    enabledAt_ = millis();
    enabled_.store(true);
    Serial.println("Quiet meter on. The XIAO reports a relative level from 0 to 100.");
  }

  bool enabled() const { return enabled_.load(); }

  int level() const {
    if (!enabled_.load()) return -1;
    Reading reading;
    if (xQueuePeek(samples_, &reading, 0) != pdTRUE ||
        static_cast<int32_t>(reading.at - enabledAt_) < 0 || millis() - reading.at >= 2000) return -1;
    return reading.level;
  }

 private:
  struct Reading {
    uint32_t at;
    int level;
  };

  QueueHandle_t samples_ = nullptr;
  TaskHandle_t task_ = nullptr;
  std::atomic<bool> enabled_{false};
  uint32_t enabledAt_ = 0;

  static int relativeLevel(const int16_t* pcm, size_t count) {
    int64_t sum = 0;
    uint64_t squareSum = 0;
    for (size_t i = 0; i < count; ++i) {
      const int32_t value = pcm[i];
      sum += value;
      squareSum += value * value;
    }
    const double mean = static_cast<double>(sum) / count;
    const double power = static_cast<double>(squareSum) / count - mean * mean;
    if (power <= 0) return 0;
    const double dbfs = 10.0 * log10(power / (32768.0 * 32768.0));
    return constrain(static_cast<int>(lround((dbfs + 60.0) * 2.0)), 0, 100);
  }

  static void run(void* context) {
    auto& meter = *static_cast<QuietMeter*>(context);
    I2SClass mic;
    bool ready = false;
    int smoothed = -1;
    int16_t pcm[1600];
    for (;;) {
      if (!meter.enabled_.load()) {
        if (ready) mic.end();
        ready = false;
        smoothed = -1;
        vTaskDelay(pdMS_TO_TICKS(100));
        continue;
      }
      if (!ready) {
        mic.setPinsPdmRx(42, 41);
        ready = mic.begin(I2S_MODE_PDM_RX, 16000, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO);
        if (!ready) {
          mic.end();
          meter.enabled_.store(false);
          Serial.println("Quiet meter could not initialize the PDM microphone.");
          continue;
        }
      }

      const uint32_t startedAt = millis();
      size_t bytes = 0;
      const esp_err_t result = i2s_channel_read(mic.rxChan(), pcm, sizeof(pcm), &bytes, 300);
      if (result == ESP_OK && bytes == sizeof(pcm)) {
        const int next = relativeLevel(pcm, sizeof(pcm) / sizeof(pcm[0]));
        smoothed = smoothed < 0 ? next : (7 * smoothed + next + 4) / 8;
        const Reading reading{startedAt, smoothed};
        xQueueOverwrite(meter.samples_, &reading);
      } else {
        smoothed = -1;
      }
      vTaskDelay(pdMS_TO_TICKS(10));
    }
  }
};

}  // namespace mira
