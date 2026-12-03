// The two concepts have art and idles, but do not have equip IDs or unlock rules.
export const ARCADE_CONCEPTS = [
  { face: "ice", name: "Ice" },
  { face: "snow", name: "Snow" },
] as const;

export type ArcadeConcept = (typeof ARCADE_CONCEPTS)[number];

export const ARCADE_ROSTER = [
  "classic", "cool", "fierce", "chill", "nerd", "robot", "alien", "zombie",
  "ghost", "dog", "cat", "goldbot", "ember", "torch", "blaze", "inferno",
  "phoenix", "sun",
] as const;

const portraits = new Set<string>(ARCADE_ROSTER);
export function hasArcadePortrait(face: string) {
  return portraits.has(face);
}
