import fs from "node:fs";
import fc from "fast-check";

const seed = Number(process.env.CANVAS_SEED || 20261231);
const palette = ["#1d4ed8", "#059669", "#dc2626", "#d97706", "#7c3aed", "#0f172a"];

const rectOpArb = fc.record({
  x: fc.integer({ min: 8, max: 580 }),
  y: fc.integer({ min: 8, max: 580 }),
  w: fc.integer({ min: 14, max: 64 }),
  h: fc.integer({ min: 14, max: 64 }),
  r: fc.integer({ min: 2, max: 10 }),
  color: fc.constantFrom(...palette),
  alpha: fc.constantFrom(1, 0.72, 0.45),
});

const tiledOps = fc.sample(rectOpArb, { seed, numRuns: 640 });
const shadowHeights = fc.sample(fc.integer({ min: 24, max: 160 }), {
  seed: seed + 1,
  numRuns: 10,
});
const subOffsets = fc.sample(fc.integer({ min: 0, max: 63 }), {
  seed: seed + 2,
  numRuns: 10,
});

const corpus = [
  {
    id: "v1-tiled-irrational",
    vector: "tiled-irrational-scale",
    ops: tiledOps,
    tx: 17.3,
    ty: 11.7,
    scale: Math.SQRT1_2,
  },
  {
    id: "v2-shadow-bands",
    vector: "nine-slice-shadow-cache",
    cards: shadowHeights.map((h, i) => ({
      x: 24 + (i % 5) * 94 + subOffsets[i] / 64,
      y: 28 + Math.floor(i / 5) * 210 + subOffsets[9 - i] / 64,
      w: 76,
      h,
      r: 12,
      blur: 8 + (i % 4) * 3,
      ox: (i % 3) + 0.25,
      oy: 2 + (i % 3) * 0.5,
      color: palette[i % palette.length],
    })),
  },
  {
    id: "v3-path2d-hittest",
    vector: "path2d-transform-hittest",
    tx: 64,
    ty: 48,
    sx: 2,
    sy: 2,
    probes: [
      { id: "inner-hole", x: 144, y: 128, rule: "evenodd", expected: false },
      { id: "inner-nonzero", x: 144, y: 128, rule: "nonzero", expected: true },
      { id: "ring-band", x: 100, y: 128, rule: "evenodd", expected: true },
      { id: "outside", x: 20, y: 20, rule: "nonzero", expected: false },
      { id: "bezier-stroke", x: 144, y: 224, kind: "stroke", expected: true },
      { id: "bezier-miss", x: 144, y: 260, kind: "stroke", expected: false },
    ],
  },
  {
    id: "v4-text-tabular-space",
    vector: "measure-text-trailing-space-tabular",
    base: "node",
    spaced: "node   ",
    narrowDigits: "1111.11",
    wideDigits: "8888.88",
    cjkShort: "画布",
    cjkLong: "画布渲染测试",
  },
  {
    id: "v5-clip-state-isolation",
    vector: "save-clip-restore-isolation",
    clipX: 64,
    clipY: 64,
    clipW: 256,
    clipH: 256,
  },
  {
    id: "v6-offscreen-blob",
    vector: "offscreen-convert-to-blob",
    size: 128,
    color: "#2563eb",
  },
];

fs.writeFileSync("corpus.json", JSON.stringify(corpus, null, 2) + "\n", "utf8");
console.log(`Generated corpus.json with seed=${seed}, cases=${corpus.length}, tiledOps=${tiledOps.length}`);
