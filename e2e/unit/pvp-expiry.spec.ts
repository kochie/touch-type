import { test, expect } from "@playwright/test";
import { effectiveStatus, timeLeft } from "../../renderer/src/lib/pvp-expiry";

const NOW = Date.parse("2026-12-02T07:00:00Z");
const PAST = "2026-12-01T07:00:00Z";
const FUTURE = "2026-12-09T07:00:00Z";

test("a live match before its expiry keeps its status", () => {
  expect(effectiveStatus("open", FUTURE, NOW)).toBe("open");
  expect(effectiveStatus("in_progress", FUTURE, NOW)).toBe("in_progress");
});

test("open and in-progress matches past expires_at are expired", () => {
  expect(effectiveStatus("open", PAST, NOW)).toBe("expired");
  expect(effectiveStatus("in_progress", PAST, NOW)).toBe("expired");
});

test("terminal statuses are never overridden", () => {
  expect(effectiveStatus("completed", PAST, NOW)).toBe("completed");
  expect(effectiveStatus("cancelled", PAST, NOW)).toBe("cancelled");
  expect(effectiveStatus("expired", FUTURE, NOW)).toBe("expired");
});

test("exactly at expires_at is still live (server rejects only when expires_at < now)", () => {
  expect(effectiveStatus("open", new Date(NOW).toISOString(), NOW)).toBe("open");
});

test("an unparseable expires_at leaves the status alone", () => {
  expect(effectiveStatus("open", "not-a-date", NOW)).toBe("open");
});

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

test("timeLeft shows days and hours when more than a day remains", () => {
  expect(timeLeft(at(6 * DAY + 5 * HOUR + 30 * MIN), NOW)).toEqual({ label: "6d 5h left", urgent: false });
});

test("timeLeft is not urgent at exactly 24 hours", () => {
  expect(timeLeft(at(DAY), NOW)).toEqual({ label: "1d 0h left", urgent: false });
});

test("timeLeft turns urgent under 24 hours and shows hours and minutes", () => {
  expect(timeLeft(at(23 * HOUR + 59 * MIN), NOW)).toEqual({ label: "23h 59m left", urgent: true });
  expect(timeLeft(at(5 * HOUR + 12 * MIN), NOW)).toEqual({ label: "5h 12m left", urgent: true });
});

test("timeLeft shows minutes under an hour, and <1m under a minute", () => {
  expect(timeLeft(at(42 * MIN), NOW)).toEqual({ label: "42m left", urgent: true });
  expect(timeLeft(at(30_000), NOW)).toEqual({ label: "<1m left", urgent: true });
  expect(timeLeft(at(0), NOW)).toEqual({ label: "<1m left", urgent: true });
});

test("timeLeft is null once expired or when the date is unparseable", () => {
  expect(timeLeft(at(-1), NOW)).toBeNull();
  expect(timeLeft("not-a-date", NOW)).toBeNull();
});
