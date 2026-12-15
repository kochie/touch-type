import { test, expect } from "@playwright/test";
import { isSupersededNavigation, loadErrorCode } from "../../electron-src/load-errors";

test("reads the net error name from a loadURL rejection", () => {
  expect(loadErrorCode(new Error("ERR_FAILED (-2) loading 'app://-'"))).toBe("ERR_FAILED");
  expect(loadErrorCode(new Error("ERR_ABORTED (-3) loading 'app://-/stats'"))).toBe("ERR_ABORTED");
});

test("ignores errors that aren't loadURL rejections", () => {
  expect(loadErrorCode(new Error("net::ERR_NETWORK_IO_SUSPENDED"))).toBeNull();
  expect(loadErrorCode(undefined)).toBeNull();
});

test("treats only ERR_ABORTED as a superseded navigation", () => {
  expect(isSupersededNavigation(new Error("ERR_ABORTED (-3) loading 'app://-/stats'"))).toBe(true);
  expect(isSupersededNavigation(new Error("ERR_FAILED (-2) loading 'app://-'"))).toBe(false);
});
