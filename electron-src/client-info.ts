// Pure helpers for describing this client to the backend. Deliberately does
// not import `electron` so it can be unit tested under plain Node.

export type ReleaseChannel = "stable" | "beta" | "alpha";
export type Distribution = "direct" | "mas" | "msstore" | "snap" | "flatpak";
export type Platform = "macos" | "windows" | "linux";

export interface ClientInfo {
  launchId: string;
  appVersion: string;
  platform: Platform;
  osVersion: string;
  arch: string;
  releaseChannel: ReleaseChannel;
  distribution: Distribution;
}

export function releaseChannelFromVersion(version: string): ReleaseChannel {
  if (version.includes("-alpha")) return "alpha";
  if (version.includes("-beta")) return "beta";
  return "stable";
}

export function detectDistribution(flags: {
  mas: boolean;
  windowsStore: boolean;
  snap: boolean;
  flatpak: boolean;
}): Distribution {
  if (flags.mas) return "mas";
  if (flags.windowsStore) return "msstore";
  if (flags.snap) return "snap";
  if (flags.flatpak) return "flatpak";
  return "direct";
}

export function platformName(nodePlatform: string): Platform {
  if (nodePlatform === "darwin") return "macos";
  if (nodePlatform === "win32") return "windows";
  return "linux";
}
