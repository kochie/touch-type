import { test, expect } from "@playwright/test";
import { isAnalyticsConsentResolved } from "../../renderer/src/lib/analytics-consent";

const base = {
  authLoading: false,
  userId: null,
  localLoaded: true,
  cloudResolvedUserId: null,
};

test.describe("isAnalyticsConsentResolved", () => {
  test("unresolved until local settings load", () => {
    expect(isAnalyticsConsentResolved({ ...base, localLoaded: false })).toBe(false);
  });
  test("unresolved while auth is loading, even with no user yet", () => {
    expect(isAnalyticsConsentResolved({ ...base, authLoading: true })).toBe(false);
  });
  test("signed out after auth finished: resolved", () => {
    expect(isAnalyticsConsentResolved(base)).toBe(true);
  });
  test("signed in: unresolved until cloud fetch succeeds", () => {
    expect(isAnalyticsConsentResolved({ ...base, userId: "a" })).toBe(false);
    expect(
      isAnalyticsConsentResolved({ ...base, userId: "a", cloudResolvedUserId: "a" }),
    ).toBe(true);
  });
  test("user switch: previous user's resolution does not count", () => {
    expect(
      isAnalyticsConsentResolved({ ...base, userId: "b", cloudResolvedUserId: "a" }),
    ).toBe(false);
  });
});
