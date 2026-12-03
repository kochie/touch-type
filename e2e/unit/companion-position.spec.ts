import { test, expect } from "@playwright/test";
import {
  DEFAULT_FRACTION,
  clampPoint,
  fromFraction,
  isDrag,
  parseStoredFraction,
  toFraction,
} from "../../renderer/src/lib/companion/position";

const SIZE = 96;

test("clampPoint pulls an off-screen point back inside the window", () => {
  expect(clampPoint({ x: 2000, y: -50 }, { w: 1000, h: 700 }, SIZE)).toEqual({
    x: 904,
    y: 0,
  });
});

test("a fraction round-trips back to the same in-bounds point", () => {
  const v = { w: 1000, h: 700 };
  const p = { x: 300, y: 200 };
  const back = fromFraction(toFraction(p, v, SIZE), v, SIZE);
  expect(back.x).toBeCloseTo(300, 6);
  expect(back.y).toBeCloseTo(200, 6);
});

test("a position saved on a big window lands fully inside a small one", () => {
  const saved = toFraction({ x: 1500, y: 800 }, { w: 1600, h: 900 }, SIZE);
  const p = fromFraction(saved, { w: 600, h: 400 }, SIZE);
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.x + SIZE).toBeLessThanOrEqual(600);
  expect(p.y + SIZE).toBeLessThanOrEqual(400);
});

test("a window smaller than the avatar pins it to the top-left instead of going negative", () => {
  expect(clampPoint({ x: 50, y: 50 }, { w: 60, h: 60 }, SIZE)).toEqual({ x: 0, y: 0 });
});

test("the default position is at the bottom-right of the window", () => {
  const p = fromFraction(DEFAULT_FRACTION, { w: 1000, h: 700 }, SIZE);
  expect(p.x).toBeGreaterThan(500);
  expect(p.y).toBeGreaterThan(350);
  expect(p.x + SIZE).toBeLessThanOrEqual(1000);
  expect(p.y + SIZE).toBeLessThanOrEqual(700);
});

test("a 3px move is a click, a 4px move is a drag", () => {
  expect(isDrag({ x: 10, y: 10 }, { x: 13, y: 10 })).toBe(false);
  expect(isDrag({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true);
});

test("parseStoredFraction accepts a valid stored value", () => {
  expect(parseStoredFraction('{"fx":0.25,"fy":0.5}')).toEqual({ fx: 0.25, fy: 0.5 });
});

test("parseStoredFraction falls back to the default for anything unusable", () => {
  for (const raw of [
    null,
    "",
    "not json",
    '{"fx":"a","fy":0.5}',
    '{"fx":1.5,"fy":0.5}',
    '{"fx":0.5,"fy":-0.1}',
    '{"fx":0.5}',
    "42",
  ]) {
    expect(parseStoredFraction(raw)).toEqual(DEFAULT_FRACTION);
  }
});
