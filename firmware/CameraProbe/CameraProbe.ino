#include <Arduino.h>
#include <esp_camera.h>

namespace {
constexpr unsigned long kCaptureIntervalMs = 1000;
esp_err_t cameraInitResult = ESP_FAIL;
unsigned long frameNumber = 0;

camera_config_t makeCameraConfig(bool hasPsram) {
  camera_config_t config{};

  // The Sense expansion uses these ESP32-S3 GPIO numbers for its camera.
  config.pin_d0 = 15;
  config.pin_d1 = 17;
  config.pin_d2 = 18;
  config.pin_d3 = 16;
  config.pin_d4 = 14;
  config.pin_d5 = 12;
  config.pin_d6 = 11;
  config.pin_d7 = 48;
  config.pin_xclk = 10;
  config.pin_pclk = 13;
  config.pin_vsync = 38;
  config.pin_href = 47;
  config.pin_sccb_sda = 40;
  config.pin_sccb_scl = 39;
  config.pin_pwdn = -1;
  config.pin_reset = -1;
  config.xclk_freq_hz = 20000000;
  config.ledc_timer = LEDC_TIMER_0;
  config.ledc_channel = LEDC_CHANNEL_0;

  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_QVGA;
  config.jpeg_quality = 12;
  config.fb_count = 1;
  config.fb_location = hasPsram ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;

  return config;
}

// FNV-1a lets us compare payloads after a scene change using Serial alone.
uint32_t frameChecksum(const camera_fb_t& frame) {
  uint32_t checksum = 2166136261u;
  for (size_t i = 0; i < frame.len; ++i) {
    checksum ^= frame.buf[i];
    checksum *= 16777619u;
  }
  return checksum;
}
}  // namespace

void setup() {
  Serial.begin(115200);
  const bool hasPsram = psramFound();
  const camera_config_t config = makeCameraConfig(hasPsram);
  cameraInitResult = esp_camera_init(&config);
  if (cameraInitResult == ESP_OK) {
    Serial.printf("Camera ready: JPEG QVGA, buffer in %s\n", hasPsram ? "PSRAM" : "DRAM");
  }
}

void loop() {
  delay(kCaptureIntervalMs);
  if (cameraInitResult != ESP_OK) {
    Serial.printf("Camera initialization failed: %s (0x%x)\n",
                  esp_err_to_name(cameraInitResult), static_cast<unsigned>(cameraInitResult));
    return;
  }

  const unsigned long startedAtMs = millis();
  camera_fb_t* frame = esp_camera_fb_get();
  const unsigned long receivedAtMs = millis();
  const unsigned long captureMs = receivedAtMs - startedAtMs;
  if (frame == nullptr) {
    Serial.printf("No frame after %lu ms. Check that camera input is active.\n", captureMs);
    return;
  }

  const size_t width = frame->width;
  const size_t height = frame->height;
  const size_t bytes = frame->len;
  const bool valid = frame->format == PIXFORMAT_JPEG && frame->buf != nullptr &&
                     width > 0 && height > 0 && bytes > 0;
  const uint32_t checksum = valid ? frameChecksum(*frame) : 0;
  esp_camera_fb_return(frame);
  if (!valid) {
    Serial.println("Camera returned an invalid JPEG frame.");
    return;
  }

  Serial.printf("frame=%lu size=%zux%zu bytes=%zu captured_at_ms=%lu capture_ms=%lu checksum=%08lx\n",
                ++frameNumber, width, height, bytes, receivedAtMs, captureMs,
                static_cast<unsigned long>(checksum));
}
