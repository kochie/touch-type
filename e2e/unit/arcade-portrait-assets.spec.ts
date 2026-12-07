import { createHash } from "node:crypto";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  ARCADE_ROSTER,
  hasArcadePortrait,
} from "../../renderer/src/components/avatars/arcade-roster";

import {
  ARCADE_ACTIVITIES,
  ARCADE_MOTIONS,
} from "../../renderer/src/components/avatars/arcade-motion";
import {
  ARCADE_HATS,
  hasCharacterHat,
} from "../../renderer/src/components/avatars/arcade-hats";

const art = join(process.cwd(), "renderer/public/avatars/arcade-club");

const originalDurations: Partial<Record<string, number>> = {
  ghost: 3200,
  nerd: 4200,
  goldbot: 5000,
};

test("cold characters resolve as normal equippable portraits", () => {
  expect(hasArcadePortrait("ice")).toBe(true);
  expect(hasArcadePortrait("snow")).toBe(true);
  expect(hasArcadePortrait("custom")).toBe(false);
});

for (const character of ARCADE_ROSTER) {
  const duration = originalDurations[character] ?? 4700;
  test(`${character} has a 128 px still and a looping idle`, () => {
    const still = readFileSync(join(art, `${character}.png`));
    expect(still.toString("ascii", 12, 16)).toBe("IHDR");
    expect([still.readUInt32BE(16), still.readUInt32BE(20)]).toEqual([
      128, 128,
    ]);

    const idle = readFileSync(join(art, `${character}.webp`));
    expect(idle.toString("ascii", 8, 12)).toBe("WEBP");
    let frames = 0;
    let loopMs = 0;
    let loopsForever = false;
    for (let i = 12; i + 8 <= idle.length;) {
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

test("every portrait supports all twenty character-specific hats", () => {
  expect(ARCADE_HATS).toHaveLength(20);
  expect(new Set(ARCADE_HATS).size).toBe(20);
  expect(hasCharacterHat("classic", "none")).toBe(false);
  expect(hasCharacterHat("missing", "beanie")).toBe(false);
  for (const face of ARCADE_ROSTER) {
    for (const hat of ARCADE_HATS) {
      expect(hasCharacterHat(face, hat), `${face}/${hat}`).toBe(true);
      const still = readFileSync(join(art, "hats", face, `${hat}.png`));
      expect(still.toString("ascii", 12, 16)).toBe("IHDR");
      expect([still.readUInt32BE(16), still.readUInt32BE(20)]).toEqual([
        128, 128,
      ]);
      // PNG color type 6 is RGBA: individual portraits keep their alpha channel.
      expect(still[25]).toBe(6);
    }
  }
});

test("all 400 portraits are distinct, visible and padded to avoid clipped hats", async () => {
  const hashes = new Set<string>();
  for (const face of ARCADE_ROSTER) {
    for (const hat of ARCADE_HATS) {
      const png = readFileSync(join(art, "hats", face, `${hat}.png`));
      hashes.add(createHash("sha256").update(png).digest("hex"));
      const { data } = await sharp(png)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let visible = 0;
      let edge = 0;
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const alpha = data[(y * 128 + x) * 4 + 3];
          if (alpha > 64) visible++;
          if (x === 0 || y === 0 || x === 127 || y === 127) edge += alpha;
        }
      }
      expect(visible, `${face}/${hat} contains artwork`).toBeGreaterThan(300);
      expect(edge, `${face}/${hat} has transparent edge padding`).toBe(0);
    }
  }
  expect(hashes.size).toBe(400);
});

test("all hat and bare-headed combinations have four registered animation sheets", async () => {
  let count = 0;
  for (const face of ARCADE_ROSTER) {
    for (const hat of ["none", ...ARCADE_HATS]) {
      for (const state of ARCADE_ACTIVITIES) {
        const stem = join(art, "hats", face, `${hat}-${state}`);
        const png = readFileSync(`${stem}.png`);
        expect(
          [png.readUInt32BE(16), png.readUInt32BE(20)],
          `${face}/${hat}/${state}`,
        ).toEqual([1024, 128]);
        if (hat === "beanie") {
          const webp = await sharp(
            join(
              process.cwd(),
              "docs/art-direction/animations",
              face,
              `${hat}-${state}.webp`,
            ),
            { animated: true },
          ).metadata();
          // WebP merges identical adjacent poses while retaining the full timing.
          expect(webp.pages).toBeGreaterThan(1);
          expect(webp.pages).toBeLessThanOrEqual(8);
          expect(webp.pageHeight).toBe(128);

          expect(webp.delay.reduce((sum, ms) => sum + ms, 0)).toBe(
            ARCADE_MOTIONS[state].total,
          );
          expect(webp.hasAlpha).toBe(true);
        }
        count++;
      }
    }
  }
  expect(count).toBe(1680);
});

test("bare and hatted characters keep identical feet and lower-body pixels", async () => {
  for (const face of ARCADE_ROSTER) {
    const base = await sharp(join(art, `${face}.png`))
      .extract({ left: 0, top: 108, width: 128, height: 20 })
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (const hat of ARCADE_HATS) {
      const body = await sharp(join(art, "hats", face, `${hat}.png`))
        .extract({ left: 0, top: 108, width: 128, height: 20 })
        .ensureAlpha()
        .raw()
        .toBuffer();
      expect(body.equals(base), `${face}/${hat} body stays in place`).toBe(
        true,
      );
    }
  }
});

test("idle sheets retain the same body scale and baseline as bare portraits", async () => {
  const mask = (rgba: Buffer) =>
    [...rgba].filter((_, i) => i % 4 === 3).map((a) => a > 64);
  for (const face of ARCADE_ROSTER) {
    const base = mask(
      await sharp(join(art, `${face}.png`))
        .extract({ left: 0, top: 108, width: 128, height: 20 })
        .ensureAlpha()
        .raw()
        .toBuffer(),
    );
    for (const hat of ["none", ...ARCADE_HATS]) {
      const body = mask(
        await sharp(join(art, "hats", face, `${hat}-idle.png`))
          .extract({ left: 0, top: 108, width: 128, height: 20 })
          .ensureAlpha()
          .raw()
          .toBuffer(),
      );
      const differences = body.filter((value, i) => value !== base[i]).length;
      expect(
        differences,
        `${face}/${hat} feet stay registered in animation`,
      ).toBeLessThanOrEqual(2);
    }
  }
});
