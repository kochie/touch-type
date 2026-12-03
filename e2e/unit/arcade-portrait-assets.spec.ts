import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ARCADE_CONCEPTS, ARCADE_ROSTER, hasArcadePortrait } from "../../renderer/src/components/avatars/arcade-roster";

const art = join(process.cwd(), "renderer/public/avatars/arcade-club");

const originalDurations: Partial<Record<string, number>> = { ghost: 3200, nerd: 4200, goldbot: 5000 };

test("cold character concepts do not resolve as equippable portraits", () => {
  for (const { face } of ARCADE_CONCEPTS) expect(hasArcadePortrait(face)).toBe(false);
  expect(hasArcadePortrait("custom")).toBe(false);
});

for (const character of [...ARCADE_ROSTER, ...ARCADE_CONCEPTS.map(({ face }) => face)]) {
  const duration = originalDurations[character] ?? 4700;
  test(`${character} has a 128 px still and a looping idle`, () => {
    const still = readFileSync(join(art, `${character}.png`));
    expect(still.toString("ascii", 12, 16)).toBe("IHDR");
    expect([still.readUInt32BE(16), still.readUInt32BE(20)]).toEqual([128, 128]);

    const idle = readFileSync(join(art, `${character}.webp`));
    expect(idle.toString("ascii", 8, 12)).toBe("WEBP");
    let frames = 0;
    let loopMs = 0;
    let loopsForever = false;
    for (let i = 12; i + 8 <= idle.length; ) {
      const chunk = idle.toString("ascii", i, i + 4);
      const length = idle.readUInt32LE(i + 4);
      const data = i + 8;
      expect(data + length).toBeLessThanOrEqual(idle.length);
      if (chunk === "ANIM") loopsForever = idle.readUInt16LE(data + 4) === 0;
      if (chunk === "ANMF") {
        frames++;
        loopMs += idle.readUIntLE(data + 12, 3);
      }
      i = data + length + (length % 2);
    }
    expect(frames).toBeGreaterThan(1);
    expect(loopMs).toBe(duration);
    expect(loopsForever).toBe(true);
  });
}
