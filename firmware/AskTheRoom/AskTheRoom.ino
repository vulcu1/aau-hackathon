#include <Arduino.h>
#include <atomic>
#include <esp_camera.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>
#include <jpeg_decoder.h>

#include "BoardLink.h"
#include "QuietMeter.h"
#include "RoomLogic.h"

using nexus::Booking;
using nexus::BookingEvent;
using nexus::BookingState;
using nexus::EmptyRoomReference;
using nexus::LumaGrid;
using nexus::Occupancy;
using nexus::StableOccupancy;

struct CameraSample {
  LumaGrid luma;
  uint32_t capturedAt;
  bool valid;
};

namespace {
constexpr uint32_t kCalibrationWindowMs = 5000;
constexpr uint32_t kCameraIntervalMs = 750;

Booking booking;
EmptyRoomReference emptyReference;
StableOccupancy cameraOccupancy;
Occupancy serialOccupancy = Occupancy::Empty;
Occupancy lastReported = Occupancy::Unknown;
mira::BoardLink boardLink;
mira::QuietMeter quietMeter;

QueueHandle_t cameraSamples = nullptr;
TaskHandle_t cameraTask = nullptr;
std::atomic<bool> cameraEnabled{false};
uint32_t cameraEnabledAt = 0;
bool calibrationPending = false;
uint32_t calibrationRequestedAt = 0;

camera_config_t cameraConfig() {
  camera_config_t config{};
  // Sense expansion camera pins, as exercised by CameraProbe.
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
  config.fb_location = psramFound() ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  return config;
}

bool decodeLuma(const camera_fb_t& frame, LumaGrid& luma) {
  if (frame.format != PIXFORMAT_JPEG || frame.width != 320 || frame.height != 240 ||
      frame.buf == nullptr || frame.len == 0) {
    return false;
  }
  static uint8_t rgb[nexus::kGridSize * 3];
  esp_jpeg_image_cfg_t input{};
  input.indata = frame.buf;
  input.indata_size = frame.len;
  input.outbuf = rgb;
  input.outbuf_size = sizeof(rgb);
  input.out_format = JPEG_IMAGE_FORMAT_RGB888;
  input.out_scale = JPEG_IMAGE_SCALE_1_8;
  esp_jpeg_image_output_t output{};
  if (esp_jpeg_decode(&input, &output) != ESP_OK ||
      output.width != nexus::kGridWidth || output.height != nexus::kGridHeight ||
      output.output_len != sizeof(rgb)) {
    return false;
  }
  for (size_t i = 0; i < nexus::kGridSize; ++i) {
    const size_t pixel = 3 * i;
    luma[i] = (77u * rgb[pixel] + 150u * rgb[pixel + 1] + 29u * rgb[pixel + 2]) >> 8;
  }
  return true;
}

// The camera driver can wait several seconds for a frame. Booking timers
// and Serial keep running in the Arduino loop while this task waits.
void cameraWorker(void*) {
  bool initialized = false;
  for (;;) {
    if (!cameraEnabled.load()) {
      vTaskDelay(pdMS_TO_TICKS(kCameraIntervalMs));
      continue;
    }
    if (!initialized) {
      const camera_config_t config = cameraConfig();
      const esp_err_t result = esp_camera_init(&config);
      if (result != ESP_OK) {
        Serial.printf("Camera initialization failed (%s). Use m for serial input.\n",
                      esp_err_to_name(result));
        vTaskDelay(pdMS_TO_TICKS(kCalibrationWindowMs));
        continue;
      }
      initialized = true;
      Serial.println("Camera ready. With an empty room in view, send b to set the reference.");
    }
    CameraSample sample{};
    camera_fb_t* frame = esp_camera_fb_get();
    if (frame != nullptr) {
      // The driver supplies the first DMA buffer's timestamp in boot time.
      sample.capturedAt = static_cast<uint32_t>(frame->timestamp.tv_sec) * 1000u +
                          static_cast<uint32_t>(frame->timestamp.tv_usec) / 1000u;
      const bool hasTimestamp = frame->timestamp.tv_sec != 0 || frame->timestamp.tv_usec != 0;
      sample.valid = hasTimestamp && decodeLuma(*frame, sample.luma);
      esp_camera_fb_return(frame);
    }
    xQueueOverwrite(cameraSamples, &sample);
    vTaskDelay(pdMS_TO_TICKS(kCameraIntervalMs));
  }
}

void enableCamera() {
  if (cameraSamples == nullptr) {
    cameraSamples = xQueueCreate(1, sizeof(CameraSample));
  }
  if (cameraSamples == nullptr) {
    Serial.println("Could not allocate the camera queue. Serial input remains active.");
    return;
  }
  cameraEnabledAt = millis();
  cameraOccupancy.reset();
  emptyReference.clear();
  calibrationPending = false;
  xQueueReset(cameraSamples);
  cameraEnabled.store(true);
  if (cameraTask == nullptr &&
      xTaskCreate(cameraWorker, "Camera", 8192, nullptr, 1, &cameraTask) != pdPASS) {
    cameraEnabled.store(false);
    Serial.println("Could not start the camera task. Serial input remains active.");
    return;
  }
  Serial.println("Camera input selected. Send b when the camera shows an empty room.");
}

void pollCamera() {
  CameraSample sample;
  const bool received = xQueueReceive(cameraSamples, &sample, 0) == pdTRUE;
  const uint32_t now = millis();
  if (calibrationPending && now - calibrationRequestedAt >= kCalibrationWindowMs) {
    calibrationPending = false;
    Serial.println("Calibration timed out. Restore the empty camera feed and send b again.");
  }
  if (!received) {
    return;
  }
  if (!sample.valid || now - sample.capturedAt >= nexus::kFreshMs ||
      static_cast<int32_t>(sample.capturedAt - cameraEnabledAt) < 0) {
    cameraOccupancy.reset();
    return;
  }
  if (calibrationPending &&
      static_cast<int32_t>(sample.capturedAt - calibrationRequestedAt) >= 0) {
    emptyReference.capture(sample.luma);
    calibrationPending = false;
    Serial.println("Empty-room reference captured. Waiting for two fresh, consistent readings.");
    return;
  }
  cameraOccupancy.observe(emptyReference.compare(sample.luma), sample.capturedAt);
}

const char* occupancyLabel(Occupancy occupancy) {
  switch (occupancy) {
    case Occupancy::Empty: return "EMPTY";
    case Occupancy::Occupied: return "OCCUPIED";
    case Occupancy::Unknown: return "UNKNOWN";
  }
  return "UNKNOWN";
}

const char* bookingLabel() {
  switch (booking.state()) {
    case BookingState::Reserved: return "RESERVED (Group 7)";
    case BookingState::Grace: return "GRACE PERIOD (Group 7)";
    case BookingState::Confirmed: return "CONFIRMED (Group 7)";
    case BookingState::Released: return "RELEASED";
    case BookingState::Claimed: return "CLAIMED (Lena)";
  }
  return "UNKNOWN";
}

Occupancy refreshBooking() {
  const bool cameraMode = cameraEnabled.load();
  if (cameraMode) {
    pollCamera();
  }
  const uint32_t now = millis();
  const Occupancy reading = cameraMode ? cameraOccupancy.value(now) : serialOccupancy;
  if (reading != lastReported) {
    Serial.printf("O.1.09 occupancy=%s\n", occupancyLabel(reading));
    lastReported = reading;
  }
  switch (booking.update(reading, now)) {
    case BookingEvent::Reminder:
      Serial.println("Possible no-show. Reminder to Group 7. Grace period is 5 seconds.");
      break;
    case BookingEvent::Confirmed:
      Serial.println("O.1.09 is occupied. Group 7 keeps the booking.");
      break;
    case BookingEvent::GraceCancelled:
      Serial.println("Occupancy is unknown. Grace cancelled. Group 7 keeps the reservation.");
      break;
    case BookingEvent::Released:
      Serial.println("O.1.09 released after an empty grace period. Lena can send c to claim.");
      break;
    case BookingEvent::None:
      break;
  }
  return reading;
}

void printHelp() {
  Serial.println("Nexus | Ask the Room | O.1.09");
  Serial.println("r reset | q query | c Lena claims | k Group 7 confirms | x Group 7 releases");
  Serial.println("m serial input | e empty | p occupied | u unknown");
  Serial.println("a camera input | b capture an empty-room reference | h help");
  Serial.println("w pair with Mira over Wi-Fi (demo broker)");
  Serial.println("s turn the quiet meter on or off | l show the current sound level");
}

void handleCommand(char command) {
  switch (command) {
    case 'r':
      booking.reset();
      cameraOccupancy.reset();
      if (!cameraEnabled.load()) {
        serialOccupancy = Occupancy::Empty;
      }
      Serial.println("Reset. O.1.09 is reserved for Group 7.");
      break;
    case 'q': {
      const Occupancy reading = refreshBooking();
      Serial.printf("Nexus O.1.09 | %s | occupancy=%s | input=%s\n",
                    bookingLabel(), occupancyLabel(reading), cameraEnabled.load() ? "CAMERA" : "SERIAL");
      break;
    }
    case 'm':
      cameraEnabled.store(false);
      serialOccupancy = Occupancy::Unknown;
      Serial.println("Serial input selected. Send e, p, or u.");
      break;
    case 'e':
    case 'p':
    case 'u':
      if (cameraEnabled.load()) {
        Serial.println("Camera input is active. Send m to use serial occupancy inputs.");
      } else {
        serialOccupancy = command == 'e' ? Occupancy::Empty :
                          command == 'p' ? Occupancy::Occupied : Occupancy::Unknown;
      }
      break;
    case 'a':
      enableCamera();
      break;
    case 'b':
      if (!cameraEnabled.load()) {
        Serial.println("Select camera input with a before setting the reference.");
        break;
      }
      emptyReference.clear();
      cameraOccupancy.reset();
      calibrationRequestedAt = millis();
      calibrationPending = true;
      Serial.println("Calibration requested. Keep the empty room in view.");
      break;
    case 'k':
      Serial.println(booking.confirm() ? "Group 7 confirmed O.1.09." :
                                        "The booking cannot be confirmed in its current state.");
      break;
    case 'x':
      Serial.println(booking.releaseByBooker() ? "Group 7 released O.1.09. A claim still requires an empty room." :
                                                "Group 7 has no active reservation to release.");
      break;
    case 'c': {
      const Occupancy reading = refreshBooking();
      if (booking.claim(reading)) {
        Serial.println("Claim confirmed. O.1.09 is booked for Lena's study session.");
      } else {
        Serial.printf("Claim refused. O.1.09 is %s and occupancy is %s.\n",
                      bookingLabel(), occupancyLabel(reading));
      }
      break;
    }
    case 'h':
      printHelp();
      break;
    case 'w':
      boardLink.begin();
      break;
    case 's':
      quietMeter.toggle();
      break;
    case 'l': {
      const int level = quietMeter.level();
      if (level < 0) Serial.println("O.1.09 quiet meter unavailable.");
      else Serial.printf("O.1.09 quiet meter=%d/100\n", level);
      break;
    }
    case '\r':
    case '\n':
    case ' ':
      break;
    default:
      Serial.println("Unknown command. Send h for help.");
  }
}
}  // namespace

void setup() {
  Serial.begin(115200);
  printHelp();
  Serial.println("Serial scenario started. O.1.09 is empty and reserved for Group 7. Send r to replay.");
}

void loop() {
  // Process an arrival or check-in before timing out the current reservation.
  if (Serial.available() > 0) {
    handleCommand(static_cast<char>(Serial.read()));
  }
  const Occupancy reading = refreshBooking();
  boardLink.poll(booking, reading, cameraEnabled.load(), quietMeter.level());
  delay(10);
}
