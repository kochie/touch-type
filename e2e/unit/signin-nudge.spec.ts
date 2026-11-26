import { test, expect } from "@playwright/test";
import {
  NUDGE_SNOOZE_MS,
  parseDismissedAt,
  shouldShowSignInNudge,
  type NudgeInput,
} from "../../renderer/src/lib/signin-nudge";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

const base: NudgeInput = {
  isSignedIn: false,
  isAuthLoading: false,
  localResultCount: 1,
  dismissedAtMs: null,
  nowMs: NOW,
};

test("snooze is 7 days", () => {
  expect(NUDGE_SNOOZE_MS).toBe(7 * DAY);
});

test("hidden while auth is loading", () => {
  expect(shouldShowSignInNudge({ ...base, isAuthLoading: true })).toBe(false);
});

test("hidden when signed in", () => {
  expect(shouldShowSignInNudge({ ...base, isSignedIn: true })).toBe(false);
});

test("hidden when there are no local results", () => {
  expect(shouldShowSignInNudge({ ...base, localResultCount: 0 })).toBe(false);
});

test("shown when signed out with one result and never dismissed", () => {
  expect(shouldShowSignInNudge(base)).toBe(true);
});

test("hidden when dismissed 6 days ago", () => {
  expect(shouldShowSignInNudge({ ...base, dismissedAtMs: NOW - 6 * DAY })).toBe(
    false,
  );
});

test("shown when dismissed 8 days ago", () => {
  expect(shouldShowSignInNudge({ ...base, dismissedAtMs: NOW - 8 * DAY })).toBe(
    true,
  );
});

test("shown when dismissedAtMs is in the future", () => {
  expect(shouldShowSignInNudge({ ...base, dismissedAtMs: NOW + DAY })).toBe(
    true,
  );
});

test("parseDismissedAt handles missing and invalid values", () => {
  expect(parseDismissedAt(null)).toBeNull();
  expect(parseDismissedAt("")).toBeNull();
  expect(parseDismissedAt("abc")).toBeNull();
});

test("parseDismissedAt parses numeric text", () => {
  expect(parseDismissedAt("1700000000000")).toBe(1700000000000);
});
