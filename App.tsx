import { Canvas, mount, OffscreenCanvas, Path2D, signal, Storage, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import corpus from "./corpus.json";

const W = 512;
const H = 512;

type AnyCase = (typeof corpus)[number];

function drawCase(cx: any, c: AnyCase, metrics: Record<string, unknown>) {
  cx.save();
  cx.fillStyle = "#ffffff";
  cx.fillRect(0, 0, W, H);
  cx.restore();

  if (c.id === "v1-tiled-irrational" && "ops" in c) {
    cx.save();
    cx.translate(c.tx, c.ty);
    cx.scale(c.scale, c.scale);
    for (const op of c.ops) {
      cx.globalAlpha = op.alpha;
      cx.fillStyle = op.color;
      cx.beginPath();
      cx.roundRect(op.x, op.y, op.w, op.h, op.r);
      cx.fill();
      cx.strokeStyle = "#0f172a";
      cx.lineWidth = 1;
      cx.stroke();
    }
    cx.restore();
    metrics.opCount = c.ops.length;
  } else if (c.id === "v2-shadow-bands" && "cards" in c) {
    for (const card of c.cards) {
      cx.save();
      cx.shadowColor = "rgba(15, 23, 42, 0.32)";
      cx.shadowBlur = card.blur;
      cx.shadowOffsetX = card.ox;
      cx.shadowOffsetY = card.oy;
      cx.fillStyle = card.color;
      cx.beginPath();
      cx.roundRect(card.x, card.y, card.w, card.h, card.r);
      cx.fill();
      cx.restore();
    }
    metrics.cardCount = c.cards.length;
  } else if (c.id === "v3-path2d-hittest" && "probes" in c) {
    cx.save();
    cx.translate(c.tx, c.ty);
    cx.scale(c.sx, c.sy);
    const ring = new Path2D("M0 0 H80 V80 H0 Z M20 20 H60 V60 H20 Z");
    cx.fillStyle = "#0284c7";
    cx.fill(ring, "evenodd");
    const curve = new Path2D("M0 88 C20 68, 60 108, 80 88");
    cx.strokeStyle = "#dc2626";
    cx.lineWidth = 6;
    cx.stroke(curve);
    const hits: Record<string, boolean> = {};
    for (const p of c.probes) {
      hits[p.id] =
        p.kind === "stroke"
          ? Boolean(cx.isPointInStroke(curve, p.x, p.y))
          : Boolean(cx.isPointInPath(ring, p.x, p.y, p.rule));
    }
    cx.restore();
    metrics.hitTests = hits;
  } else if (c.id === "v4-text-tabular-space" && "spaced" in c) {
    cx.save();
    cx.font = "16px sans-serif";
    const baseW = cx.measureText(c.base).width;
    const spacedW = cx.measureText(c.spaced).width;
    cx.fontVariantNumeric = "tabular-nums";
    const narrowW = cx.measureText(c.narrowDigits).width;
    const wideW = cx.measureText(c.wideDigits).width;
    const cjkShortW = cx.measureText(c.cjkShort).width;
    const cjkLongW = cx.measureText(c.cjkLong).width;
    cx.restore();
    metrics.trailingSpacePositive = spacedW > baseW;
    metrics.tabularEqual = Math.abs(wideW - narrowW) <= 0.5;
    metrics.cjkMonotonic = cjkLongW > cjkShortW;
    metrics.widths = { baseW, spacedW, narrowW, wideW, cjkShortW, cjkLongW };
    // Pure-geometry marker (no platform font rasterization on PNG area)
    cx.fillStyle = metrics.trailingSpacePositive && metrics.tabularEqual ? "#16a34a" : "#dc2626";
    cx.fillRect(64, 64, 384, 384);
  } else if (c.id === "v5-clip-state-isolation" && "clipW" in c) {
    cx.save();
    cx.lineWidth = 7;
    cx.globalAlpha = 0.35;
    cx.beginPath();
    cx.rect(c.clipX, c.clipY, c.clipW, c.clipH);
    cx.clip();
    cx.fillStyle = "#7c3aed";
    cx.fillRect(0, 0, W, H);
    cx.restore();
    metrics.restoredLineWidth = cx.lineWidth;
    metrics.restoredAlpha = cx.globalAlpha;
    cx.fillStyle = "#0f172a";
    cx.fillRect(360, 360, 80, 80);
  } else if (c.id === "v6-offscreen-blob" && "size" in c) {
    cx.fillStyle = c.color;
    cx.fillRect(32, 32, 256, 256);
    cx.fillStyle = "#f59e0b";
    cx.beginPath();
    cx.arc(160, 160, 72, 0, Math.PI * 2);
    cx.fill();
  }
}

function App() {
  const active = signal<AnyCase | null>(null);
  const readyId = signal("loading");

  Storage.getItem("caseId").then(async (id) => {
    const found = corpus.find((item) => item.id === id) ?? corpus[0];
    if (found.id === "v6-offscreen-blob" && "size" in found) {
      const metrics: Record<string, unknown> = { caseId: found.id, vector: found.vector };
      try {
        const off = new OffscreenCanvas(found.size, found.size);
        const ocx = off.getContext("2d");
        ocx.fillStyle = found.color;
        ocx.fillRect(0, 0, found.size, found.size);
        const blob = await off.convertToBlob({ type: "image/png" });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        metrics.offscreenBytes = bytes.length;
        metrics.offscreenPngMagic =
          bytes.length >= 8 &&
          bytes[0] === 0x89 &&
          bytes[1] === 0x50 &&
          bytes[2] === 0x4e &&
          bytes[3] === 0x47;
      } catch (err) {
        metrics.offscreenPngMagic = false;
        metrics.error = String(err);
      }
      await Storage.setItem("metrics", JSON.stringify(metrics));
    }
    active.set(found);
  });

  return (
    <View style={{ width: W, height: H + 32, backgroundColor: "#ffffff" }}>
      <Canvas
        style={{ width: W, height: H }}
        draw={(cx) => {
          const c = active();
          if (!c) return;
          const metrics: Record<string, unknown> = { caseId: c.id, vector: c.vector };
          drawCase(cx, c, metrics);
          if (c.id === "v6-offscreen-blob") {
            readyId.set(c.id);
          } else {
            void Storage.setItem("metrics", JSON.stringify(metrics)).then(() => {
              readyId.set(c.id);
            });
          }
        }}
      />
      <View style={{ width: W, height: 32, justifyContent: "center", paddingLeft: 10 }}>
        <Text>{`ready:${readyId()}`}</Text>
      </View>
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
