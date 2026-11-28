#include "../AskTheRoom/RoomLogic.h"

#include <assert.h>
#include <stdio.h>

using namespace nexus;

static void startGrace(Booking& booking) {
  assert(booking.update(Occupancy::Empty, 0) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, kEmptyMs - 1) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, kEmptyMs) == BookingEvent::Reminder);
  assert(booking.state() == BookingState::Grace);
}

static void testNoShowAndClaim() {
  Booking booking;
  assert(!booking.claim(Occupancy::Empty));
  startGrace(booking);
  assert(!booking.claim(Occupancy::Empty));
  assert(booking.update(Occupancy::Empty, kEmptyMs + kGraceMs - 1) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, kEmptyMs + kGraceMs) == BookingEvent::Released);
  assert(!booking.claim(Occupancy::Occupied));
  assert(!booking.claim(Occupancy::Unknown));
  assert(booking.claim(Occupancy::Empty));
  assert(!booking.claim(Occupancy::Empty));
  assert(booking.state() == BookingState::Claimed);
}

static void testOriginalBookingProtection() {
  Booking arrival;
  startGrace(arrival);
  assert(arrival.update(Occupancy::Occupied, kEmptyMs + kGraceMs) == BookingEvent::Confirmed);
  assert(arrival.update(Occupancy::Empty, 60000) == BookingEvent::None);
  assert(arrival.state() == BookingState::Confirmed);
  assert(!arrival.claim(Occupancy::Empty));

  Booking checkIn;
  startGrace(checkIn);
  assert(checkIn.confirm());
  assert(!checkIn.confirm());
  assert(checkIn.update(Occupancy::Unknown, 60000) == BookingEvent::None);
  assert(!checkIn.claim(Occupancy::Empty));
  assert(checkIn.releaseByBooker());
  assert(!checkIn.claim(Occupancy::Occupied));
}

static void testUnknownRestartsTimer() {
  Booking booking;
  startGrace(booking);
  const uint32_t deadline = kEmptyMs + kGraceMs;
  assert(booking.update(Occupancy::Unknown, deadline) == BookingEvent::GraceCancelled);
  assert(booking.state() == BookingState::Reserved);
  assert(!booking.claim(Occupancy::Empty));
  assert(booking.update(Occupancy::Empty, deadline + 1) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, deadline + kEmptyMs) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, deadline + 1 + kEmptyMs) == BookingEvent::Reminder);
}

static void testSceneAndFreshness() {
  LumaGrid empty;
  LumaGrid seated;
  LumaGrid lightsOff;
  memset(empty, 100, sizeof(empty));
  memset(seated, 102, sizeof(seated));
  memset(lightsOff, 5, sizeof(lightsOff));
  for (size_t y = 10; y < 24; ++y) {
    for (size_t x = 14; x < 26; ++x) {
      seated[y * kGridWidth + x] = 35;
    }
  }
  EmptyRoomReference reference;
  assert(reference.compare(empty) == Occupancy::Unknown);
  reference.capture(empty);
  assert(reference.compare(empty) == Occupancy::Empty);
  assert(reference.compare(seated) == Occupancy::Occupied);
  assert(reference.compare(lightsOff) == Occupancy::Unknown);

  StableOccupancy reading;
  reading.observe(reference.compare(empty), 100);
  reading.observe(reference.compare(empty), 100);
  assert(reading.value(100) == Occupancy::Unknown);
  reading.observe(reference.compare(empty), 850);
  assert(reading.value(850) == Occupancy::Empty);
  reading.observe(reference.compare(seated), 1600);
  assert(reading.value(1600) == Occupancy::Unknown);
  reading.observe(reference.compare(seated), 2350);
  assert(reading.value(2350) == Occupancy::Occupied);
  assert(reading.value(2350 + kFreshMs) == Occupancy::Unknown);
  reading.observe(reference.compare(seated), 2350 + kFreshMs);
  assert(reading.value(2350 + kFreshMs) == Occupancy::Unknown);
  reference.clear();
  assert(reference.compare(seated) == Occupancy::Unknown);
}

static void testMillisWrap() {
  Booking booking;
  const uint32_t initial = UINT32_MAX - 10;
  assert(booking.update(Occupancy::Empty, initial) == BookingEvent::None);
  assert(booking.update(Occupancy::Empty, initial + kEmptyMs) == BookingEvent::Reminder);
  assert(booking.update(Occupancy::Empty, initial + kEmptyMs + kGraceMs) == BookingEvent::Released);

  StableOccupancy reading;
  reading.observe(Occupancy::Empty, initial);
  reading.observe(Occupancy::Empty, 50);
  assert(reading.value(50) == Occupancy::Empty);
  assert(reading.value(50 + kFreshMs) == Occupancy::Unknown);
}

int main() {
  testNoShowAndClaim();
  testOriginalBookingProtection();
  testUnknownRestartsTimer();
  testSceneAndFreshness();
  testMillisWrap();
  puts("Room logic tests passed.");
}
