import fs from "node:fs";
import path from "node:path";
import fc from "fast-check";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const GEO_W = 512;
const GEO_H = 512;
const SELF_DIFF_MAX = 0.002;
const CROSS_DIFF_MAX = 0.005;

export function cropAndNormalizeGeometry(png) {
  const scale = Math.max(1, Math.round(png.width / GEO_W));
  const out = new PNG({ width: GEO_W, height: GEO_H });
  for (let y = 0; y < GEO_H; y++) {
    for (let x = 0; x < GEO_W; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let dy = 0; dy < scale; dy++) {
        const sy = y * scale + dy;
        if (sy >= png.height) continue;
        for (let dx = 0; dx < scale; dx++) {
          const sx = x * scale + dx;
          if (sx >= png.width) continue;
          const idx = (sy * png.width + sx) * 4;
          r += png.data[idx];
          g += png.data[idx + 1];
          b += png.data[idx + 2];
          a += png.data[idx + 3];
          n++;
        }
      }
      const oidx = (y * GEO_W + x) * 4;
      out.data[oidx] = Math.round(r / n);
      out.data[oidx + 1] = Math.round(g / n);
      out.data[oidx + 2] = Math.round(b / n);
      out.data[oidx + 3] = Math.round(a / n);
    }
  }
  return out;
}

export function diffPngBuffers(bufA, bufB, threshold = 0.05) {
  const imgA = cropAndNormalizeGeometry(PNG.sync.read(bufA));
  const imgB = cropAndNormalizeGeometry(PNG.sync.read(bufB));
  const diff = new PNG({ width: GEO_W, height: GEO_H });
  const mismatched = pixelmatch(imgA.data, imgB.data, diff.data, GEO_W, GEO_H, {
    threshold,
    includeAA: false,
  });
  return {
    mismatched,
    ratio: mismatched / (GEO_W * GEO_H),
    diffPng: PNG.sync.write(diff),
  };
}

export function shrinkMinimalOps(ops, predicate, seed = 20261231) {
  if (!Array.isArray(ops) || ops.length === 0) return [];
  let best = ops;
  try {
    fc.assert(
      fc.property(fc.subarray(ops, { minLength: 1 }), (subset) => {
        if (predicate(subset)) {
          if (subset.length < best.length) best = subset;
          return false;
        }
        return true;
      }),
      { seed, numRuns: 64 }
    );
  } catch {
    // fast-check throws on counterexample after shrinking
  }
  return best;
}

function readMetricsJsonl(filePath) {
  const out = new Map();
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && obj.caseId) out.set(obj.caseId, obj);
    } catch {
      // ignore malformed log line
    }
  }
  return out;
}

export function compareArtifacts({ artifactsDir, corpusPath, findingsDir }) {
  fs.mkdirSync(findingsDir, { recursive: true });
  const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
  const caseById = new Map(corpus.map((c) => [c.id, c]));
  const targets = fs.existsSync(artifactsDir)
    ? fs
        .readdirSync(artifactsDir)
        .filter((d) => d.startsWith("target-") && fs.statSync(path.join(artifactsDir, d)).isDirectory())
        .sort()
    : [];

  const findings = [];
  const metricsByTarget = new Map();
  for (const dirName of targets) {
    const tName = dirName.replace(/^target-/, "");
    const metrics = readMetricsJsonl(path.join(artifactsDir, dirName, "metrics.jsonl"));
    metricsByTarget.set(tName, metrics);

    for (const [caseId, m] of metrics.entries()) {
      if (caseId === "v4-text-tabular-space") {
        if (m.trailingSpacePositive === false || m.tabularEqual === false || m.cjkMonotonic === false) {
          findings.push({
            id: `${tName}-${caseId}-text-metrics`,
            title: `${tName}: measureText invariant failed`,
            vector: caseId,
            tier: "tier1",
            targets: [tName],
            candidate_files: ["crates/nsh-core/src/canvas.rs", "crates/nsh-js/src/canvas/metrics.rs"],
            summary: JSON.stringify(m),
            minimal_repro_tsx: `cx.font = "16px sans-serif"; cx.fontVariantNumeric = "tabular-nums"; /* ${JSON.stringify(m.widths ?? {})} */`,
          });
        }
      }
      if (caseId === "v5-clip-state-isolation") {
        if (m.restoredLineWidth !== 1 || m.restoredAlpha !== 1) {
          findings.push({
            id: `${tName}-${caseId}-state-leak`,
            title: `${tName}: save/clip/restore leaked canvas state`,
            vector: caseId,
            tier: "tier1",
            targets: [tName],
            candidate_files: ["crates/nsh-core/src/canvas.rs"],
            summary: `restoredLineWidth=${m.restoredLineWidth}, restoredAlpha=${m.restoredAlpha}`,
            minimal_repro_tsx: `cx.save(); cx.lineWidth = 7; cx.globalAlpha = 0.35; cx.clip(); cx.restore(); // lineWidth=${m.restoredLineWidth}`,
          });
        }
      }
      if (caseId === "v6-offscreen-blob" && m.offscreenPngMagic === false) {
        findings.push({
          id: `${tName}-${caseId}-bad-png`,
          title: `${tName}: OffscreenCanvas.convertToBlob() did not return PNG bytes`,
          vector: caseId,
          tier: "tier1",
          targets: [tName],
          candidate_files: ["crates/nsh-js/src/canvas/offscreen.rs"],
          summary: `offscreenBytes=${m.offscreenBytes}, offscreenPngMagic=${m.offscreenPngMagic}`,
          minimal_repro_tsx: `const off = new OffscreenCanvas(128, 128); const b = await off.convertToBlob({ type: "image/png" });`,
        });
      }
      if (caseId === "v3-path2d-hittest" && m.hitTests) {
        const c = caseById.get(caseId);
        for (const p of c?.probes ?? []) {
          const got = m.hitTests[p.id];
          if (typeof got === "boolean" && got !== p.expected) {
            findings.push({
              id: `${tName}-${caseId}-${p.id}`,
              title: `${tName}: Path2D hit-test mismatch on ${p.id}`,
              vector: caseId,
              tier: "tier1",
              targets: [tName],
              candidate_files: ["crates/nsh-core/src/canvas/hit.rs"],
              summary: `probe=${p.id} expected=${p.expected} got=${got}`,
              minimal_repro_tsx: `cx.translate(64, 48); cx.scale(2, 2); // probe ${p.id} (${p.x}, ${p.y}) expected ${p.expected}, got ${got}`,
            });
          }
        }
      }
    }

    // Tier-1 same-host self-differential: NSH_CANVAS_TILES=1 vs 0
    const tiledPath = path.join(artifactsDir, dirName, "out", "v1-tiled-irrational.png");
    const noTilesPath = path.join(artifactsDir, dirName, "out-notiles", "v1-tiled-irrational.png");
    if (fs.existsSync(tiledPath) && fs.existsSync(noTilesPath)) {
      const res = diffPngBuffers(fs.readFileSync(tiledPath), fs.readFileSync(noTilesPath), 0.05);
      if (res.ratio > SELF_DIFF_MAX) {
        fs.writeFileSync(path.join(findingsDir, `selfdiff-${tName}-v1.png`), res.diffPng);
        const c = caseById.get("v1-tiled-irrational");
        const shrunk = shrinkMinimalOps(c?.ops ?? [], (subset) => subset.length >= 2);
        findings.push({
          id: `${tName}-v1-tiles-selfdiff`,
          title: `${tName}: TiledCanvas differs from non-tiled rendering`,
          vector: "v1-tiled-irrational",
          tier: "tier1",
          targets: [tName],
          candidate_files: ["crates/nsh-core/src/canvas/tiles.rs"],
          summary: `NSH_CANVAS_TILES=1 vs 0 diff ratio ${(res.ratio * 100).toFixed(3)}% (${res.mismatched} px)`,
          minimal_repro_tsx: `cx.translate(${c?.tx}, ${c?.ty}); cx.scale(${c?.scale}, ${c?.scale}); // shrunk sample ops=${shrunk.length}`,
        });
      }
    }
  }

  // Tier-2 cross-target geometry diff against web oracle
  const oracleDir = path.join(artifactsDir, "target-web", "out");
  if (fs.existsSync(oracleDir)) {
    for (const dirName of targets) {
      const tName = dirName.replace(/^target-/, "");
      if (tName === "web") continue;
      for (const c of corpus) {
        const refFile = path.join(oracleDir, `${c.id}.png`);
        const curFile = path.join(artifactsDir, dirName, "out", `${c.id}.png`);
        if (!fs.existsSync(refFile) || !fs.existsSync(curFile)) continue;
        const res = diffPngBuffers(fs.readFileSync(refFile), fs.readFileSync(curFile), 0.1);
        if (res.ratio > CROSS_DIFF_MAX) {
          fs.writeFileSync(path.join(findingsDir, `diff-web-vs-${tName}-${c.id}.png`), res.diffPng);
          findings.push({
            id: `web-vs-${tName}-${c.id}`,
            title: `${tName} diverges from web oracle on ${c.id}`,
            vector: c.id,
            tier: "tier2",
            targets: ["web", tName],
            candidate_files: [`crates/nsh-platform-${tName}/src/canvas.rs`],
            summary: `pixelmatch(includeAA=false) ratio ${(res.ratio * 100).toFixed(3)}% (${res.mismatched} px)`,
            minimal_repro_tsx: `// Open case "${c.id}" on --target web vs --target ${tName} with fontScale: 1`,
          });
        }
      }
    }
  }

  const report = {
    generated_at: new Date().toISOString(),
    targets: targets.map((d) => d.replace(/^target-/, "")),
    finding_count: findings.length,
    findings,
  };
  fs.writeFileSync(path.join(findingsDir, "findings.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = compareArtifacts({
    artifactsDir: process.env.ARTIFACTS_DIR || "artifacts",
    corpusPath: process.env.CORPUS_PATH || "corpus.json",
    findingsDir: process.env.FINDINGS_DIR || "findings",
  });
  console.log(JSON.stringify({ targets: report.targets, finding_count: report.finding_count }));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "## NSH Canvas Differential Report",
      `- Targets: \`${report.targets.join(", ") || "none"}\``,
      `- Findings: **${report.finding_count}**`,
      ...report.findings.map((f) => `- [${f.tier}] \`${f.id}\`: ${f.title} — ${f.summary}`),
    ];
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", "utf8");
  }
}
