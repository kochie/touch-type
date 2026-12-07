export const ARCADE_ROSTER = [
  "classic", "cool", "fierce", "chill", "nerd", "robot", "alien", "zombie",
  "ghost", "dog", "cat", "goldbot", "ember", "torch", "blaze", "inferno",
  "phoenix", "sun", "ice", "snow",
] as const;

const portraits = new Set<string>(ARCADE_ROSTER);
export function hasArcadePortrait(face: string) {
  return portraits.has(face);
}
