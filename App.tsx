import { Canvas, createAnimatedValue, mount, OffscreenCanvas, Path2D, signal, Storage, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import corpus from "./corpus.json";

const W = 512;
const H = 512;
type AnyCase = (typeof corpus)[number];

function fillBg(cx: any) {
  cx.save();
  cx.fillStyle = "#ffffff";
  cx.fillRect(0, 0, W, H);
  cx.restore();
}

function drawTiled(cx: any, c: any, panX: any, panY: any, zoom: any, pulse: any, metrics: Record<string, unknown>) {
  // CRITICAL: ZERO paint/clip/transform ops before cx.translate(panX, panY) so tiles.rs:pan_zoom activates TiledCanvas.
  cx.translate(panX, panY);
  cx.scale(zoom, zoom);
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
  cx.globalAlpha = 0.85;
  cx.fillStyle = "#dc2626";
  cx.fillRect(pulse, 24, 96, 96);
  cx.fillStyle = "#16a34a";
  cx.fillRect(246, 246, 28, 28);
  metrics.roundRectCount = c.ops.length;
  metrics.opCount = c.ops.length * 8;
}

function drawBlade2(cx: any, metrics: Record<string, unknown>) {
  fillBg(cx);
  const pNegRR = new Path2D();
  pNegRR.roundRect(240, 120, -100, -80, [40, 0, 20, 0]);
  const pClampRR = new Path2D();
  pClampRR.roundRect(20, 160, 60, 40, [40, 40, 10, 10]);
  const pArcAcute = new Path2D();
  pArcAcute.moveTo(20, 260);
  pArcAcute.arcTo(120, 260, 40, 300, 10);
  const pArcCol = new Path2D();
  pArcCol.moveTo(20, 340);
  pArcCol.arcTo(80, 340, 140, 340, 20);
  const pArcR0 = new Path2D();
  pArcR0.moveTo(20, 400);
  pArcR0.arcTo(80, 400, 80, 450, 0);
  const pSvgArcL = new Path2D("M 270 220 A 50 28 35 1 0 350 260 Z");
  const pSvgArcS = new Path2D("M 270 360 A 50 28 35 0 1 350 400 Z");
  const pSvgImp = new Path2D("M 380 40 460 40 460 120 380 120 Z");
  const pSvgZL = new Path2D("M 380 160 L 420 160 L 420 200 Z L 480 200");
  const pUnitBox = new Path2D("M0 0 H40 V40 H0 Z");
  const hits: Record<string, boolean> = {};
  cx.fillStyle = "#dc2626";
  cx.fill(pNegRR);
  hits["rr-neg-tl-corner"] = Boolean(cx.isPointInPath(pNegRR, 150, 50));
  hits["rr-neg-br-corner"] = Boolean(cx.isPointInPath(pNegRR, 230, 110));
  hits["rr-neg-center"] = Boolean(cx.isPointInPath(pNegRR, 190, 80));

  cx.fill(pClampRR);
  hits["rr-clamp-tl-out"] = Boolean(cx.isPointInPath(pClampRR, 25, 165));
  hits["rr-clamp-center"] = Boolean(cx.isPointInPath(pClampRR, 50, 180));

  cx.strokeStyle = "#0f172a";
  cx.lineWidth = 6;
  cx.stroke(pArcAcute);
  hits["arcto-acute-tip-out"] = Boolean(cx.isPointInStroke(pArcAcute, 118, 260));
  hits["arcto-acute-seg"] = Boolean(cx.isPointInStroke(pArcAcute, 60, 260));
  cx.stroke(pArcCol);
  hits["arcto-collinear-on"] = Boolean(cx.isPointInStroke(pArcCol, 50, 340));
  hits["arcto-collinear-after"] = Boolean(cx.isPointInStroke(pArcCol, 115, 340));
  cx.stroke(pArcR0);
  hits["arcto-r0-on"] = Boolean(cx.isPointInStroke(pArcR0, 50, 400));
  hits["arcto-r0-after"] = Boolean(cx.isPointInStroke(pArcR0, 80, 430));

  cx.fillStyle = "#2563eb";
  cx.fill(pSvgArcL);
  hits["svg-arc-large-in"] = Boolean(cx.isPointInPath(pSvgArcL, 280, 260));
  hits["svg-arc-large-out"] = Boolean(cx.isPointInPath(pSvgArcL, 350, 205));
  cx.fillStyle = "#16a34a";
  cx.fill(pSvgArcS);
  hits["svg-arc-small-in"] = Boolean(cx.isPointInPath(pSvgArcS, 315, 375));
  hits["svg-arc-small-out"] = Boolean(cx.isPointInPath(pSvgArcS, 280, 410));

  cx.fillStyle = "#7c3aed";
  cx.fill(pSvgImp);
  hits["svg-implicit-ml-in"] = Boolean(cx.isPointInPath(pSvgImp, 420, 80));
  hits["svg-implicit-ml-out"] = Boolean(cx.isPointInPath(pSvgImp, 365, 80));
  cx.strokeStyle = "#d97706";
  cx.stroke(pSvgZL);
  hits["svg-z-then-l-on"] = Boolean(cx.isPointInStroke(pSvgZL, 430, 180));
  hits["svg-z-then-l-off"] = Boolean(cx.isPointInStroke(pSvgZL, 465, 170));

  cx.save();
  cx.translate(20, 20);
  cx.scale(2, 2);
  cx.beginPath();
  cx.moveTo(0, 0);
  cx.lineTo(40, 0);
  cx.lineTo(40, 40);
  cx.closePath();
  cx.restore();
  cx.fillStyle = "#0891b2";
  cx.fill();
  hits["ctm-saved-in"] = Boolean(cx.isPointInPath(60, 40));
  hits["ctm-saved-out"] = Boolean(cx.isPointInPath(10, 10));
  hits["ctm-restored-path-in"] = Boolean(cx.isPointInPath(pUnitBox, 20, 20));
  hits["ctm-restored-path-out"] = Boolean(cx.isPointInPath(pUnitBox, 60, 40));
  metrics.hitTests = hits;
}

function drawBlade3(cx: any, c: any) {
  fillBg(cx);
  for (let i = 0; i < c.quads.length; i++) {
    const q = c.quads[i];
    cx.save();
    cx.beginPath();
    if (i < 3) {
      cx.rect(q.cx - 104, q.cy - 104, 208, 208);
      cx.rect(q.cx - 28, q.cy - 28, 56, 56);
    } else {
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * 4 * Math.PI) / 5;
        const px = q.cx + Math.cos(a) * 98;
        const py = q.cy + Math.sin(a) * 98;
        if (k === 0) cx.moveTo(px, py);
        else cx.lineTo(px, py);
      }
      cx.closePath();
    }
    cx.clip("evenodd");
    cx.globalAlpha = q.alpha;
    const g = cx.createRadialGradient(q.x0, q.y0, q.r0, q.cx, q.cy, q.r1);
    g.addColorStop(0, "#fef08a");
    g.addColorStop(0.5, i === 3 ? "rgba(14,165,233,0.4)" : "#ef4444");
    g.addColorStop(1, "#1e3a8a");
    cx.fillStyle = g;
    cx.fillRect(q.cx - 112, q.cy - 112, 224, 224);
    cx.restore();
  }
}

function drawCase(cx: any, c: AnyCase, slots: any, metrics: Record<string, unknown>) {
  if (c.id.startsWith("b1-tiled-")) {
    drawTiled(cx, c, slots.panX, slots.panY, slots.zoom, slots.pulse, metrics);
  } else if (c.id === "b2-hit-path2d-edge") {
    drawBlade2(cx, metrics);
  } else if (c.id === "b3-radial-evenodd-alpha" && "quads" in c) {
    drawBlade3(cx, c);
  } else if (c.id === "b4-shadow-9slice-boundary" && "cards" in c) {
    fillBg(cx);
    for (const card of c.cards) {
      cx.save();
      cx.shadowColor = `rgba(15, 23, 42, ${card.alpha})`;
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
  } else if (c.id === "v4-text-tabular-space" && "spaced" in c) {
    fillBg(cx);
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
    cx.fillStyle = metrics.trailingSpacePositive && metrics.tabularEqual ? "#16a34a" : "#dc2626";
    cx.fillRect(64, 64, 384, 384);
  } else if (c.id === "v6-offscreen-blob" && "size" in c) {
    fillBg(cx);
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
  const panX = createAnimatedValue(17.3);
  const panY = createAnimatedValue(11.7);
  const zoom = createAnimatedValue(0.8);
  const pulse = createAnimatedValue(0);
  const slots = { panX, panY, zoom, pulse };
  let scheduled = false;

  Storage.getItem("caseId").then(async (id) => {
    const found = corpus.find((item) => item.id === id) ?? corpus[0];
    if ("panX0" in found) {
      panX.set(found.panX0);
      panY.set(found.panY0);
      zoom.set(found.zoom0);
      pulse.set(found.pulse0);
    }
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
          bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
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
        style={{ width: W, height: H, backgroundColor: "#ffffff" }}
        draw={(cx) => {
          const c = active();
          if (!c) return;
          const metrics: Record<string, unknown> = { caseId: c.id, vector: c.vector };
          drawCase(cx, c, slots, metrics);
          const finish = () => {
            if (c.id === "v6-offscreen-blob") readyId.set(c.id);
            else void Storage.setItem("metrics", JSON.stringify(metrics)).then(() => readyId.set(c.id));
          };
          if (c.id.startsWith("b1-tiled-") && !scheduled) {
            scheduled = true;
            if ("step2" in c && c.step2) {
              setTimeout(() => {
                panX.set(c.panX1);
                panY.set(c.panY1);
                zoom.set(c.zoom1);
                pulse.set(c.pulse1);
                metrics.step2Applied = true;
                setTimeout(finish, 380);
              }, 260);
            } else {
              setTimeout(finish, 380);
            }
          } else {
            finish();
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
