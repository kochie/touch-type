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
  getArcadeMotion,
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
          if (face === "cat" && state === "idle") {
            expect(webp.pages ?? 1).toBe(1);
            expect(webp.height).toBe(128);
            expect(webp.hasAlpha).toBe(true);
            count++;
            continue;
          }
          expect(webp.pages).toBeGreaterThan(1);
          expect(webp.pages).toBeLessThanOrEqual(8);
          expect(webp.pageHeight).toBe(128);

          expect(webp.delay.reduce((sum, ms) => sum + ms, 0)).toBe(
            getArcadeMotion(face, state).total,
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


test("authored Cat blink changes only the eyes, and hatted Cat idles stay intact", async () => {
  const cell = (hat: string, frame: number) =>
    sharp(join(art, "hats", "cat", `${hat}-idle.png`))
      .extract({ left: frame * 128, top: 0, width: 128, height: 128 })
      .ensureAlpha().raw().toBuffer();
  const base = await cell("none", 0);
  const closed = await cell("none", 3);
  expect(closed.equals(base)).toBe(false);
  for (let i = 0; i < 128 * 128; i++) {
    const x = i % 128, y = Math.floor(i / 128);
    const eye = y >= 54 && y < 66 && ((x >= 42 && x < 56) || (x >= 65 && x < 79));
    if (!eye) {
      const start = i * 4;
      if (!closed.subarray(start, start + 4).equals(base.subarray(start, start + 4))) {
        throw new Error(`Cat moved a non-eye pixel at ${x},${y}`);
      }
    }
    if (closed[i * 4 + 3] !== base[i * 4 + 3]) {
      throw new Error(`Cat silhouette changed at ${x},${y}`);
    }
  }
  for (const hat of ARCADE_HATS) {
    const rest = await cell(hat, 0);
    for (let frame = 1; frame < 8; frame++) {
      expect((await cell(hat, frame)).equals(rest), hat).toBe(true);
    }
  }
});

test("every Ghost hat hovers as one unchanged sprite", async () => {
  const offsets = [0, -1, -2, -3, -4, -3, -2, -1];
  for (const hat of ["none", ...ARCADE_HATS]) {
    const still = await sharp(join(art, "hats", "ghost", `${hat}.png`))
      .ensureAlpha().raw().toBuffer();
    for (const [index, dy] of offsets.entries()) {
      const frame = await sharp(join(art, "hats", "ghost", `${hat}-idle.png`))
        .extract({left: index * 128, top: 0, width: 128, height: 128})
        .ensureAlpha().raw().toBuffer();
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const before = (y - dy) * 128 * 4 + x * 4;
        const after = (y * 128 + x) * 4;
        const alpha = still[before + 3] ?? 0;
        if (frame[after + 3] !== alpha) throw new Error(`${hat} shifted alpha at ${index}:${x},${y}`);
        if (alpha && !frame.subarray(after, after + 4).equals(still.subarray(before, before + 4))) {
          throw new Error(`${hat} changed a visible pixel at ${index}:${x},${y}`);
        }
      }
    }
  }
});

test("each idle starts from its shipped hat portrait and keeps a complete silhouette", async () => {
  const floats = new Set(["blaze", "ice", "sun", "torch"]);
  for (const face of ARCADE_ROSTER) {
    if (face === "cat" || face === "ghost") continue;
    for (const hat of ["none", ...ARCADE_HATS]) {
      const dir = join(art, "hats", face);
      const staticPortrait = await sharp(join(dir, `${hat}.png`)).ensureAlpha().raw().toBuffer();
      const sheet = await sharp(join(dir, `${hat}-idle.png`)).ensureAlpha().raw().toBuffer();
      let changed = false;
      for (let f = 0; f < 8; f++) {
        const dy = hat !== "none" && floats.has(face) ? [0,-1,-2,-3,-3,-2,-1,0][f] : 0;
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
          const src = ((y - dy) * 128 + x) * 4;
          const dst = (y * 1024 + f * 128 + x) * 4;
          const before = staticPortrait[src + 3] ?? 0;
          const after = sheet[dst + 3];
          if ((hat !== "none" || f === 0 || f === 7) && before !== after) {
            throw new Error(`${face}/${hat} changed silhouette at frame ${f}, ${x},${y}`);
          }
          if (before !== after || (before && (staticPortrait[src] !== sheet[dst] ||
              staticPortrait[src + 1] !== sheet[dst + 1] || staticPortrait[src + 2] !== sheet[dst + 2]))) {
            if (f === 0 || f === 7) throw new Error(`${face}/${hat} leaves its neutral portrait at rest`);
            changed = true;
          }
        }
      }
      expect(changed, `${face}/${hat} has an authored pose`).toBe(true);
    }
  }
});
