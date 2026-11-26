import { test, expect } from "@playwright/test";
import { trackFunnelEvent } from "../../renderer/src/lib/analytics";

test("calls the tracker with the event name", () => {
  const seen: string[] = [];
  trackFunnelEvent("first_test_completed", (name) => {
    seen.push(name);
  });
  expect(seen).toEqual(["first_test_completed"]);
});

test("swallows tracker errors", () => {
  expect(() =>
    trackFunnelEvent("signin_nudge_shown", () => {
      throw new Error("boom");
    }),
  ).not.toThrow();
});
