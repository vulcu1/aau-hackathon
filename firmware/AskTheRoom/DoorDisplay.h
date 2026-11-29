#pragma once

#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <Arduino.h>
#include <Fonts/FreeSans9pt7b.h>
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold18pt7b.h>
#include <Fonts/FreeSansBold24pt7b.h>
#include <SPI.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>

#include "DoorSign.h"
#include "RoomLogic.h"

namespace mira {

// Colour door sign outside O.1.09 on a 240x320 ILI9341 in portrait.
// Wiring on the XIAO ESP32S3 Sense: SCK D8, MISO D9, MOSI D10 (hardware SPI),
// CS D1, D/C D2, RST D3, VCC and LED to 3V3, GND to GND.
// Drawing runs in its own task, so the booking loop never waits for the screen.
class DoorDisplay {
 public:
  void begin() {
    if (views_ != nullptr) return;
    views_ = xQueueCreate(1, sizeof(View));
    if (views_ == nullptr || xTaskCreate(run, "DoorSign", 6144, this, 1, nullptr) != pdPASS) {
      Serial.println("Door sign unavailable: could not start its task.");
    }
  }

  // Cheap to call every loop: only a change is sent to the display task.
  void show(nexus::BookingState booking, nexus::Occupancy occupancy) {
    if (views_ == nullptr || (shown_ && booking == last_.booking && occupancy == last_.occupancy)) return;
    last_ = {booking, occupancy};
    shown_ = true;
    xQueueOverwrite(views_, &last_);
    const nexus::DoorSign sign = nexus::doorSign(booking, occupancy);
    Serial.printf("Door sign: %s | %s\n", sign.title, sign.detail);
  }

 private:
  struct View {
    nexus::BookingState booking;
    nexus::Occupancy occupancy;
  };

  // Portrait, as the screen hangs on the door (and as Velxio shows the ILI9341).
  static constexpr int kWidth = 240;
  static constexpr int kHeight = 320;
  static constexpr int kBar = 44;
  static constexpr int kMargin = 12;
  static constexpr int kTextWidth = kWidth - 2 * kMargin;

  QueueHandle_t views_ = nullptr;
  View last_{};
  bool shown_ = false;

  static int textWidth(Adafruit_GFX& gfx, const char* text) {
    int16_t x, y;
    uint16_t w, h;
    gfx.getTextBounds(text, 0, 0, &x, &y, &w, &h);
    return w;
  }

  static void printCentered(Adafruit_GFX& gfx, const char* text, int baseline) {
    gfx.setCursor((kWidth - textWidth(gfx, text)) / 2, baseline);
    gfx.print(text);
  }

  // The title uses the largest font that fits on one line.
  static void title(Adafruit_GFX& gfx, const char* text, int baseline) {
    const GFXfont* fonts[] = {&FreeSansBold24pt7b, &FreeSansBold18pt7b, &FreeSansBold12pt7b};
    for (const GFXfont* font : fonts) {
      gfx.setFont(font);
      if (textWidth(gfx, text) <= kTextWidth || font == fonts[2]) {
        printCentered(gfx, text, baseline);
        return;
      }
    }
  }

  // Centred text, wrapped at spaces onto up to two lines. Returns the last baseline used.
  static int wrapped(Adafruit_GFX& gfx, const char* text, int baseline, const GFXfont* font, int lineHeight) {
    gfx.setFont(font);
    if (textWidth(gfx, text) <= kTextWidth) {
      printCentered(gfx, text, baseline);
      return baseline;
    }
    char first[64];
    const size_t length = strlen(text);
    size_t split = 0;
    for (size_t i = 0; i < length && i < sizeof(first) - 1; ++i) {
      if (text[i] != ' ') continue;
      memcpy(first, text, i);
      first[i] = '\0';
      if (textWidth(gfx, first) > kTextWidth) break;
      split = i;
    }
    if (split == 0) {
      printCentered(gfx, text, baseline);
      return baseline;
    }
    memcpy(first, text, split);
    first[split] = '\0';
    printCentered(gfx, first, baseline);
    printCentered(gfx, text + split + 1, baseline + lineHeight);
    return baseline + lineHeight;
  }

  static void drawHeader(Adafruit_ILI9341& tft) {
    tft.fillRect(0, 0, kWidth, kBar, nexus::kSignPaper);
    // Mira logo: the word with a red dot, as on the website.
    tft.setFont(&FreeSansBold12pt7b);
    tft.setTextColor(nexus::kSignInk);
    tft.setCursor(kMargin, 30);
    tft.print("Mira");
    tft.fillCircle(kMargin + textWidth(tft, "Mira") + 6, 27, 3, nexus::kSignRed);
    const char* room = "O.1.09";
    tft.setCursor(kWidth - kMargin - textWidth(tft, room), 30);
    tft.print(room);
  }

  static void drawBody(Adafruit_ILI9341& tft, const View& view) {
    const nexus::DoorSign sign = nexus::doorSign(view.booking, view.occupancy);
    tft.fillRect(0, kBar, kWidth, kHeight - kBar, nexus::signColor(sign.tone));
    tft.setTextColor(ILI9341_WHITE);
    title(tft, sign.title, 130);
    const int detailEnd = wrapped(tft, sign.detail, 176, &FreeSansBold12pt7b, 26);
    wrapped(tft, sign.hint, detailEnd + 34, &FreeSans9pt7b, 20);
    tft.setFont(&FreeSans9pt7b);
    tft.setTextColor(nexus::kSignPaper);
    printCentered(tft, "Nexus, floor 1", kHeight - 30);
    printCentered(tft, "Live from the XIAO", kHeight - 10);
  }

  static void run(void* context) {
    auto& display = *static_cast<DoorDisplay*>(context);
    SPI.begin(D8, D9, D10);
    Adafruit_ILI9341 tft(&SPI, D2, D1, D3);
    tft.begin();
    tft.setRotation(0);
    // Measure and place every line ourselves: GFX auto-wrap would split words at the screen edge.
    tft.setTextWrap(false);
    drawHeader(tft);
    View view{};
    for (;;) {
      if (xQueueReceive(display.views_, &view, portMAX_DELAY) == pdTRUE) drawBody(tft, view);
    }
  }
};

}  // namespace mira
