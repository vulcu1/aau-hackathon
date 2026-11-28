#pragma once

#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace nexus {

enum class Occupancy { Unknown, Empty, Occupied };
enum class BookingState { Reserved, Grace, Confirmed, Released, Claimed };
enum class BookingEvent { None, Reminder, Confirmed, GraceCancelled, Released };

constexpr uint32_t kEmptyMs = 10000;
constexpr uint32_t kGraceMs = 5000;
constexpr uint32_t kFreshMs = 2500;

class Booking {
 public:
  void reset() { *this = Booking{}; }

  BookingState state() const { return state_; }

  BookingEvent update(Occupancy occupancy, uint32_t now) {
    if (state_ != BookingState::Reserved && state_ != BookingState::Grace) {
      return BookingEvent::None;
    }
    if (occupancy == Occupancy::Occupied) {
      confirm();
      return BookingEvent::Confirmed;
    }
    if (occupancy == Occupancy::Unknown) {
      const bool wasInGrace = state_ == BookingState::Grace;
      reset();
      return wasInGrace ? BookingEvent::GraceCancelled : BookingEvent::None;
    }
    if (!timingEmpty_) {
      timingEmpty_ = true;
      phaseStartedAt_ = now;
      return BookingEvent::None;
    }
    if (state_ == BookingState::Reserved && now - phaseStartedAt_ >= kEmptyMs) {
      state_ = BookingState::Grace;
      phaseStartedAt_ = now;
      return BookingEvent::Reminder;
    }
    if (state_ == BookingState::Grace && now - phaseStartedAt_ >= kGraceMs) {
      state_ = BookingState::Released;
      return BookingEvent::Released;
    }
    return BookingEvent::None;
  }

  bool confirm() {
    if (state_ != BookingState::Reserved && state_ != BookingState::Grace) {
      return false;
    }
    state_ = BookingState::Confirmed;
    return true;
  }

  bool releaseByBooker() {
    if (state_ == BookingState::Released || state_ == BookingState::Claimed) {
      return false;
    }
    state_ = BookingState::Released;
    return true;
  }

  bool claim(Occupancy occupancy) {
    if (state_ != BookingState::Released || occupancy != Occupancy::Empty) {
      return false;
    }
    state_ = BookingState::Claimed;
    return true;
  }

 private:
  BookingState state_ = BookingState::Reserved;
  uint32_t phaseStartedAt_ = 0;
  bool timingEmpty_ = false;
};

constexpr size_t kGridWidth = 40;
constexpr size_t kGridHeight = 30;
constexpr size_t kGridSize = kGridWidth * kGridHeight;
using LumaGrid = uint8_t[kGridSize];

// Compare to an explicitly captured empty room. A stationary change persists
// in this comparison. Ambiguous or widespread changes hold the reservation.
class EmptyRoomReference {
 public:
  void clear() { ready_ = false; }
  bool ready() const { return ready_; }

  void capture(const LumaGrid& grid) {
    memcpy(empty_, grid, sizeof(empty_));
    ready_ = true;
  }

  Occupancy compare(const LumaGrid& grid) const {
    if (!ready_) {
      return Occupancy::Unknown;
    }
    constexpr int kLumaChange = 24;
    size_t changed = 0;
    for (size_t i = 0; i < kGridSize; ++i) {
      const int delta = static_cast<int>(grid[i]) - empty_[i];
      if (delta >= kLumaChange || delta <= -kLumaChange) {
        ++changed;
      }
    }
    if (changed * 100 <= kGridSize * 2) {
      return Occupancy::Empty;
    }
    if (changed * 100 >= kGridSize * 8 && changed * 100 <= kGridSize * 55) {
      return Occupancy::Occupied;
    }
    return Occupancy::Unknown;
  }

 private:
  LumaGrid empty_{};
  bool ready_ = false;
};

// FreshMs: how old the newest reading may be, and the longest gap between two agreeing readings.
template <uint32_t FreshMs>
class StableOccupancyFor {
 public:
  void reset() { *this = StableOccupancyFor{}; }

  void observe(Occupancy reading, uint32_t capturedAt) {
    if (reading == Occupancy::Unknown) {
      reset();
      return;
    }
    // A new frame can start a new sequence after any change or long gap.
    if (reading != candidate_ || capturedAt - lastAt_ >= FreshMs) {
      candidate_ = reading;
      consecutive_ = 1;
    } else if (capturedAt != lastAt_ && consecutive_ < kRequiredFrames) {
      ++consecutive_;
    }
    lastAt_ = capturedAt;
  }

  Occupancy value(uint32_t now) const {
    if (consecutive_ < kRequiredFrames || now - lastAt_ >= FreshMs) {
      return Occupancy::Unknown;
    }
    return candidate_;
  }

 private:
  static constexpr unsigned kRequiredFrames = 2;
  Occupancy candidate_ = Occupancy::Unknown;
  uint32_t lastAt_ = 0;
  unsigned consecutive_ = 0;
};

using StableOccupancy = StableOccupancyFor<kFreshMs>;

}  // namespace nexus
