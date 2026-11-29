#pragma once

#include <Arduino.h>

namespace mira {

// Two push buttons on the door sign, for the group that booked O.1.09:
//   Check in (green) on D0: confirms the booking, like Serial command k.
//   Done (red) on D7: releases the booking, like Serial command x.
// Each button connects its pin to GND; the internal pull-up keeps it high otherwise.
enum class DoorButton { None, CheckIn, Done };

class DoorButtons {
 public:
  void begin() {
    pinMode(D0, INPUT_PULLUP);
    pinMode(D7, INPUT_PULLUP);
  }

  // Call every loop. Returns a button once per press, after 30 ms of stable contact.
  DoorButton poll() {
    const uint32_t now = millis();
    if (checkIn_.pressed(now)) return DoorButton::CheckIn;
    if (done_.pressed(now)) return DoorButton::Done;
    return DoorButton::None;
  }

 private:
  struct Debounced {
    uint8_t pin;
    bool stable = true;  // High: not pressed.
    bool last = true;
    uint32_t changedAt = 0;

    bool pressed(uint32_t now) {
      const bool raw = digitalRead(pin) == HIGH;
      if (raw != last) {
        last = raw;
        changedAt = now;
      }
      if (raw == stable || now - changedAt < 30) return false;
      stable = raw;
      return !stable;
    }
  };

  Debounced checkIn_{static_cast<uint8_t>(D0)};
  Debounced done_{static_cast<uint8_t>(D7)};
};

}  // namespace mira
