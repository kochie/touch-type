import { expect, test } from "@playwright/test";
import { ghostFrame, makeGhostRecorder, parseGhost } from "../../renderer/src/lib/pvp-ghost";

test("records position changes and backspaces relative to the first character", () => {
  const recorder = makeGhostRecorder();
  recorder.record(50_000.5, 1);
  recorder.record(50_240.5, 2);
  recorder.record(50_375.5, 1);
  recorder.record(51_060.5, 2);
  recorder.record(51_200.5, 3);
  expect(recorder.finish(3)).toEqual([[0, 1], [240, 2], [375, 1], [1060, 2], [1200, 3]]);
});

test("preserves pauses, simultaneous events and the final position", () => {
  const points = parseGhost([[0, 1], [300, 2], [300, 3], [900, 4]], 4)!;
  expect(ghostFrame(points, -1)).toEqual({ position: 0, nextAt: 0 });
  expect(ghostFrame(points, 299)).toEqual({ position: 1, nextAt: 300 });
  expect(ghostFrame(points, 300)).toEqual({ position: 3, nextAt: 900 });
  expect(ghostFrame(points, 899)).toEqual({ position: 3, nextAt: 900 });
  expect(ghostFrame(points, 5000)).toEqual({ position: 4, nextAt: undefined });
});

test("ignores missing, malformed, unfinished or incompatible replays", () => {
  for (const points of [
    null, [], [[0, 1]], [[20, 1], [60, 2]], [[0, 1], [60, 3]],
    [[0, 1], [-1, 2]], [[0, 1], [1, 0.5]], [[0, 1], [1, 2, "key"]],
    [[0, 1], [3_600_001, 2]], [[0, 1], [1, 2], [2, 3]],
  ]) expect(parseGhost(points, 2)).toBeNull();
});

test("does not save an oversized trace", () => {
  const recorder = makeGhostRecorder();
  for (let i = 0; i <= 4096; i++) recorder.record(i, (i + 1) % 2);
  expect(recorder.finish(1)).toBeNull();
});
