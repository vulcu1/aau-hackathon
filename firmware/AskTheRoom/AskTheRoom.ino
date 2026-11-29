#include <Arduino.h>
#include <atomic>
#include <esp_camera.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>
#include <jpeg_decoder.h>

#include "BoardLink.h"
#include "QuietMeter.h"
#include "DoorButtons.h"
#ifndef MIRA_NO_DOOR_DISPLAY
#include "DoorDisplay.h"
#endif
#include "RoomLogic.h"

#if __has_include("ReplayFrames.h")
#include "ReplayFrames.h"
#define MIRA_CAMERA_REPLAY
#endif

// Generate PersonModel.h with firmware/prepare_person_model.py to enable the hybrid
// camera check: change detection finds where the scene changed and the person CNN
// confirms people there. Without it, camera input uses the luma-only rule.
#if __has_include("PersonModel.h")
#include <esp_heap_caps.h>
#include <freertos/semphr.h>
#include "OccupancyVision.h"
#include "PersonCheck.h"
#define MIRA_PERSON_CNN
#endif

#if defined(MIRA_AUTO_REPLAY) && !defined(MIRA_CAMERA_REPLAY)
#error MIRA_AUTO_REPLAY requires ReplayFrames.h
#endif

using nexus::Booking;
using nexus::BookingEvent;
using nexus::BookingState;
using nexus::EmptyRoomReference;
using nexus::LumaGrid;
using nexus::Occupancy;
using nexus::StableOccupancy;

enum class RoomInput { Serial, Camera, Replay };

struct CameraSample {
#ifdef MIRA_PERSON_CNN
  nexus::vision::Grid grid;
  Occupancy reading;           // Hybrid result against referenceRevision.
  unsigned referenceRevision;
  int changedCells;
  int largestRegion;
  int windowsScored;
  float bestScore;
  uint32_t analysisMs;         // Change map and CNN.
  uint32_t readyAfterMs;       // From capture to result, including decode. Must stay under kCameraFreshMs.
#else
  LumaGrid luma;
#endif
  uint32_t capturedAt;
  unsigned inputRevision;
  bool valid;
};

namespace {
constexpr uint32_t kCalibrationWindowMs = 5000;
constexpr uint32_t kCameraIntervalMs = 750;

Booking booking;
EmptyRoomReference emptyReference;
EmptyRoomReference calibrationFrame;
uint32_t calibrationFrameAt = 0;
#if __has_include("PersonModel.h")
nexus::StableOccupancyFor<nexus::vision::kResultFreshMs> cameraOccupancy;
constexpr uint32_t kCameraFreshMs = nexus::vision::kResultFreshMs;
#else
StableOccupancy cameraOccupancy;
constexpr uint32_t kCameraFreshMs = nexus::kFreshMs;
#endif
Occupancy serialOccupancy = Occupancy::Empty;
Occupancy lastReported = Occupancy::Unknown;
mira::BoardLink boardLink;
mira::QuietMeter quietMeter;
mira::DoorButtons doorButtons;
#ifndef MIRA_NO_DOOR_DISPLAY
mira::DoorDisplay doorDisplay;
#endif

void doorNotice(const char* text) {
#ifndef MIRA_NO_DOOR_DISPLAY
  doorDisplay.notice(text);
#else
  (void)text;
#endif
}

// Group 7 checks in (Serial k or the green door button). Same rule either way.
bool bookerConfirms() {
  const bool confirmed = booking.confirm();
  Serial.println(confirmed ? "Group 7 confirmed O.1.09." : "The booking cannot be confirmed in its current state.");
  return confirmed;
}

// Group 7 releases the room (Serial x or the red door button).
bool bookerReleases() {
  const bool released = booking.releaseByBooker();
  Serial.println(released ? "Group 7 released O.1.09. A claim still requires an empty room." :
                            "Group 7 has no active reservation to release.");
  return released;
}

void pollDoorButtons() {
  switch (doorButtons.poll()) {
    case mira::DoorButton::CheckIn:
      Serial.println("Door button: Check in");
      doorNotice(bookerConfirms() ? "Checked in" : "Nothing to check in");
      break;
    case mira::DoorButton::Done:
      Serial.println("Door button: Done");
      doorNotice(bookerReleases() ? "Room released" : "Nothing to release");
      break;
    case mira::DoorButton::None:
      break;
  }
}

QueueHandle_t cameraSamples = nullptr;
TaskHandle_t cameraTask = nullptr;
std::atomic<RoomInput> roomInput{RoomInput::Serial};
std::atomic<unsigned> inputRevision{0};
uint32_t cameraEnabledAt = 0;
bool calibrationPending = false;
uint32_t calibrationRequestedAt = 0;
#ifdef MIRA_CAMERA_REPLAY
std::atomic<uint32_t> arrivalStartedAt{0};
#endif

#ifdef MIRA_PERSON_CNN
constexpr uint32_t kCameraTaskStack = 16384;
mira::PersonCheck personCheck;
// Camera task: decoded frame, its own change map and a copy of the reference.
uint8_t* rgbFrame = nullptr;
uint8_t* grayFrame = nullptr;
nexus::vision::ChangeMap cameraChangeMap;
nexus::vision::Grid taskReference;
unsigned taskReferenceRevision = 0;
// Shared between the loop (writer) and the camera task (reader).
SemaphoreHandle_t referenceLock = nullptr;
nexus::vision::Grid sharedReference;
bool sharedReferenceReady = false;
unsigned sharedReferenceRevision = 0;
// Loop only.
nexus::vision::ChangeMap calibrationMap;
nexus::vision::Grid calibrationGrid;
bool calibrationGridReady = false;
bool loopReferenceReady = false;
unsigned loopReferenceRevision = 0;
Occupancy lastCameraCheck = Occupancy::Unknown;
bool cameraCheckReported = false;
bool staleReported = false;
#else
constexpr uint32_t kCameraTaskStack = 8192;
#endif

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

#ifdef MIRA_PERSON_CNN
uint8_t* allocateFrame(size_t bytes) {
  void* buffer = heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  if (buffer == nullptr) buffer = heap_caps_malloc(bytes, MALLOC_CAP_8BIT);
  return static_cast<uint8_t*>(buffer);
}

// Full-resolution decode: the CNN looks at 96x96 pixel windows of the 320x240 frame.
bool decodeGray(const camera_fb_t& frame, CameraSample& sample) {
  using namespace nexus::vision;
  if (frame.format != PIXFORMAT_JPEG || frame.width != kFrameWidth || frame.height != kFrameHeight ||
      frame.buf == nullptr || frame.len == 0) {
    return false;
  }
  constexpr size_t kPixels = kFrameWidth * kFrameHeight;
  if (rgbFrame == nullptr) rgbFrame = allocateFrame(kPixels * 3);
  if (grayFrame == nullptr) grayFrame = allocateFrame(kPixels);
  if (rgbFrame == nullptr || grayFrame == nullptr) return false;
  esp_jpeg_image_cfg_t input{};
  input.indata = frame.buf;
  input.indata_size = frame.len;
  input.outbuf = rgbFrame;
  input.outbuf_size = kPixels * 3;
  input.out_format = JPEG_IMAGE_FORMAT_RGB888;
  input.out_scale = JPEG_IMAGE_SCALE_0;
  esp_jpeg_image_output_t output{};
  if (esp_jpeg_decode(&input, &output) != ESP_OK || output.width != kFrameWidth ||
      output.height != kFrameHeight || output.output_len != kPixels * 3) {
    return false;
  }
  for (size_t i = 0; i < kPixels; ++i) {
    const uint8_t* pixel = rgbFrame + 3 * i;
    grayFrame[i] = (77u * pixel[0] + 150u * pixel[1] + 29u * pixel[2]) >> 8;
  }
  gridFromGray(grayFrame, sample.grid);
  return true;
}

// Runs in the camera task after a successful decode.
void analyseSample(CameraSample& sample) {
  using namespace nexus::vision;
  sample.reading = Occupancy::Unknown;
  sample.windowsScored = 0;
  sample.bestScore = -1.0f;
  sample.analysisMs = 0;
  xSemaphoreTake(referenceLock, portMAX_DELAY);
  const bool ready = sharedReferenceReady;
  sample.referenceRevision = sharedReferenceRevision;
  if (ready && taskReferenceRevision != sharedReferenceRevision) {
    memcpy(taskReference, sharedReference, sizeof(taskReference));
    taskReferenceRevision = sharedReferenceRevision;
  }
  xSemaphoreGive(referenceLock);
  if (!ready) return;
  const uint32_t started = millis();
  Analysis analysis;
  cameraChangeMap.analyse(taskReference, sample.grid, analysis);
  const Decision decision = decide(analysis, [](int x, int y) { return personCheck.score(grayFrame, x, y); });
  sample.reading = decision.occupancy;
  sample.changedCells = analysis.changedCells;
  sample.largestRegion = analysis.largestRegion;
  sample.windowsScored = decision.windowsScored;
  sample.bestScore = decision.bestScore;
  sample.analysisMs = millis() - started;
  sample.readyAfterMs = millis() - sample.capturedAt;
}

// Loop only. Publishes a new reference, or clears it, for the camera task.
void publishReference(const nexus::vision::Grid* grid) {
  xSemaphoreTake(referenceLock, portMAX_DELAY);
  if (grid != nullptr) memcpy(sharedReference, *grid, sizeof(sharedReference));
  sharedReferenceReady = grid != nullptr;
  loopReferenceRevision = ++sharedReferenceRevision;
  xSemaphoreGive(referenceLock);
  loopReferenceReady = grid != nullptr;
  cameraCheckReported = false;
}

bool referenceReady() { return loopReferenceReady; }
void clearReference() { publishReference(nullptr); }
void clearCalibrationFrame() { calibrationGridReady = false; }
#else
bool referenceReady() { return emptyReference.ready(); }
void clearReference() { emptyReference.clear(); }
void clearCalibrationFrame() { calibrationFrame.clear(); }
#endif

// Decodes a JPEG frame into the sample. Analysis runs separately in the camera task.
bool decodeSample(const camera_fb_t& frame, CameraSample& sample) {
#ifdef MIRA_PERSON_CNN
  return decodeGray(frame, sample);
#else
  return decodeLuma(frame, sample.luma);
#endif
}

void analyseIfDecoded(CameraSample& sample) {
#ifdef MIRA_PERSON_CNN
  if (sample.valid) analyseSample(sample);
#else
  (void)sample;
#endif
}

void paceCamera(uint32_t startedAt) {
#ifdef MIRA_PERSON_CNN
  // Inference already took part of the interval.
  const uint32_t elapsed = millis() - startedAt;
  vTaskDelay(pdMS_TO_TICKS(elapsed >= kCameraIntervalMs ? 10 : kCameraIntervalMs - elapsed));
#else
  (void)startedAt;
  vTaskDelay(pdMS_TO_TICKS(kCameraIntervalMs));
#endif
}

#ifdef MIRA_CAMERA_REPLAY
void sampleReplay(CameraSample& sample) {
  // Works with const (flash) or mutable frame arrays. The decoder only reads its input.
  const struct Frame { const uint8_t* bytes; size_t length; } arrival[] = {
    {kArrivalFrame0, sizeof(kArrivalFrame0)}, {kArrivalFrame1, sizeof(kArrivalFrame1)},
    {kArrivalFrame2, sizeof(kArrivalFrame2)}, {kArrivalFrame3, sizeof(kArrivalFrame3)},
    {kArrivalFrame4, sizeof(kArrivalFrame4)}, {kArrivalFrame5, sizeof(kArrivalFrame5)},
    {kArrivalFrame6, sizeof(kArrivalFrame6)},
  };
  const uint32_t arrivalAt = arrivalStartedAt.load();
  sample.capturedAt = millis();
  const size_t index = (sample.capturedAt - arrivalAt) / kCameraIntervalMs;
  constexpr size_t last = sizeof(arrival) / sizeof(arrival[0]) - 1;
  const Frame selected = arrivalAt == 0 ? Frame{kEmptyFrame, sizeof(kEmptyFrame)} :
                                        arrival[index < last ? index : last];
  camera_fb_t frame{};
  frame.buf = const_cast<uint8_t*>(selected.bytes);
  frame.len = selected.length;
  frame.width = 320;
  frame.height = 240;
  frame.format = PIXFORMAT_JPEG;
  sample.valid = decodeSample(frame, sample);
}
#endif

// The camera driver can wait several seconds for a frame. Booking timers
// and Serial keep running in the Arduino loop while this task waits.
void cameraWorker(void*) {
  bool initialized = false;
#ifdef MIRA_PERSON_CNN
  personCheck.begin();
#endif
  for (;;) {
    // Static: with the 80x60 grid the sample is too large for the task stack.
    static CameraSample sample;
    sample = CameraSample{};
    const uint32_t startedAt = millis();
    sample.inputRevision = inputRevision.load();
    const RoomInput input = roomInput.load();
    if (input == RoomInput::Serial) {
      vTaskDelay(pdMS_TO_TICKS(kCameraIntervalMs));
      continue;
    }
#ifdef MIRA_CAMERA_REPLAY
    if (input == RoomInput::Replay) {
      sampleReplay(sample);
      analyseIfDecoded(sample);
      xQueueOverwrite(cameraSamples, &sample);
      paceCamera(startedAt);
      continue;
    }
#endif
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
    camera_fb_t* frame = esp_camera_fb_get();
    if (frame != nullptr) {
      // The driver supplies the first DMA buffer's timestamp in boot time.
      sample.capturedAt = static_cast<uint32_t>(frame->timestamp.tv_sec) * 1000u +
                          static_cast<uint32_t>(frame->timestamp.tv_usec) / 1000u;
      const bool hasTimestamp = frame->timestamp.tv_sec != 0 || frame->timestamp.tv_usec != 0;
      sample.valid = hasTimestamp && decodeSample(*frame, sample);
      esp_camera_fb_return(frame);
      analyseIfDecoded(sample);
    }
    xQueueOverwrite(cameraSamples, &sample);
    paceCamera(startedAt);
  }
}

void enableCamera(RoomInput input) {
  if (cameraSamples == nullptr) {
    cameraSamples = xQueueCreate(1, sizeof(CameraSample));
  }
#ifdef MIRA_PERSON_CNN
  if (referenceLock == nullptr) referenceLock = xSemaphoreCreateMutex();
  if (referenceLock == nullptr) {
    Serial.println("Could not allocate the reference lock. Serial input remains active.");
    return;
  }
#endif
  if (cameraSamples == nullptr) {
    Serial.println("Could not allocate the camera queue. Serial input remains active.");
    return;
  }
  cameraEnabledAt = millis();
  cameraOccupancy.reset();
  clearReference();
  calibrationPending = false;
  xQueueReset(cameraSamples);
  roomInput.store(input);
  ++inputRevision;
  if (cameraTask == nullptr &&
      xTaskCreate(cameraWorker, "Camera", kCameraTaskStack, nullptr, 1, &cameraTask) != pdPASS) {
    roomInput.store(RoomInput::Serial);
    Serial.println("Could not start the camera task. Serial input remains active.");
    return;
  }
  Serial.println("Camera input selected. Send b with an empty room in view.");
}

#ifdef MIRA_PERSON_CNN
void reportCameraCheck(const CameraSample& sample) {
  if (cameraCheckReported && sample.reading == lastCameraCheck) return;
  cameraCheckReported = true;
  lastCameraCheck = sample.reading;
  const unsigned ready = static_cast<unsigned>(sample.readyAfterMs);
  if (sample.reading == Occupancy::Empty) {
    Serial.printf("Camera check: EMPTY | no changed region against the empty-room reference | ready in %u ms\n", ready);
  } else if (sample.reading == Occupancy::Occupied) {
    Serial.printf("Camera check: OCCUPIED | person CNN score %.2f | %d window(s), %u ms | ready in %u ms\n",
                  sample.bestScore, sample.windowsScored, static_cast<unsigned>(sample.analysisMs), ready);
  } else if (sample.windowsScored > 0) {
    Serial.printf("Camera check: UNKNOWN | changed region of %d cells, best person score %.2f | ready in %u ms\n",
                  sample.largestRegion, sample.bestScore, ready);
  } else {
    Serial.printf("Camera check: UNKNOWN | %d of %d cells changed | ready in %u ms\n",
                  sample.changedCells, nexus::vision::kGridCells, ready);
  }
}

void pollCamera() {
  static CameraSample sample;
  const bool received = xQueueReceive(cameraSamples, &sample, 0) == pdTRUE;
  const uint32_t now = millis();
  if (calibrationPending && now - calibrationRequestedAt >= kCalibrationWindowMs) {
    calibrationPending = false;
    Serial.println("Calibration timed out. Restore the empty camera feed and send b again.");
  }
  if (!received || sample.inputRevision != inputRevision.load()) {
    return;
  }
  if (!sample.valid || now - sample.capturedAt >= kCameraFreshMs ||
      static_cast<int32_t>(sample.capturedAt - cameraEnabledAt) < 0) {
    if (sample.valid && now - sample.capturedAt >= kCameraFreshMs && !staleReported) {
      Serial.printf("Camera check: result arrived %u ms after capture, over the %u ms limit. Treated as UNKNOWN.\n",
                    static_cast<unsigned>(now - sample.capturedAt), static_cast<unsigned>(kCameraFreshMs));
      staleReported = true;
      cameraCheckReported = false;
    }
    cameraOccupancy.reset();
    clearCalibrationFrame();
    return;
  }
  staleReported = false;
  if (calibrationPending) {
    if (static_cast<int32_t>(sample.capturedAt - calibrationRequestedAt) < 0) return;
    if (sample.capturedAt == calibrationFrameAt && calibrationGridReady) return;
    if (calibrationGridReady && sample.capturedAt - calibrationFrameAt < kCameraFreshMs &&
        nexus::vision::framesAgree(calibrationMap, calibrationGrid, sample.grid)) {
      publishReference(&sample.grid);
      calibrationPending = false;
      Serial.println("Empty-room reference captured. Waiting for two fresh, consistent readings.");
    } else {
      memcpy(calibrationGrid, sample.grid, sizeof(calibrationGrid));
      calibrationGridReady = true;
      calibrationFrameAt = sample.capturedAt;
    }
    return;
  }
  // A result computed against an older or missing reference is not evidence.
  if (!loopReferenceReady || sample.referenceRevision != loopReferenceRevision) {
    cameraOccupancy.reset();
    return;
  }
  reportCameraCheck(sample);
  cameraOccupancy.observe(sample.reading, sample.capturedAt);
}
#else
void pollCamera() {
  static CameraSample sample;
  const bool received = xQueueReceive(cameraSamples, &sample, 0) == pdTRUE;
  const uint32_t now = millis();
  if (calibrationPending && now - calibrationRequestedAt >= kCalibrationWindowMs) {
    calibrationPending = false;
    Serial.println("Calibration timed out. Restore the empty camera feed and send b again.");
  }
  if (!received) {
    return;
  }
  if (sample.inputRevision != inputRevision.load()) {
    return;
  }
  if (!sample.valid || now - sample.capturedAt >= nexus::kFreshMs ||
      static_cast<int32_t>(sample.capturedAt - cameraEnabledAt) < 0) {
    cameraOccupancy.reset();
    calibrationFrame.clear();
    return;
  }
  if (calibrationPending) {
    if (static_cast<int32_t>(sample.capturedAt - calibrationRequestedAt) < 0) return;
    if (sample.capturedAt == calibrationFrameAt && calibrationFrame.ready()) return;
    if (sample.capturedAt - calibrationFrameAt < nexus::kFreshMs &&
        calibrationFrame.compare(sample.luma) == Occupancy::Empty) {
      emptyReference.capture(sample.luma);
      calibrationPending = false;
      Serial.println("Empty-room reference captured. Waiting for two fresh, consistent readings.");
    } else {
      calibrationFrame.capture(sample.luma);
      calibrationFrameAt = sample.capturedAt;
    }
    return;
  }
  cameraOccupancy.observe(emptyReference.compare(sample.luma), sample.capturedAt);
}
#endif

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
  const bool cameraMode = roomInput.load() != RoomInput::Serial;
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

const char* inputLabel(RoomInput input) {
  if (input == RoomInput::Replay) return "replay";
  return input == RoomInput::Camera ? "camera" : "serial";
}

void printHelp() {
  Serial.println("Nexus | Ask the Room | O.1.09");
  Serial.println("r reset | q query | c Lena claims | k Group 7 confirms | x Group 7 releases");
  Serial.println("m serial input | e empty | p occupied | u unknown");
  Serial.println("a camera input | b capture an empty-room reference | h help");
  Serial.println("w pair with Mira over Wi-Fi (demo broker)");
  Serial.println("s turn the quiet meter on or off | l show the current sound level");
  Serial.println("Door buttons: Check in (D0, like k) | Done (D7, like x)");
#ifdef MIRA_CAMERA_REPLAY
  Serial.println("1 prerecorded empty scene | 2 start prerecorded arrival");
#endif
#ifdef MIRA_PERSON_CNN
  Serial.println("Camera occupancy: change detection + on-board person CNN");
#endif
}

void handleCommand(char command) {
  switch (command) {
    case 'r':
      booking.reset();
      cameraOccupancy.reset();
      if (roomInput.load() == RoomInput::Serial) {
        serialOccupancy = Occupancy::Empty;
      }
      Serial.println("Reset. O.1.09 is reserved for Group 7.");
      break;
    case 'q': {
      const Occupancy reading = refreshBooking();
      Serial.printf("Nexus O.1.09 | %s | occupancy=%s | input=%s\n",
                    bookingLabel(), occupancyLabel(reading), inputLabel(roomInput.load()));
      break;
    }
    case 'm':
      roomInput.store(RoomInput::Serial);
      ++inputRevision;
      serialOccupancy = Occupancy::Unknown;
      Serial.println("Serial input selected. Send e, p, or u.");
      break;
    case 'e':
    case 'p':
    case 'u':
      if (roomInput.load() != RoomInput::Serial) {
        Serial.println("Camera input is active. Send m to use serial occupancy inputs.");
      } else {
        serialOccupancy = command == 'e' ? Occupancy::Empty :
                          command == 'p' ? Occupancy::Occupied : Occupancy::Unknown;
      }
      break;
    case 'a':
      enableCamera(RoomInput::Camera);
      break;
#ifdef MIRA_CAMERA_REPLAY
    case '1':
      arrivalStartedAt.store(0);
      if (roomInput.load() != RoomInput::Replay) enableCamera(RoomInput::Replay);
      ++inputRevision;
      cameraOccupancy.reset();
      Serial.println("Prerecorded empty scene selected.");
      break;
    case '2':
      if (roomInput.load() != RoomInput::Replay || !referenceReady()) {
        Serial.println("Select and calibrate the empty prerecorded scene with 1b first.");
        break;
      }
      arrivalStartedAt.store(millis());
      ++inputRevision;
      cameraOccupancy.reset();
      Serial.println("Prerecorded arrival started.");
      break;
#endif
    case 'b':
      if (roomInput.load() == RoomInput::Serial) {
        Serial.println("Select a camera input before setting the reference.");
        break;
      }
#ifdef MIRA_CAMERA_REPLAY
      if (roomInput.load() == RoomInput::Replay && arrivalStartedAt.load() != 0) {
        Serial.println("Select the empty scene with 1 before calibrating.");
        break;
      }
#endif
      clearReference();
      clearCalibrationFrame();
      cameraOccupancy.reset();
      calibrationRequestedAt = millis();
      calibrationPending = true;
      Serial.println("Calibration requested. Keep the empty room in view.");
      break;
    case 'k':
      bookerConfirms();
      break;
    case 'x':
      bookerReleases();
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

#ifdef MIRA_AUTO_REPLAY
// Run the two presentation scenarios using the same inputs and claim path as Serial.
void runAutomaticReplay(Occupancy reading) {
  enum class Stage { Start, NoShow, ShowClaim, ArrivalGrace, Arrival, Buttons, Done };
  static Stage stage = Stage::Start;
  static uint32_t stageAt = millis();
  const uint32_t now = millis();
  if (stage == Stage::Done) return;
  if (now - stageAt >= 35000) {
    Serial.println("Automatic replay stopped: expected camera or booking state did not arrive.");
    stage = Stage::Done;
    return;
  }
  switch (stage) {
    case Stage::Start:
      if (now - stageAt < 2000) return;
      Serial.println("Demo 1 of 2: An empty reserved room. Prerecorded camera input.");
      handleCommand('1');
      handleCommand('r');
      handleCommand('b');
      stage = Stage::NoShow;
      break;
    case Stage::NoShow:
      if (booking.state() != BookingState::Released || reading != Occupancy::Empty) return;
      handleCommand('c');
      if (booking.state() != BookingState::Claimed) return;
      handleCommand('q');
      stage = Stage::ShowClaim;
      break;
    case Stage::ShowClaim:
      if (now - stageAt < 4000) return;
      Serial.println("Demo 2 of 2: Someone arrives during the grace period.");
      handleCommand('1');
      handleCommand('r');
      stage = Stage::ArrivalGrace;
      break;
    case Stage::ArrivalGrace:
      if (booking.state() != BookingState::Grace) return;
      handleCommand('2');
      stage = Stage::Arrival;
      break;
    case Stage::Arrival:
      if (booking.state() != BookingState::Confirmed || reading != Occupancy::Occupied) return;
      handleCommand('c');
      handleCommand('q');
      Serial.println("Automatic replay complete. Lena claimed the empty room. Group 7 kept the occupied room.");
      stage = Stage::Buttons;
      break;
    case Stage::Buttons:
      // Leave Group 7's occupied room on screen for a moment, then hand over to the door buttons.
      if (now - stageAt < 10000) return;
      Serial.println("Demo 3: Door buttons. Group 7 can press Check in (green) or Done (red).");
      handleCommand('1');
      handleCommand('r');
      stage = Stage::Done;
      break;
    case Stage::Done:
      return;
  }
  stageAt = now;
}
#endif

// Prints the quiet-meter level whenever it changes, so anything following Serial
// (Mira's Velxio relay, a log) always has the current reading. Rate-limited to one
// line per second unless the quiet/talking/loud word changes. Returns the level last
// printed, so the door sign shows exactly what Mira shows.
int reportQuietLevel(int level) {
  static int reported = -1;
  static uint32_t reportedAt = 0;
  const uint32_t now = millis();
  if (level == reported) return reported;
  if (level < 0) {
    // The meter's own toggle prints "Quiet meter off." when it is switched off.
    if (reported >= 0 && quietMeter.enabled()) Serial.println("O.1.09 quiet meter unavailable.");
    reported = -1;
    return reported;
  }
  const bool wordChanged = reported < 0 || strcmp(nexus::noiseWord(level), nexus::noiseWord(reported)) != 0;
  if (!wordChanged && (abs(level - reported) < 4 || now - reportedAt < 1000)) return reported;
  Serial.printf("O.1.09 quiet meter=%d/100\n", level);
  reported = level;
  reportedAt = now;
  return reported;
}
}  // namespace

void setup() {
  Serial.begin(115200);
  printHelp();
  doorButtons.begin();
  Serial.println("Serial scenario started. O.1.09 is empty and reserved for Group 7. Send r to replay.");
#ifndef MIRA_NO_DOOR_DISPLAY
  doorDisplay.begin();
#endif
#ifdef MIRA_AUTO_REPLAY
  // The demo image measures noise from the start (Velxio's test tone, or the host
  // microphone when the board's Mic toggle is on).
  quietMeter.toggle();
#endif
}

void loop() {
  // Process an arrival or check-in before timing out the current reservation.
  if (Serial.available() > 0) {
    handleCommand(static_cast<char>(Serial.read()));
  }
  pollDoorButtons();
  const Occupancy reading = refreshBooking();
#ifdef MIRA_AUTO_REPLAY
  runAutomaticReplay(reading);
#endif
  const int soundLevel = quietMeter.level();
  const int reportedSound = reportQuietLevel(soundLevel);
  boardLink.poll(booking, reading, inputLabel(roomInput.load()), soundLevel);
#ifndef MIRA_NO_DOOR_DISPLAY
  doorDisplay.show(booking.state(), reading, reportedSound);
#endif
  delay(10);
}
