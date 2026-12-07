import { hasArcadePortrait } from "./arcade-roster";

/** Row-major order of each character's authored 5 × 4 production atlas. */
export const ARCADE_HATS = [
  "beanie",
  "cap",
  "headband",
  "cowboy",
  "laurels",
  "crown",
  "ninja",
  "keycap",
  "goggles",
  "scholar",
  "beret",
  "alpine",
  "nordic",
  "pith",
  "grandmaster",
  "tophat",
  "wizard",
  "viking",
  "halo",
  "samurai",
] as const;

const hats = new Set<string>(ARCADE_HATS);

export function hasCharacterHat(face: string, hat: string) {
  return hasArcadePortrait(face) && hats.has(hat);
}
