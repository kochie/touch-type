// Usage: node tools/extract-hat-atlas.cjs character source.png
// Locate the twenty figures by alpha components instead of assuming exact grid
// lines: generated atlases have small spacing variations between rows.
const sharp = require("sharp");
const fs = require("node:fs/promises");
const path = require("node:path");
const hats = [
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
];
async function main() {
  const [character, source] = process.argv.slice(2);
  if (!/^[a-z]+$/.test(character ?? "") || !source)
    throw new Error("Supply character and source atlas");
  const meta = await sharp(source).metadata();
  if (!meta.hasAlpha) throw new Error("Atlas must have transparency");
  const {
    data,
    info: { width, height },
  } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const seen = new Uint8Array(width * height);
  const components = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || data[start * 4 + 3] < 64) continue;
    const queue = [start];
    seen[start] = 1;
    let minX = width,
      minY = height,
      maxX = 0,
      maxY = 0;
    for (let j = 0; j < queue.length; j++) {
      const at = queue[j],
        x = at % width,
        y = Math.floor(at / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const next = ny * width + nx;
          if (!seen[next] && data[next * 4 + 3] >= 64) {
            seen[next] = 1;
            queue.push(next);
          }
        }
    }
    if (queue.length >= 8)
      components.push({ minX, minY, maxX, maxY, area: queue.length });
  }
  components.sort((a, b) => b.area - a.area);
  const bodies = components.slice(0, 20);
  if (bodies.length !== 20 || bodies[19].area < 500)
    throw new Error("Could not locate twenty complete characters");
  bodies.sort((a, b) => a.minY + a.maxY - (b.minY + b.maxY));
  const ordered = [];
  for (let row = 0; row < 4; row++)
    ordered.push(
      ...bodies
        .slice(row * 5, row * 5 + 5)
        .sort((a, b) => a.minX + a.maxX - (b.minX + b.maxX)),
    );
  const bounds = ordered.map((b) => ({ ...b }));
  // Detached halos, pom-poms and flames belong to the nearest character body.
  for (const part of components.slice(20)) {
    const cx = (part.minX + part.maxX) / 2,
      cy = (part.minY + part.maxY) / 2;
    const distances = ordered.map((b) =>
      Math.hypot(
        Math.max(b.minX - cx, 0, cx - b.maxX),
        Math.max(b.minY - cy, 0, cy - b.maxY),
      ),
    );
    const closest = distances.indexOf(Math.min(...distances));
    // Ignore isolated generation specks far from a character's silhouette.
    if (distances[closest] > Math.min(width / 5, height / 4) * 0.25) continue;
    const b = bounds[closest];
    b.minX = Math.min(b.minX, part.minX);
    b.maxX = Math.max(b.maxX, part.maxX);
    b.minY = Math.min(b.minY, part.minY);
    b.maxY = Math.max(b.maxY, part.maxY);
  }
  const padded = bounds.map((b) => ({
    left: Math.max(0, b.minX - 2),
    top: Math.max(0, b.minY - 2),
    right: Math.min(width, b.maxX + 3),
    bottom: Math.min(height, b.maxY + 3),
  }));
  const scale = Math.min(
    116 / Math.max(...padded.map((b) => b.right - b.left)),
    116 / Math.max(...padded.map((b) => b.bottom - b.top)),
  );
  const out = path.join("docs/art-direction/cuts", character);
  await fs.mkdir(out, { recursive: true });
  for (let i = 0; i < 20; i++) {
    const b = padded[i],
      w = b.right - b.left,
      h = b.bottom - b.top;
    const targetWidth = Math.max(1, Math.round(w * scale)),
      targetHeight = Math.max(1, Math.round(h * scale));
    const portrait = await sharp(source)
      .extract({ left: b.left, top: b.top, width: w, height: h })
      .resize(targetWidth, targetHeight, { kernel: "nearest" })
      .png()
      .toBuffer();
    await sharp({
      create: {
        width: 128,
        height: 128,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: portrait,
          left: Math.floor((128 - targetWidth) / 2),
          top: 124 - targetHeight,
        },
      ])
      .png()
      .toFile(path.join(out, hats[i] + ".png"));
  }
  console.log(`Extracted ${hats.length} complete portraits for ${character}`);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
