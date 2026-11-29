#pragma once

#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <Arduino.h>
#include <Fonts/FreeSans9pt7b.h>
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold9pt7b.h>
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

  // Cheap to call every loop: only a change is sent to the display task. The exact
  // noise level (0-100, or -1 without a reading) is redrawn when it moves by 3 or
  // more, or its word changes, so the footer does not flicker but matches Serial.
  void show(nexus::BookingState booking, nexus::Occupancy occupancy, int soundLevel) {
    const int sound = soundLevel < 0 ? -1 : soundLevel;
    const bool stateChanged = !shown_ || booking != last_.booking || occupancy != last_.occupancy;
    const bool soundChanged = (sound < 0) != (last_.sound < 0) || abs(sound - last_.sound) >= 3 ||
                              strcmp(nexus::noiseWord(sound), nexus::noiseWord(last_.sound)) != 0;
    if (views_ == nullptr || (!stateChanged && !soundChanged)) return;
    last_.booking = booking;
    last_.occupancy = occupancy;
    last_.sound = sound;
    shown_ = true;
    xQueueOverwrite(views_, &last_);
    if (!stateChanged) return;
    const nexus::DoorSign sign = nexus::doorSign(booking, occupancy);
    Serial.printf("Door sign: %s | %s\n", sign.title, sign.detail);
  }

  // Briefly shows a banner on the sign, e.g. after a door button press.
  void notice(const char* text) {
    if (views_ == nullptr || !shown_) return;
    strlcpy(last_.notice, text, sizeof(last_.notice));
    ++last_.noticeSeq;
    xQueueOverwrite(views_, &last_);
  }

 private:
  struct View {
    nexus::BookingState booking;
    nexus::Occupancy occupancy;
    int sound;
    char notice[28];
    uint16_t noticeSeq;
  };

  static constexpr uint32_t kNoticeMs = 2500;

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

  static constexpr int kFooter = kHeight - 60;  // Noise level and source line.

  static void drawBody(Adafruit_ILI9341& tft, const View& view) {
    const nexus::DoorSign sign = nexus::doorSign(view.booking, view.occupancy);
    tft.fillRect(0, kBar, kWidth, kFooter - kBar, nexus::signColor(sign.tone));
    tft.setTextColor(ILI9341_WHITE);
    title(tft, sign.title, 126);
    const int detailEnd = wrapped(tft, sign.detail, 168, &FreeSansBold12pt7b, 24);
    wrapped(tft, sign.hint, detailEnd + 30, &FreeSans9pt7b, 19);
    drawFooter(tft, view);
  }

  // Noise from the XIAO's microphone: a word, the level and a bar.
  static void drawFooter(Adafruit_ILI9341& tft, const View& view) {
    const uint16_t background = nexus::signColor(nexus::doorSign(view.booking, view.occupancy).tone);
    tft.fillRect(0, kFooter, kWidth, kHeight - kFooter, background);
    tft.setFont(&FreeSans9pt7b);
    tft.setTextColor(nexus::kSignPaper);
    char noise[32];
    if (view.sound < 0) snprintf(noise, sizeof(noise), "Noise: no reading");
    else snprintf(noise, sizeof(noise), "Noise: %s %d/100", nexus::noiseWord(view.sound), view.sound);
    printCentered(tft, noise, kFooter + 16);
    constexpr int kBarWidth = 160;
    constexpr int kBarX = (kWidth - kBarWidth) / 2;
    const int barY = kFooter + 24;
    tft.drawRect(kBarX, barY, kBarWidth, 8, nexus::kSignPaper);
    if (view.sound > 0) tft.fillRect(kBarX + 1, barY + 1, (kBarWidth - 2) * view.sound / 100, 6, nexus::kSignPaper);
    // A place, not "live": the last frame stays on screen if the board stops.
    printCentered(tft, "Nexus, floor 1", kHeight - 6);
  }

  // Paper-coloured banner near the top of the sign, e.g. "Checked in".
  static void drawNotice(Adafruit_ILI9341& tft, const char* text) {
    const int top = kBar + 8;
    tft.fillRoundRect(kMargin, top, kWidth - 2 * kMargin, 30, 8, nexus::kSignPaper);
    tft.setFont(&FreeSansBold9pt7b);
    tft.setTextColor(nexus::kSignInk);
    printCentered(tft, text, top + 21);
  }

  static void run(void* context) {
    auto& display = *static_cast<DoorDisplay*>(context);
    // The Sense's microSD slot shares D8-D10. Hold its chip select (GPIO21, also the
    // active-low user LED) high so the card ignores the display traffic.
    pinMode(21, OUTPUT);
    digitalWrite(21, HIGH);
    SPI.begin(D8, D9, D10);
    Adafruit_ILI9341 tft(&SPI, D2, D1, D3);
    tft.begin();
    tft.setRotation(0);
    // Measure and place every line ourselves: GFX auto-wrap would split words at the screen edge.
    tft.setTextWrap(false);
    drawHeader(tft);
    View view{};
    View drawn{};
    bool drewOnce = false;
    uint16_t noticeSeq = 0;
    uint32_t noticeUntil = 0;
    bool noticeShown = false;
    for (;;) {
      TickType_t wait = portMAX_DELAY;
      if (noticeShown) {
        const int32_t left = static_cast<int32_t>(noticeUntil - millis());
        wait = left > 0 ? pdMS_TO_TICKS(left) : 0;
      }
      if (xQueueReceive(display.views_, &view, wait) != pdTRUE) {
        // The banner has expired: draw the sign without it.
        if (noticeShown) drawBody(tft, drawn);
        noticeShown = false;
        continue;
      }
      // A noise change only redraws the footer, so the sign does not flash.
      const bool sameState = drewOnce && view.booking == drawn.booking && view.occupancy == drawn.occupancy;
      if (sameState) drawFooter(tft, view);
      else drawBody(tft, view);
      if (view.noticeSeq != noticeSeq) {
        noticeSeq = view.noticeSeq;
        noticeUntil = millis() + kNoticeMs;
        noticeShown = true;
        drawNotice(tft, view.notice);
      } else if (noticeShown && !sameState) {
        drawNotice(tft, view.notice);  // A new state covered the banner while it is still due.
      }
      drawn = view;
      drewOnce = true;
    }
  }
};

}  // namespace mira
