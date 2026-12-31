import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { compareArtifacts, diffPngBuffers, shrinkMinimalOps } from "./compare.mjs";

function makeSolidPng(width, height, r, g, b, stripe = false) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const isStripe = stripe && x >= Math.floor(width / 2) && x < Math.floor(width / 2) + Math.max(8, Math.floor(width / 32));
      png.data[idx] = isStripe ? 255 : r;
      png.data[idx + 1] = isStripe ? 0 : g;
      png.data[idx + 2] = isStripe ? 0 : b;
      png.data[idx + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nsh-canvas-lab-selftest-"));
try {
  // 1. Verify Retina 2x (1024x1088) normalizes cleanly against 1x (512x544)
  const buf1x = makeSolidPng(512, 544, 240, 240, 240, false);
  const buf2x = makeSolidPng(1024, 1088, 240, 240, 240, false);
  const cleanRes = diffPngBuffers(buf1x, buf2x);
  assert.equal(cleanRes.mismatched, 0, "1x vs 2x Retina identical solid PNG must have 0 diff");

  // 2. Verify synthetic tile-seam stripe is detected
  const seam2x = makeSolidPng(1024, 1088, 240, 240, 240, true);
  const seamRes = diffPngBuffers(buf1x, seam2x);
  assert.ok(seamRes.ratio > 0.002, `expected seam ratio > 0.002, got ${seamRes.ratio}`);

  // 3. Verify fast-check shrinking finds minimal failing subset
  const ops = Array.from({ length: 20 }, (_, i) => ({ id: i, bad: i === 7 }));
  const shrunk = shrinkMinimalOps(ops, (subset) => subset.some((item) => item.bad));
  assert.ok(shrunk.length <= 2 && shrunk.some((item) => item.bad), `unexpected shrunk=${JSON.stringify(shrunk)}`);

  // 4. Verify compareArtifacts detects Tier-1 self-diff, step2-vs-fresh, and hit.rs vs Chromium pixel
  const art = path.join(tmp, "artifacts");
  fs.mkdirSync(path.join(art, "target-macos", "out"), { recursive: true });
  fs.mkdirSync(path.join(art, "target-macos", "out-notiles"), { recursive: true });
  fs.mkdirSync(path.join(art, "target-web", "out"), { recursive: true });
  fs.writeFileSync(path.join(art, "target-macos", "out", "b1-tiled-panzoom.png"), seam2x);
  fs.writeFileSync(path.join(art, "target-macos", "out-notiles", "b1-tiled-panzoom.png"), buf2x);
  fs.writeFileSync(path.join(art, "target-macos", "out", "b1-tiled-step2.png"), seam2x);
  fs.writeFileSync(path.join(art, "target-macos", "out", "b1-tiled-step2-fresh.png"), buf2x);
  fs.writeFileSync(path.join(art, "target-web", "out", "b1-tiled-panzoom.png"), buf1x);
  fs.writeFileSync(path.join(art, "target-web", "out", "b2-hit-path2d-edge.png"), makeSolidPng(512, 544, 255, 255, 255, false));
  fs.writeFileSync(
    path.join(art, "target-web", "metrics.jsonl"),
    JSON.stringify({ caseId: "b2-hit-path2d-edge", hitTests: { "rr-neg-tl-corner": true } }) + "\n"
  );
  fs.writeFileSync(
    path.join(art, "target-macos", "metrics.jsonl"),
    JSON.stringify({ caseId: "b2-hit-path2d-edge", hitTests: { "rr-neg-tl-corner": false } }) + "\n"
  );
  const corpusPath = path.resolve("corpus.json");
  const report = compareArtifacts({
    artifactsDir: art,
    corpusPath,
    findingsDir: path.join(tmp, "findings"),
  });
  assert.ok(report.finding_count >= 4, `expected >= 4 findings, got ${report.finding_count}`);
  console.log("SELFTEST PASS", JSON.stringify({ findings: report.finding_count, shrunk_len: shrunk.length }));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
