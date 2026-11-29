#pragma once

#include <stdint.h>

#include "RoomLogic.h"

namespace nexus {

// What the door sign outside O.1.09 says. Pure logic, shared wording with Mira's
// door page (web/src/board/doorSign.js). web/tests/door-sign.test.js parses the
// table and colours below and compares every row with the web version.
enum class SignTone : uint8_t { Free, InUse, Booked, NoShow, Checking };

struct DoorSign {
  SignTone tone;
  const char* title;
  const char* detail;
  const char* hint;
};

struct DoorSignRow {
  BookingState booking;
  Occupancy occupancy;
  DoorSign sign;
};

// Every booking state x occupancy reading. Wording is true for how RoomLogic behaves:
// an occupied reading confirms Reserved or Grace at once, Confirmed and Claimed stay
// booked when the room empties, and claims need a released, empty room.
constexpr DoorSignRow kDoorSigns[] = {
  {BookingState::Reserved, Occupancy::Unknown, {SignTone::Checking, "CHECKING", "Booked: Group 7", "Booking kept for now"}},
  {BookingState::Grace, Occupancy::Unknown, {SignTone::Checking, "CHECKING", "Booked: Group 7", "Booking kept for now"}},
  {BookingState::Confirmed, Occupancy::Unknown, {SignTone::Checking, "CHECKING", "Booked: Group 7", "Booking kept for now"}},
  {BookingState::Released, Occupancy::Unknown, {SignTone::Checking, "CHECKING", "Not booked", "Claims paused"}},
  {BookingState::Claimed, Occupancy::Unknown, {SignTone::Checking, "CHECKING", "Booked: Lena", "Booking kept for now"}},
  {BookingState::Reserved, Occupancy::Empty, {SignTone::Booked, "RESERVED", "Group 7", "Not here yet"}},
  {BookingState::Grace, Occupancy::Empty, {SignTone::NoShow, "NO-SHOW?", "Group 7: check in now", "Released soon if still empty"}},
  {BookingState::Confirmed, Occupancy::Empty, {SignTone::Booked, "BOOKED", "Group 7 confirmed", "Booking confirmed"}},
  {BookingState::Released, Occupancy::Empty, {SignTone::Free, "FREE", "Booking released", "Free to claim"}},
  {BookingState::Claimed, Occupancy::Empty, {SignTone::Booked, "BOOKED", "Lena: study session", "Booking confirmed"}},
  {BookingState::Reserved, Occupancy::Occupied, {SignTone::InUse, "IN USE", "Group 7 checked in", "Booking confirmed"}},
  {BookingState::Grace, Occupancy::Occupied, {SignTone::InUse, "IN USE", "Group 7 checked in", "Booking confirmed"}},
  {BookingState::Confirmed, Occupancy::Occupied, {SignTone::InUse, "IN USE", "Group 7 checked in", "Booking confirmed"}},
  {BookingState::Released, Occupancy::Occupied, {SignTone::InUse, "OCCUPIED", "Not booked", "Someone is inside"}},
  {BookingState::Claimed, Occupancy::Occupied, {SignTone::InUse, "IN USE", "Lena: study session", "Booking confirmed"}},
};

inline DoorSign doorSign(BookingState booking, Occupancy occupancy) {
  for (const DoorSignRow& row : kDoorSigns) {
    if (row.booking == booking && row.occupancy == occupancy) return row.sign;
  }
  return {SignTone::Checking, "CHECKING", "Not booked", "Claims paused"};
}

// Word for the quiet meter's relative level (0-100), as on Mira's door page.
// Same thresholds as soundLabel() in web/src/board/status.js.
inline const char* noiseWord(int level) {
  if (level < 0) return "no reading";
  if (level < 30) return "quiet";
  if (level < 60) return "talking";
  return "loud";
}

// RGB565 colours matching Mira's palette (web/src/styles.css). White text is at
// least large-text AA on every tone; amber is darkened for that reason.
constexpr uint16_t kSignInk = 0x1082;    // #121212
constexpr uint16_t kSignPaper = 0xF79D;  // #f4f2ed
constexpr uint16_t kSignRed = 0xE185;    // #e2312a, Mira red (logo dot)

inline uint16_t signColor(SignTone tone) {
  switch (tone) {
    case SignTone::Free: return 0x1BC8;      // #1d7a45
    case SignTone::InUse: return 0xE185;     // #e2312a
    case SignTone::Booked: return 0x2AD8;    // #2b59c3
    case SignTone::NoShow: return 0xB281;    // #b45309
    case SignTone::Checking: return 0x5ACA;  // #5f5b54
  }
  return 0x5ACA;
}

}  // namespace nexus
