// Register hat portraits against the character's original torso/feet, never its hat.
const sharp = require("sharp");
const fs = require("node:fs/promises");
const path = require("node:path");
const rigs = require("./avatar-rigs.json");
const ROOT = path.join(__dirname, "..");
const ART = path.join(ROOT, "renderer/public/avatars/arcade-club");
const DOCS = path.join(ROOT, "docs/art-direction");
const MANIFEST = path.join(__dirname, "avatar-registered-rigs.json");
const HATS = [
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
async function pixels(file) {
  return sharp(file).ensureAlpha().raw().toBuffer();
}
function bounds(data) {
  let minX = 128,
    minY = 128,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++)
      if (data[(y * 128 + x) * 4 + 3] > 64) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
  return { minX, minY, maxX, maxY };
}
function register(reference, source) {
  const rf = bounds(reference).maxY,
    sf = bounds(source).maxY;
  // The lower torso, legs and feet have the same costume in every variant.
  // The top of the image and the headwear never contribute to the fit.
  const samples = [];
  for (let y = rf - 36; y <= rf; y++)
    for (let x = 12; x < 116; x++) {
      const at = (y * 128 + x) * 4;
      samples.push({
        x,
        y,
        a: reference[at + 3] / 255,
        r: reference[at],
        g: reference[at + 1],
        b: reference[at + 2],
      });
    }
  function score(scale, dx, stride) {
    let sum = 0;
    for (let i = 0; i < samples.length; i += stride) {
      const p = samples[i];
      const x = Math.round((p.x - 64 - dx) / scale + 64),
        y = Math.round((p.y - rf) / scale + sf);
      const at = (y * 128 + x) * 4,
        a = x < 0 || x >= 128 || y < 0 || y >= 128 ? 0 : source[at + 3] / 255;
      sum += Math.abs(p.a - a) * 1.7;
      if (p.a > 0.25 && a > 0.25)
        sum +=
          ((Math.abs(p.r - source[at]) +
            Math.abs(p.g - source[at + 1]) +
            Math.abs(p.b - source[at + 2])) /
            765) *
          0.6;
    }
    return sum;
  }
  let best = { scale: 1, dx: 0, score: Infinity };
  for (let scale = 0.8; scale <= 1.65; scale += 0.04)
    for (let dx = -12; dx <= 12; dx++) {
      const s = score(scale, dx, 4);
      if (s < best.score) best = { scale, dx, score: s };
    }
  const coarse = best;
  best = { ...best, score: Infinity };
  for (
    let scale = coarse.scale - 0.04;
    scale <= coarse.scale + 0.04;
    scale += 0.005
  )
    for (let dx = coarse.dx - 1; dx <= coarse.dx + 1; dx += 0.25) {
      const s = score(scale, dx, 1);
      if (s < best.score) best = { scale, dx, score: s };
    }
  return { ...best, sourceFloor: sf, referenceFloor: rf };
}
function warp(data, fit, viewScale) {
  const out = Buffer.alloc(128 * 128 * 4);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const sx = Math.round(((x - 64) / viewScale - fit.dx) / fit.scale + 64);
      const sy = Math.round(
        (y - 120) / (viewScale * fit.scale) + fit.sourceFloor,
      );
      if (sx >= 0 && sx < 128 && sy >= 0 && sy < 128)
        data.copy(
          out,
          (y * 128 + x) * 4,
          (sy * 128 + sx) * 4,
          (sy * 128 + sx) * 4 + 4,
        );
    }
  return out;
}
function accessory(hat, r, g, b) {
  if (hat === "samurai")
    return (r > g * 1.35 && r > b * 1.2) || (r > 130 && g > 85 && b < g * 0.7);
  if (hat === "ninja") return Math.max(r, g, b) < 85;
  if (hat === "headband") return b > r * 0.9 && b > g * 1.3;
  if (hat === "goggles") return r > g * 1.15 && g > b * 1.2;
  return false;
}
async function build(face, manifest) {
  const originals = path.join(DOCS, "unhatted");
  await fs.mkdir(originals, { recursive: true });
  const original = path.join(originals, face + ".png");
  try {
    await fs.access(original);
  } catch {
    await fs.copyFile(path.join(ART, face + ".png"), original);
  }
  const base = await pixels(original),
    raw = {};
  for (const hat of HATS)
    raw[hat] = await pixels(path.join(DOCS, "cuts", face, hat + ".png"));
  const fits = {};
  for (const hat of HATS) fits[hat] = register(base, raw[hat]);
  const rf = bounds(base).maxY;
  // One shared camera leaves room for the tallest hat for both bare and hatted art.
  let extent = rf - bounds(base).minY,
    halfWidth = Math.max(64 - bounds(base).minX, bounds(base).maxX - 64);
  for (const hat of HATS) {
    const b = bounds(raw[hat]),
      f = fits[hat];
    extent = Math.max(extent, (f.sourceFloor - b.minY) * f.scale);
    halfWidth = Math.max(
      halfWidth,
      Math.abs((b.minX - 64) * f.scale + f.dx),
      Math.abs((b.maxX - 64) * f.scale + f.dx),
    );
  }
  const viewScale = Math.min(112 / extent, 56 / halfWidth);
  const refFit = { scale: 1, dx: 0, sourceFloor: rf };
  const canonical = warp(base, refFit, viewScale);
  const beanie = fits.beanie,
    old = rigs[face];
  const X = (x) => 64 + viewScale * ((x - 64) * beanie.scale + beanie.dx);
  const Y = (y) => 120 + viewScale * ((y - beanie.sourceFloor) * beanie.scale);
  const rig = {
    ...old,
    neck: Math.round(Y(old.neck)),
    hip: Math.round(Y(old.hip)),
    armL: X(old.armL),
    armR: X(old.armR),
  };
  if (old.eyes) {
    rig.eyes = old.eyes.map(X);
    rig.eyeY = Math.round(Y(old.eyeY));
  }
  // Keep a single original body under each bespoke head. Feet, torso and costume
  // consequently stay pixel-identical when a player changes their hat.
  const join = rig.neck;
  const out = path.join(ART, "hats", face);
  await fs.mkdir(out, { recursive: true });
  const write = (file, data) =>
    sharp(data, { raw: { width: 128, height: 128, channels: 4 } })
      .png()
      .toFile(file);
  await write(path.join(ART, face + ".png"), canonical);
  await write(path.join(out, "none.png"), canonical);
  for (const hat of HATS) {
    const head = warp(raw[hat], fits[hat], viewScale),
      result = Buffer.from(canonical);
    head.copy(result, 0, 0, join * 128 * 4);
    // Preserve hanging headwear beside the neck without bringing a second body.
    for (let y = join; y < Math.min(join + 10, 128); y++)
      for (let x = 0; x < 128; x++) {
        if (Math.abs(x - 64) < 12) continue;
        const i = (y * 128 + x) * 4;
        if (
          head[i + 3] > 64 &&
          accessory(hat, head[i], head[i + 1], head[i + 2])
        )
          head.copy(result, i, i, i + 4);
      }
    await write(path.join(out, hat + ".png"), result);
  }
  manifest[face] = {
    rig,
    viewScale,
    baseline: 120,
    bodyJoin: join,
    bodyStableFrom: join + 10,
    fits,
  };
  console.log(
    `${face}: body registered at (${64}, 120), shared camera ${viewScale.toFixed(3)}`,
  );
}
(async () => {
  let manifest = {};
  try {
    manifest = JSON.parse(await fs.readFile(MANIFEST, "utf8"));
  } catch {}
  for (const face of process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(rigs))
    await build(face, manifest);
  await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
