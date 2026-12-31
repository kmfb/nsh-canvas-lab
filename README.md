# nsh-canvas-lab

Cross-platform differential testing harness for [Native Shell (`nsh`)](https://github.com/longbridge/nsh) 2D `<Canvas>` and `TiledCanvas`.

Runs entirely on GitHub-hosted runners (`ubuntu-latest`, `windows-latest`, `macos-latest`) via [`native-shell/setup-nsh`](https://github.com/native-shell/setup-nsh) across 5 rendering backends (`web`, `linux`, `gpui`, `windows`, `macos`) with zero local Rust compilation.

## Test Vectors

1. `v1-tiled-irrational` — 640 `roundRect`/stroke ops under `translate(17.3, 11.7)` + `scale(1/√2)` (activates `TiledCanvas`, compared against `NSH_CANVAS_TILES=0` on the same host).
2. `v2-shadow-bands` — Same-width, variable-height rounded cards with subpixel (`1/64 px`) offsets stressing the 9-slice `shadowBlur` mask cache.
3. `v3-path2d-hittest` — `Path2D` SVG cubic Bézier and `evenodd`/`nonzero` ring hit-tests under `translate` + `scale`.
4. `v4-text-tabular-space` — `measureText` invariants for trailing spaces, `tabular-nums`, and CJK monotonicity.
5. `v5-clip-state-isolation` — Nested `save()` / `clip()` / `globalAlpha` / `lineWidth` / `restore()` isolation.
6. `v6-offscreen-blob` — `OffscreenCanvas.convertToBlob({ type: "image/png" })` PNG magic-byte verification.

## Differential Tiers

- **Tier 1 (Zero-noise)**: invariant booleans, `isPointInPath` / `isPointInStroke` consensus, and same-host `NSH_CANVAS_TILES=1` vs `0` self-differential.
- **Tier 2 (Geometry-only cross-target)**: integer DPI normalization (`2x` Retina → `1x` 512×512) + `pixelmatch({ includeAA: false })` against the `web` W3C oracle.

Output is written to `findings/findings.json` (plus diff PNGs).
