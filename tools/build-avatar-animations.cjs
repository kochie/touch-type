// Bake character-specific cutout rigs into PNG sheets and animated review WebPs.
// Usage: node tools/build-avatar-animations.cjs [classic cat ice ...]
const sharp = require("sharp");
const fs = require("node:fs/promises");
const path = require("node:path");
const registration = require("./avatar-registered-rigs.json");
const rigs = Object.fromEntries(
  Object.entries(registration).map(([face, entry]) => [face, entry.rig]),
);
const timings = require("../renderer/src/components/avatars/arcade-timings.json");
const hats = [
  "none",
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
const art = path.join(__dirname, "../renderer/public/avatars/arcade-club/hats");
const previews = path.join(__dirname, "../docs/art-direction/animations");
function pose(state, i, r) {
  const wave = Math.sin((i * Math.PI) / 4),
    beat = i % 2 ? 1 : -1;
  if (state === "idle")
    return {
      dy: r.floating ? Math.round(wave * 1.5) : 0,
      headY: Math.round(-Math.max(0, wave)),
      headR: wave * 0.6,
      left: wave * 0.8,
      right: -wave * 0.8,
      blink: i === 3 || i === 4,
      breath: 1 + Math.max(0, wave) * 0.015,
    };
  if (state === "typing")
    return {
      dy: 0,
      headY: 1,
      headR: Math.round(wave) * 0.5,
      left: -24 + beat * 9,
      right: 24 + beat * 9,
      blink: false,
      breath: 1,
    };
  if (state === "victory") {
    const lift = [0, 30, 75, 100, 105, 90, 40, 0][i];
    return {
      dy: [0, 1, -2, -3, -3, -2, 0, 0][i],
      headY: 0,
      headR: wave,
      left: lift,
      right: -lift,
      blink: false,
      breath: 1,
      effect: i > 1 && i < 7,
    };
  }
  const slump = [0, 1, 2, 3, 3, 2, 1, 0][i];
  return {
    dy: slump,
    headY: slump,
    headR: slump * 0.7,
    left: -slump * 2,
    right: slump * 2,
    blink: slump === 3,
    breath: 1,
  };
}
function render(source, r, state, i) {
  const p = pose(state, i, r),
    a = r.armL,
    b = r.armR,
    n = r.neck,
    h = r.hip;
  const image = `<image href="data:image/png;base64,${source}" width="128" height="128"/>`;
  // Render continuous torso behind arm pivots to avoid holes when arms lift.
  const defs = `<defs><clipPath id="head"><rect width="128" height="${n}"/></clipPath><clipPath id="torso"><rect x="${a - 2}" y="${n}" width="${b - a + 4}" height="${h - n}"/></clipPath><clipPath id="feet"><rect y="${h}" width="128" height="${128 - h}"/></clipPath><clipPath id="left"><rect y="${n}" width="${a}" height="${h - n}"/></clipPath><clipPath id="right"><rect x="${b}" y="${n}" width="${128 - b}" height="${h - n}"/></clipPath></defs>`;
  const eyes =
    p.blink && r.eyes
      ? r.eyes
          .map(
            (x) =>
              `<rect x="${x - 4}" y="${r.eyeY - 4}" width="8" height="9" fill="${r.skin}"/><path d="M${x - 3} ${r.eyeY + 1}h6" stroke="${r.screen ? "#89e7f0" : "#211e30"}" stroke-width="2"/>`,
          )
          .join("")
      : "";
  const fx = p.effect
    ? Array.from(
        { length: 10 },
        (_, j) =>
          `<rect x="${15 + ((j * 19 + i * 3) % 98)}" y="${8 + ((j * 11 + i * 4) % 48)}" width="2" height="2" fill="${["#fbbf24", "#c4b5fd", "#6ee7b7"][j % 3]}"/>`,
      ).join("")
    : "";
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">${defs}<g transform="translate(0 ${p.dy})"><g clip-path="url(#feet)">${image}</g><g transform="translate(64 ${h}) scale(1 ${p.breath}) translate(-64 -${h})"><g clip-path="url(#torso)">${image}</g><g transform="rotate(${p.left} ${a} ${n + 3})"><g clip-path="url(#left)">${image}</g></g><g transform="rotate(${p.right} ${b} ${n + 3})"><g clip-path="url(#right)">${image}</g></g></g><g transform="translate(0 ${p.headY}) rotate(${p.headR} 64 ${n})"><g clip-path="url(#head)">${image}${eyes}</g></g>${fx}</g></svg>`,
  );
}
async function build(face) {
  const r = rigs[face];
  if (!r) throw Error("Unknown rig " + face);
  await fs.mkdir(path.join(previews, face), { recursive: true });
  for (const hat of hats) {
    const source = (
      await fs.readFile(path.join(art, face, hat + ".png"))
    ).toString("base64");
    for (const state of Object.keys(timings)) {
      // Protect the approved full-frame masters from the rigged exporter.
      if (state === "idle" && (face === "cat" || face === "ghost")) continue;
      const frames = [];
      for (let i = 0; i < 8; i++)
        frames.push(
          await sharp(render(source, r, state, i))
            .png()
            .toBuffer(),
        );
      await sharp({
        create: {
          width: 1024,
          height: 128,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite(frames.map((input, i) => ({ input, left: i * 128, top: 0 })))
        .png({ palette: true, colours: 256, dither: 0, effort: 7 })
        .toFile(path.join(art, face, `${hat}-${state}.png`));
      if (hat === "beanie") {
        const { data } = await sharp({
          create: {
            width: 128,
            height: 1024,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          },
        })
          .composite(
            frames.map((input, i) => ({ input, left: 0, top: i * 128 })),
          )
          .raw()
          .toBuffer({ resolveWithObject: true });
        await sharp(data, {
          raw: { width: 128, height: 1024, channels: 4, pageHeight: 128 },
        })
          .webp({ lossless: true, loop: 0, delay: timings[state] })
          .toFile(path.join(previews, face, `${hat}-${state}.webp`));
      }
    }
  }
  console.log(`${face}: 20 hats + bare head × 4 states × 8 frames exported`);
}
(async () => {
  for (const face of process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(rigs))
    await build(face);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
