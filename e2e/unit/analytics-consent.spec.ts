import { test, expect } from "@playwright/test";
import {
  isAnalyticsConsentResolved,
  maySyncSettingsToCloud,
  mergeAnalyticsOptOut,
} from "../../renderer/src/lib/analytics-consent";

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

test.describe("maySyncSettingsToCloud", () => {
  test("no write for a signed-in user before their cloud settings resolve", () => {
    expect(maySyncSettingsToCloud({ userId: "a", cloudResolvedUserId: null })).toBe(false);
  });
  test("no write for a new user while the previous user's resolution lingers", () => {
    expect(maySyncSettingsToCloud({ userId: "b", cloudResolvedUserId: "a" })).toBe(false);
  });
  test("writes after the same user resolves (row or no row)", () => {
    expect(maySyncSettingsToCloud({ userId: "a", cloudResolvedUserId: "a" })).toBe(true);
  });
  test("signed out: nothing to sync", () => {
    expect(maySyncSettingsToCloud({ userId: null, cloudResolvedUserId: null })).toBe(false);
  });
});

test.describe("mergeAnalyticsOptOut", () => {
  test("local opt-out wins over a cloud default of true", () => {
    expect(mergeAnalyticsOptOut(false, true)).toBe(false);
  });
  test("cloud opt-out wins over local true", () => {
    expect(mergeAnalyticsOptOut(true, false)).toBe(false);
  });
  test("both on stays on", () => {
    expect(mergeAnalyticsOptOut(true, true)).toBe(true);
  });
  test("both off stays off", () => {
    expect(mergeAnalyticsOptOut(false, false)).toBe(false);
  });
});
