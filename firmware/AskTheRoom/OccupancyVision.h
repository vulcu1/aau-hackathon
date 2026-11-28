#pragma once

#include <stddef.h>
#include <stdint.h>
#include <string.h>

#include "RoomLogic.h"

namespace nexus {
namespace vision {

// Hybrid occupancy: an 80x60 change map against the empty-room reference finds
// where the scene changed, and the person CNN scores 96x96 windows there.
// The CNN can confirm a person. It can never declare a room empty.
constexpr int kFrameWidth = 320;
constexpr int kFrameHeight = 240;
constexpr int kCell = 4;
constexpr int kGridWidth = kFrameWidth / kCell;
constexpr int kGridHeight = kFrameHeight / kCell;
constexpr int kGridCells = kGridWidth * kGridHeight;
constexpr int kLumaChange = 24;
constexpr int kMinRegionCells = 6;     // A head at the frame edge is about 19 cells.
constexpr int kMaxChangedPercent = 55; // A larger change means the view moved or the light changed.
constexpr int kWindow = 96;            // Matches the CNN input, so no resizing.
constexpr int kStride = 48;
constexpr int kWindowsX = (kFrameWidth - kWindow) / kStride + 1;  // 5
constexpr int kWindowsY = (kFrameHeight - kWindow) / kStride + 1; // 4
constexpr int kMaxWindows = 4;
constexpr int kMinWindowCells = 12;    // 2% of the 24x24 cells under a window.
constexpr float kPersonScore = 0.70f;
// A CNN result is ready up to about 1.9 s after capture in Velxio (four windows), and the
// next one about as long after that. 2.5 s made the reading drop to UNKNOWN between
// frames, so the hybrid camera path allows 4.5 s. Two agreeing readings are still required.
constexpr uint32_t kResultFreshMs = 4500;

using Grid = uint8_t[kGridCells];

// 4x4 box average of a 320x240 grayscale frame.
inline void gridFromGray(const uint8_t* gray, Grid& grid) {
  for (int gy = 0; gy < kGridHeight; ++gy) {
    for (int gx = 0; gx < kGridWidth; ++gx) {
      unsigned sum = 0;
      for (int y = 0; y < kCell; ++y) {
        const uint8_t* row = gray + (gy * kCell + y) * kFrameWidth + gx * kCell;
        sum += row[0] + row[1] + row[2] + row[3];
      }
      grid[gy * kGridWidth + gx] = static_cast<uint8_t>((sum + 8) / 16);
    }
  }
}

struct Window {
  int x = 0;
  int y = 0;
  int changedCells = 0;
};

struct Analysis {
  int changedCells = 0;
  int largestRegion = 0;
  int windowCount = 0;
  Window windows[kMaxWindows];
};

struct Decision {
  Occupancy occupancy = Occupancy::Unknown;
  int windowsScored = 0;
  float bestScore = -1.0f;
};

class ChangeMap {
 public:
  // Fills the analysis for `current` compared with `reference`.
  void analyse(const Grid& reference, const Grid& current, Analysis& out) {
    out = Analysis{};
    for (int i = 0; i < kGridCells; ++i) {
      const int delta = static_cast<int>(current[i]) - reference[i];
      raw_[i] = delta >= kLumaChange || delta <= -kLumaChange;
    }
    // Keep cells with at least three changed cells in their 3x3 block to drop JPEG speckle.
    for (int y = 0; y < kGridHeight; ++y) {
      for (int x = 0; x < kGridWidth; ++x) {
        int neighbours = 0;
        for (int dy = -1; dy <= 1; ++dy) {
          for (int dx = -1; dx <= 1; ++dx) {
            const int ny = y + dy, nx = x + dx;
            if (ny >= 0 && ny < kGridHeight && nx >= 0 && nx < kGridWidth) neighbours += raw_[ny * kGridWidth + nx];
          }
        }
        const int i = y * kGridWidth + x;
        mask_[i] = raw_[i] && neighbours >= 3;
        out.changedCells += mask_[i];
      }
    }
    out.largestRegion = largestRegion();
    selectWindows(out);
  }

  const uint8_t* mask() const { return mask_; }

 private:
  uint8_t raw_[kGridCells];
  uint8_t mask_[kGridCells];
  uint8_t grown_[kGridCells];
  uint8_t seen_[kGridCells];
  uint16_t stack_[kGridCells];

  // Regions are 4-connected after growing the mask by one cell. Count only changed cells.
  int largestRegion() {
    for (int y = 0; y < kGridHeight; ++y) {
      for (int x = 0; x < kGridWidth; ++x) {
        const int i = y * kGridWidth + x;
        grown_[i] = mask_[i] || (y > 0 && mask_[i - kGridWidth]) || (y + 1 < kGridHeight && mask_[i + kGridWidth]) ||
                    (x > 0 && mask_[i - 1]) || (x + 1 < kGridWidth && mask_[i + 1]);
      }
    }
    memset(seen_, 0, sizeof(seen_));
    int largest = 0;
    for (int start = 0; start < kGridCells; ++start) {
      if (!grown_[start] || seen_[start]) continue;
      int top = 0, cells = 0;
      stack_[top++] = static_cast<uint16_t>(start);
      seen_[start] = 1;
      while (top > 0) {
        const int i = stack_[--top];
        cells += mask_[i];
        const int x = i % kGridWidth, y = i / kGridWidth;
        const int next[4] = {y > 0 ? i - kGridWidth : -1, y + 1 < kGridHeight ? i + kGridWidth : -1,
                             x > 0 ? i - 1 : -1, x + 1 < kGridWidth ? i + 1 : -1};
        for (int n : next) {
          if (n >= 0 && grown_[n] && !seen_[n]) {
            seen_[n] = 1;
            stack_[top++] = static_cast<uint16_t>(n);
          }
        }
      }
      if (cells > largest) largest = cells;
    }
    return largest;
  }

  // The windows with the most changed cells, ties broken towards larger x, then larger y.
  void selectWindows(Analysis& out) const {
    constexpr int cellsPerSide = kWindow / kCell;
    for (int wy = 0; wy < kWindowsY; ++wy) {
      for (int wx = 0; wx < kWindowsX; ++wx) {
        Window candidate;
        candidate.x = wx * kStride;
        candidate.y = wy * kStride;
        for (int y = 0; y < cellsPerSide; ++y) {
          const uint8_t* row = mask_ + (candidate.y / kCell + y) * kGridWidth + candidate.x / kCell;
          for (int x = 0; x < cellsPerSide; ++x) candidate.changedCells += row[x];
        }
        if (candidate.changedCells < kMinWindowCells) continue;
        int at = out.windowCount;
        while (at > 0 && ranksBefore(candidate, out.windows[at - 1])) {
          if (at < kMaxWindows) out.windows[at] = out.windows[at - 1];
          --at;
        }
        if (at < kMaxWindows) {
          out.windows[at] = candidate;
          if (out.windowCount < kMaxWindows) ++out.windowCount;
        }
      }
    }
  }

  static bool ranksBefore(const Window& a, const Window& b) {
    if (a.changedCells != b.changedCells) return a.changedCells > b.changedCells;
    if (a.x != b.x) return a.x > b.x;
    return a.y > b.y;
  }
};

// `score(x, y)` returns the person score for the 96x96 window at pixel (x, y), or a negative value on error.
template <typename Scorer>
Decision decide(const Analysis& analysis, Scorer score) {
  Decision decision;
  if (analysis.changedCells * 100 > kGridCells * kMaxChangedPercent) return decision;
  if (analysis.largestRegion < kMinRegionCells) {
    decision.occupancy = Occupancy::Empty;
    return decision;
  }
  for (int i = 0; i < analysis.windowCount; ++i) {
    const float value = score(analysis.windows[i].x, analysis.windows[i].y);
    ++decision.windowsScored;
    if (value > decision.bestScore) decision.bestScore = value;
    if (value >= kPersonScore) {
      decision.occupancy = Occupancy::Occupied;
      return decision;
    }
  }
  return decision;
}

// Two calibration frames agree when neither shows a changed region against the other.
inline bool framesAgree(ChangeMap& map, const Grid& first, const Grid& second) {
  Analysis analysis;
  map.analyse(first, second, analysis);
  return analysis.largestRegion < kMinRegionCells;
}

}  // namespace vision
}  // namespace nexus
