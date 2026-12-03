import { test, expect } from "@playwright/test";
import {
  claimOnce,
  isRepeat,
  isTypingNow,
  messageKey,
  shouldDismissOnKey,
} from "../../renderer/src/lib/companion/gate";

test("the same text twice in a row is a repeat", () => {
  expect(isRepeat("a", "a")).toBe(true);
});

test("the first message, or a different one, is not a repeat", () => {
  expect(isRepeat(null, "a")).toBe(false);
  expect(isRepeat("a", "b")).toBe(false);
});

test("a key within 300ms of the bubble appearing does not dismiss it", () => {
  expect(shouldDismissOnKey(1000, 1299)).toBe(false);
});

test("a key at 300ms or later dismisses the bubble", () => {
  expect(shouldDismissOnKey(1000, 1300)).toBe(true);
});

test("claimOnce is true the first time for a key and false after", () => {
  const seen = new Set<string>();
  expect(claimOnce(seen, "match-1")).toBe(true);
  expect(claimOnce(seen, "match-1")).toBe(false);
});

test("claimOnce treats different keys independently", () => {
  const seen = new Set<string>();
  expect(claimOnce(seen, "match-1")).toBe(true);
  expect(claimOnce(seen, "match-2")).toBe(true);
});

test("a message is identified by its rule when it has one, otherwise by its text", () => {
  expect(messageKey({ text: "Accuracy was 87%", rule: "low-accuracy" })).toBe("low-accuracy");
  expect(messageKey({ text: "You unlocked a hat" })).toBe("You unlocked a hat");
});

test("typing counts as in progress for a moment after the last key", () => {
  expect(isTypingNow(1000, 1000 + 1499)).toBe(true);
  expect(isTypingNow(1000, 1000 + 1500)).toBe(false);
  expect(isTypingNow(null, 5000)).toBe(false);
});
