#pragma once

#include <stdint.h>

#include "RoomLogic.h"

namespace nexus {

// What the door sign outside O.1.09 says. Pure logic, shared wording with Mira's
// door page (web/src/board/doorSign.js, checked by web/tests/door-sign.test.js).
enum class SignTone : uint8_t { Free, InUse, Booked, NoShow, Checking };

struct DoorSign {
  SignTone tone;
  const char* title;
  const char* detail;
  const char* hint;
};

inline DoorSign doorSign(BookingState booking, Occupancy occupancy) {
  if (occupancy == Occupancy::Unknown) {
    const char* detail = booking == BookingState::Claimed ? "Booked: Lena" :
                         booking == BookingState::Released ? "Not booked" : "Booked: Group 7";
    return {SignTone::Checking, "CHECKING", detail, "Booking kept for now"};
  }
  if (occupancy == Occupancy::Occupied) {
    switch (booking) {
      case BookingState::Claimed: return {SignTone::InUse, "IN USE", "Lena: study session", "Booking confirmed"};
      case BookingState::Released: return {SignTone::InUse, "OCCUPIED", "Not booked", "Someone is inside"};
      default: return {SignTone::InUse, "IN USE", "Group 7 checked in", "Booking confirmed"};
    }
  }
  switch (booking) {
    case BookingState::Reserved: return {SignTone::Booked, "RESERVED", "Group 7", "Not here yet"};
    case BookingState::Grace: return {SignTone::NoShow, "NO-SHOW?", "Group 7: check in now", "Released soon if still empty"};
    case BookingState::Released: return {SignTone::Free, "FREE", "Released: nobody came", "Claim it in Mira"};
    case BookingState::Claimed: return {SignTone::Booked, "BOOKED", "Lena: study session", "Arriving soon"};
    case BookingState::Confirmed: return {SignTone::Booked, "BOOKED", "Group 7 confirmed", "Arriving soon"};
  }
  return {SignTone::Checking, "CHECKING", "Not booked", "Booking kept for now"};
}

// RGB565 colours matching Mira's palette (web/src/styles.css).
constexpr uint16_t kSignInk = 0x1082;    // #121212
constexpr uint16_t kSignPaper = 0xF79D;  // #f4f2ed
constexpr uint16_t kSignRed = 0xE185;    // #e2312a, Mira red

inline uint16_t signColor(SignTone tone) {
  switch (tone) {
    case SignTone::Free: return 0x1BC8;      // #1d7a45
    case SignTone::InUse: return kSignRed;
    case SignTone::Booked: return 0x2AD8;    // #2b59c3
    case SignTone::NoShow: return 0xDBA0;    // #d97706
    case SignTone::Checking: return 0x5ACA;  // #5f5b54
  }
  return 0x5ACA;
}

}  // namespace nexus
