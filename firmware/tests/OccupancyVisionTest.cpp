#include "../AskTheRoom/OccupancyVision.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

using nexus::Occupancy;
using namespace nexus::vision;

static ChangeMap map;

static void fill(Grid& grid, uint8_t value) { memset(grid, value, sizeof(grid)); }

static void block(Grid& grid, int x, int y, int width, int height, uint8_t value) {
  for (int row = y; row < y + height; ++row)
    for (int column = x; column < x + width; ++column) grid[row * kGridWidth + column] = value;
}

static float neverCalled(int, int) {
  assert(false && "the CNN must not run");
  return 0.0f;
}

static void testUnchangedSceneIsEmptyWithoutInference() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 110);  // Below the 24-step change threshold.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  assert(analysis.changedCells == 0 && analysis.largestRegion == 0 && analysis.windowCount == 0);
  assert(decide(analysis, neverCalled).occupancy == Occupancy::Empty);
}

static void testSpeckleAndSmallChangesStayEmpty() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 100);
  current[10 * kGridWidth + 10] = 200;  // Isolated JPEG speckle is removed.
  current[30 * kGridWidth + 50] = 200;
  block(current, 60, 40, 2, 2, 200);    // Four cells are below the region minimum.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  assert(analysis.changedCells == 4 && analysis.largestRegion == 4);
  assert(decide(analysis, neverCalled).occupancy == Occupancy::Empty);
}

static void testPersonConfirmedByCnn() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 100);
  block(current, 13, 40, 4, 6, 30);  // 24 cells, pixels x 52-67, y 160-183.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  assert(analysis.changedCells == 24 && analysis.largestRegion == 24);
  assert(analysis.windowCount >= 1);
  const Window& top = analysis.windows[0];
  assert(top.x <= 52 && top.x + kWindow >= 68 && top.y <= 160 && top.y + kWindow >= 184);
  int calls = 0;
  const Decision yes = decide(analysis, [&](int, int) { ++calls; return 0.91f; });
  assert(yes.occupancy == Occupancy::Occupied && yes.windowsScored == 1 && calls == 1);
}

static void testUnconfirmedChangeIsUnknownNeverEmpty() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 100);
  block(current, 40, 20, 5, 5, 180);  // A moved object.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  const Decision no = decide(analysis, [](int, int) { return 0.05f; });
  assert(no.occupancy == Occupancy::Unknown);
  assert(no.windowsScored == analysis.windowCount && no.windowsScored <= kMaxWindows);
  const Decision failed = decide(analysis, [](int, int) { return -1.0f; });
  assert(failed.occupancy == Occupancy::Unknown);
}

static void testLargeChangeIsUnknownWithoutInference() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 100);
  block(current, 0, 0, kGridWidth, 34, 200);  // 56% of the frame, e.g. a camera bump or lights.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  assert(decide(analysis, neverCalled).occupancy == Occupancy::Unknown);
}

static void testWindowsPreferMostChange() {
  Grid reference, current;
  fill(reference, 100);
  fill(current, 100);
  block(current, 2, 2, 3, 3, 200);      // Small change near the top left.
  block(current, 62, 42, 10, 10, 200);  // Larger change near the bottom right.
  Analysis analysis;
  map.analyse(reference, current, analysis);
  assert(analysis.windowCount <= kMaxWindows);
  for (int i = 1; i < analysis.windowCount; ++i)
    assert(analysis.windows[i - 1].changedCells >= analysis.windows[i].changedCells);
  assert(analysis.windows[0].x >= 192 && analysis.windows[0].y >= 144);
}

static void testCalibrationFramesAgree() {
  Grid first, second;
  fill(first, 90);
  fill(second, 95);
  assert(framesAgree(map, first, second));
  block(second, 20, 20, 4, 4, 10);
  assert(!framesAgree(map, first, second));
}

static void testGridAveragesFourByFourBlocks() {
  static uint8_t gray[kFrameWidth * kFrameHeight];
  memset(gray, 0, sizeof(gray));
  for (int y = 0; y < kCell; ++y)
    for (int x = 0; x < kCell; ++x) gray[y * kFrameWidth + x] = (x + y) % 2 ? 255 : 0;
  Grid grid;
  gridFromGray(gray, grid);
  assert(grid[0] == 128 && grid[1] == 0);  // (8 * 255 + 8) / 16
}

int main() {
  testUnchangedSceneIsEmptyWithoutInference();
  testSpeckleAndSmallChangesStayEmpty();
  testPersonConfirmedByCnn();
  testUnconfirmedChangeIsUnknownNeverEmpty();
  testLargeChangeIsUnknownWithoutInference();
  testWindowsPreferMostChange();
  testCalibrationFramesAgree();
  testGridAveragesFourByFourBlocks();
  puts("OccupancyVision tests passed");
  return 0;
}
