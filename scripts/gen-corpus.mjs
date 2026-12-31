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

// 200 roundRects * (fill + stroke + style ops) >= 1200 ops >> MIN_TILED_OPS (512)
const tiledOps = fc.sample(rectOpArb, { seed, numRuns: 220 });

// Blade 4: exact 9-slice threshold heights + 1/64 px subpixel offsets
const row1Heights = [48, 50, 51, 52, 56, 72];
const row1Offsets = [0, 1 / 64, 0.25, 0.375, 0.5, 63 / 64];
const row2Heights = [56, 68, 70, 86, 112];
const row2Offsets = [0, 1 / 64, 0.25, 0.75, 63 / 64];
const row3Heights = [35, 37, 38, 42, 64, 96];
const row3Offsets = [0.125, 0.375, 0.625, 0.875, 1 / 64, 63 / 64];

const shadowCards = [
  ...row1Heights.map((h, i) => ({
    x: 16 + i * 82 + row1Offsets[i],
    y: 24 + row1Offsets[5 - i],
    w: 66,
    h,
    r: 12,
    blur: 8,
    ox: 0.25,
    oy: 3.25,
    alpha: 0.45,
    color: palette[i % palette.length],
  })),
  ...row2Heights.map((h, i) => ({
    x: 18 + i * 98 + row2Offsets[i],
    y: 164 + row2Offsets[4 - i],
    w: 76,
    h,
    r: 10,
    blur: 14,
    ox: 1.5,
    oy: 4.25,
    alpha: 0.38,
    color: palette[(i + 2) % palette.length],
  })),
  ...row3Heights.map((h, i) => ({
    x: 16 + i * 82 + row3Offsets[i],
    y: 356 + row3Offsets[5 - i],
    w: 66,
    h,
    r: 8,
    blur: 6,
    ox: 0.375,
    oy: 2.125,
    alpha: 0.48,
    color: palette[(i + 4) % palette.length],
  })),
];

const corpus = [
  {
    id: "b1-tiled-panzoom",
    vector: "tiled-panzoom-slot-irrational",
    ops: tiledOps,
    panX0: 17.3,
    panY0: 11.7,
    zoom0: 0.8,
    pulse0: 0,
    panX1: 17.3,
    panY1: 11.7,
    zoom1: 0.8,
    pulse1: 0,
    step2: false,
  },
  {
    id: "b1-tiled-step2",
    vector: "tiled-panzoom-damage-step2",
    ops: tiledOps,
    panX0: 17.3,
    panY0: 11.7,
    zoom0: 0.8,
    pulse0: 0,
    panX1: 29.7,
    panY1: 19.3,
    zoom1: 0.8,
    pulse1: 180,
    step2: true,
  },
  {
    id: "b1-tiled-step2-fresh",
    vector: "tiled-panzoom-damage-step2-control",
    ops: tiledOps,
    panX0: 29.7,
    panY0: 19.3,
    zoom0: 0.8,
    pulse0: 180,
    panX1: 29.7,
    panY1: 19.3,
    zoom1: 0.8,
    pulse1: 180,
    step2: false,
  },
  {
    id: "b2-hit-path2d-edge",
    vector: "hit-rs-path2d-edge-oracle",
    probes: [
      { id: "rr-neg-tl-corner", x: 150, y: 50, checkPixel: true, expectedPixelPainted: true },
      { id: "rr-neg-br-corner", x: 230, y: 110, checkPixel: true, expectedPixelPainted: false },
      { id: "rr-neg-center", x: 190, y: 80, checkPixel: true, expectedPixelPainted: true },
      { id: "rr-clamp-tl-out", x: 25, y: 165, checkPixel: true, expectedPixelPainted: false },
      { id: "rr-clamp-center", x: 50, y: 180, checkPixel: true, expectedPixelPainted: true },
      { id: "arcto-acute-tip-out", x: 118, y: 260, checkPixel: true, expectedPixelPainted: false },
      { id: "arcto-acute-seg", x: 60, y: 260, checkPixel: true, expectedPixelPainted: true },
      { id: "arcto-collinear-on", x: 50, y: 340, checkPixel: true, expectedPixelPainted: true },
      { id: "arcto-collinear-after", x: 115, y: 340, checkPixel: true, expectedPixelPainted: false },
      { id: "arcto-r0-on", x: 50, y: 400, checkPixel: true, expectedPixelPainted: true },
      { id: "arcto-r0-after", x: 80, y: 430, checkPixel: true, expectedPixelPainted: false },
      { id: "svg-arc-large-in", x: 280, y: 260, checkPixel: true },
      { id: "svg-arc-large-out", x: 350, y: 205, checkPixel: true },
      { id: "svg-arc-small-in", x: 315, y: 375, checkPixel: true },
      { id: "svg-arc-small-out", x: 280, y: 410, checkPixel: true },
      { id: "svg-implicit-ml-in", x: 420, y: 80, checkPixel: true, expectedPixelPainted: true },
      { id: "svg-implicit-ml-out", x: 365, y: 80, checkPixel: true, expectedPixelPainted: false },
      { id: "svg-z-then-l-on", x: 430, y: 180, checkPixel: true, expectedPixelPainted: true },
      { id: "svg-z-then-l-off", x: 465, y: 170, checkPixel: true, expectedPixelPainted: false },
      { id: "ctm-saved-in", x: 60, y: 40, checkPixel: true, expectedPixelPainted: true },
      { id: "ctm-saved-out", x: 10, y: 10, checkPixel: true, expectedPixelPainted: false },
      { id: "ctm-restored-path-in", x: 20, y: 20, checkPixel: false },
      { id: "ctm-restored-path-out", x: 60, y: 40, checkPixel: false },
    ],
  },
  {
    id: "b3-radial-evenodd-alpha",
    vector: "offcenter-radial-evenodd-alpha",
    quads: [
      { cx: 128, cy: 128, x0: 166, y0: 148, r0: 36, r1: 88, alpha: 0.7 },
      { cx: 384, cy: 128, x0: 432, y0: 152, r0: 40, r1: 88, alpha: 0.85 },
      { cx: 128, cy: 384, x0: 96, y0: 408, r0: 88, r1: 24, alpha: 0.65 },
      { cx: 384, cy: 384, x0: 384, y0: 384, r0: 30, r1: 88, alpha: 0.55 },
    ],
  },
  {
    id: "b4-shadow-9slice-boundary",
    vector: "shadow-9slice-threshold-subpixel",
    cards: shadowCards,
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
    id: "v6-offscreen-blob",
    vector: "offscreen-convert-to-blob",
    size: 128,
    color: "#2563eb",
  },
];

fs.writeFileSync("corpus.json", JSON.stringify(corpus, null, 2) + "\n", "utf8");
console.log(
  `Generated corpus.json with seed=${seed}, cases=${corpus.length}, tiledRoundRects=${tiledOps.length}, shadowCards=${shadowCards.length}`
);
