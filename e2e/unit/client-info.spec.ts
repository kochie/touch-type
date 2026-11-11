import { test, expect } from "@playwright/test";
import {
  releaseChannelFromVersion,
  detectDistribution,
  platformName,
} from "../../electron-src/client-info";

const none = { mas: false, windowsStore: false, snap: false, flatpak: false };

test.describe("releaseChannelFromVersion", () => {
  test("maps versions to channels", () => {
    expect(releaseChannelFromVersion("3.0.18")).toBe("stable");
    expect(releaseChannelFromVersion("2.1.0-beta.11")).toBe("beta");
    expect(releaseChannelFromVersion("3.1.0-alpha.2")).toBe("alpha");
    expect(releaseChannelFromVersion("garbage")).toBe("stable");
  });
});

test.describe("detectDistribution", () => {
  test("detects each distribution", () => {
    expect(detectDistribution(none)).toBe("direct");
    expect(detectDistribution({ ...none, mas: true })).toBe("mas");
    expect(detectDistribution({ ...none, windowsStore: true })).toBe("msstore");
    expect(detectDistribution({ ...none, snap: true })).toBe("snap");
    expect(detectDistribution({ ...none, flatpak: true })).toBe("flatpak");
  });
  test("mas wins over snap", () => {
    expect(detectDistribution({ ...none, mas: true, snap: true })).toBe("mas");
  });
});

test.describe("platformName", () => {
  test("maps node platforms", () => {
    expect(platformName("darwin")).toBe("macos");
    expect(platformName("win32")).toBe("windows");
    expect(platformName("linux")).toBe("linux");
    expect(platformName("freebsd")).toBe("linux");
  });
});
