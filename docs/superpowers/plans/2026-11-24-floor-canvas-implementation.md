# 铺绘 · 悬浮地板设计台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-first web workbench for designing mixed-size square suspended-floor patterns, calculating material quantities and quotes, and exporting deliverables.

**Architecture:** React + TypeScript + Vite single-page app. A pure domain layer owns grid coordinates, tile placement, undo history, statistics and pricing; a Canvas 2D view handles rendering, zoom and pan; localStorage provides automatic project persistence.

**Tech Stack:** React 19, TypeScript, Vite, Canvas 2D, Vitest, plain CSS.

---

## File Structure

- `package.json` — scripts and dependencies.
- `index.html` — Vite entry document.
- `tsconfig.json` — strict TypeScript configuration.
- `src/main.tsx` — React entry point.
- `src/App.tsx` — workbench composition and application state.
- `src/types.ts` — domain types and defaults.
- `src/domain/grid.ts` — grid conversion, collision and placement helpers.
- `src/domain/stats.ts` — material, coverage and quote calculations.
- `src/domain/templates.ts` — built-in pattern generation.
- `src/domain/image.ts` — image sampling and palette quantization.
- `src/domain/export.ts` — JSON, CSV, PNG and printable quote export.
- `src/hooks/useProject.ts` — project state, history and autosave.
- `src/components/CanvasBoard.tsx` — canvas renderer and pointer interactions.
- `src/components/ToolRail.tsx` — drawing tools.
- `src/components/SettingsPanel.tsx` — field, grid, loss and quote settings.
- `src/components/PalettePanel.tsx` — colors and tile sizes.
- `src/components/StatsPanel.tsx` — real-time material and quote summary.
- `src/components/Header.tsx` — project title, save state, undo/redo and export.
- `src/components/ImportDialog.tsx` — image import and template controls.
- `src/styles.css` — responsive visual system.
- `src/domain/*.test.ts` — Vitest coverage for domain rules.

## Task 1: Scaffold the app

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `tsconfig.json`
- Create: `src/main.tsx`
- Create: `src/App.tsx`

- [ ] Create a Vite React TypeScript project with `react`, `react-dom`, `vite`, `typescript`, `vitest`.
- [ ] Add scripts: `dev`, `build`, `test`, `preview`.
- [ ] Enable strict TypeScript and JSX `react-jsx`.
- [ ] Render a temporary `<main>铺绘</main>` to confirm the toolchain.

Run: `npm install`
Run: `npm run dev`
Expected: Vite serves the app and the page displays `铺绘`.

## Task 2: Define the domain model

**Files:**
- Create: `src/types.ts`

- [ ] Define `FloorColor`, `TileSize`, `Tile`, `ProjectSettings`, `DesignProject`, `Tool`, `MaterialRow`.
- [ ] Define default colors, sizes and a `12m × 8m` sample project.
- [ ] Use base-grid integer coordinates for every tile.

```ts
export type Tool = 'brush' | 'eraser' | 'fill' | 'pan';

export type Tile = {
  id: string;
  x: number;
  y: number;
  sizeCells: number;
  colorId: string;
};

export type MaterialRow = {
  colorId: string;
  colorName: string;
  hex: string;
  sizeCells: number;
  sizeLabel: string;
  count: number;
  purchaseCount: number;
  areaSqm: number;
  unitPrice: number;
  subtotal: number;
};
```

## Task 3: Implement grid and placement rules

**Files:**
- Create: `src/domain/grid.ts`
- Test: `src/domain/grid.test.ts`

- [ ] Write failing tests for grid dimensions, bounds, intersection, placement and removal.
- [ ] Implement `getGridDimensions`, `isInside`, `tilesIntersect`, `removeIntersecting`, `placeTile`, `eraseAt`.

```ts
it('replaces an intersecting tile without leaving overlap', () => {
  const result = placeTile(
    [{ id: 'a', x: 0, y: 0, sizeCells: 2, colorId: 'green' }],
    { id: 'b', x: 1, y: 1, sizeCells: 2, colorId: 'blue' },
    { cols: 8, rows: 8 },
  );
  expect(result.map((tile) => tile.id)).toEqual(['b']);
});

it('rejects a tile outside the field', () => {
  expect(placeTile([], { id: 'a', x: 7, y: 7, sizeCells: 2, colorId: 'green' }, { cols: 8, rows: 8 })).toEqual([]);
});
```

Run: `npm test -- src/domain/grid.test.ts`
Expected: PASS.

## Task 4: Implement statistics and quote calculations

**Files:**
- Create: `src/domain/stats.ts`
- Test: `src/domain/stats.test.ts`

- [ ] Write failing tests for grouping, area, coverage, loss rounding and quote total.
- [ ] Implement `calculateStats` and `calculateQuote`.

```ts
it('rounds purchase quantity up per color and size', () => {
  const rows = calculateStats(projectWithThreeGreenTiles, 0.05);
  expect(rows[0].purchaseCount).toBe(4);
});
```

Rules:
1. Group by `colorId + sizeCells`.
2. Purchase count is `ceil(count × (1 + lossRate))`.
3. Unit price is `pricePerSqm × edgeM × edgeM`.
4. Quote total adds freight and installation.

Run: `npm test -- src/domain/stats.test.ts`
Expected: PASS.

## Task 5: Add project state, undo/redo and autosave

**Files:**
- Create: `src/hooks/useProject.ts`
- Test: `src/hooks/useProject.test.tsx`

- [ ] Write tests for applying a reversible tile change and restoring localStorage data.
- [ ] Implement `useProject` with past/present/future history capped at 80 entries.
- [ ] Debounce autosave by 400ms.
- [ ] Expose `updateSettings`, `setTiles`, `undo`, `redo`, `resetProject`, `renameProject`.

Run: `npm test -- src/hooks/useProject.test.tsx`
Expected: PASS.

## Task 6: Build the Canvas 2D board

**Files:**
- Create: `src/components/CanvasBoard.tsx`
- Test: `src/components/CanvasBoard.test.tsx`

- [ ] Write tests for coordinate conversion and zoom-around-cursor math.
- [ ] Implement canvas resizing with `ResizeObserver`.
- [ ] Draw field background, optional grid lines, tile borders and hover preview.
- [ ] Draw grid lines at screen-space `0.5 / 1 / 2px`.
- [ ] Implement wheel zoom centered on pointer.
- [ ] Implement `25% ~ 800%` zoom, fit-to-view, 100% zoom and pan.
- [ ] Implement brush drag, eraser drag and space/middle-button pan.
- [ ] Keep rendering data separate from viewport state.

Run: `npm test -- src/components/CanvasBoard.test.tsx`
Run: `npm run build`
Expected: Tests and build pass.

## Task 7: Compose the workbench UI

**Files:**
- Create: `src/components/Header.tsx`
- Create: `src/components/ToolRail.tsx`
- Create: `src/components/PalettePanel.tsx`
- Create: `src/components/SettingsPanel.tsx`
- Create: `src/components/StatsPanel.tsx`
- Modify: `src/App.tsx`

- [ ] Build the header with project name, autosave state, undo/redo and export menu.
- [ ] Build the left tool rail and color/size palette.
- [ ] Build right-side field settings with `12m × 8m` preset and base-cell selector.
- [ ] Add grid visibility toggle and `0.5 / 1 / 2px` segmented control.
- [ ] Add loss rate, freight and installation inputs.
- [ ] Show grouped material rows, total tiles, covered area, coverage and quote total.
- [ ] Connect every control to the project store.

## Task 8: Add image import and templates

**Files:**
- Create: `src/domain/image.ts`
- Create: `src/domain/templates.ts`
- Create: `src/components/ImportDialog.tsx`
- Test: `src/domain/image.test.ts`
- Test: `src/domain/templates.test.ts`

- [ ] Write failing tests for nearest palette color and template bounds.
- [ ] Implement PNG/JPG/WebP loading with a 20MB guard.
- [ ] Sample the image to the current grid dimensions.
- [ ] Quantize each sample to the nearest palette color.
- [ ] Optionally merge uniform `2×2` blocks into larger tiles.
- [ ] Implement checkerboard, track stripes, rainbow bands and geometric templates.
- [ ] Apply converted images and templates as one undoable action.

Run: `npm test -- src/domain/image.test.ts src/domain/templates.test.ts`
Expected: PASS.

## Task 9: Implement exports

**Files:**
- Create: `src/domain/export.ts`
- Test: `src/domain/export.test.ts`

- [ ] Write failing tests for CSV escaping and JSON round-trip.
- [ ] Export editable project JSON.
- [ ] Import project JSON with version and dimension validation.
- [ ] Export material CSV with UTF-8 BOM.
- [ ] Export quote as printable HTML.
- [ ] Export effect PNG and construction PNG from the current tile data.
- [ ] Keep export calculations identical to the live stats panel.

Run: `npm test -- src/domain/export.test.ts`
Expected: PASS.

## Task 10: Style and responsive behavior

**Files:**
- Create: `src/styles.css`
- Modify: `src/App.tsx`

- [ ] Use a light professional theme with blue primary actions and green financial summaries.
- [ ] Keep the canvas dominant and panels compact.
- [ ] Add hover, focus-visible, disabled and selected states.
- [ ] Support desktop widths down to 1100px and a stacked layout below 900px.
- [ ] Ensure long project names, table rows and toast messages do not overflow.

## Task 11: Verify the product

**Files:**
- Modify: any failing implementation file found during verification.

- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Start `npm run dev` and verify the golden path in a browser.
- [ ] Verify mixed-size painting, eraser, undo/redo, grid toggle, grid width, zoom and pan.
- [ ] Verify image conversion, one template, grouped statistics, quote calculation and all exports.
- [ ] Refresh the page and confirm project restoration.
- [ ] Check browser console for errors and test a narrow viewport.

## Self-Review

- The spec's mixed-size requirement maps to Tasks 2, 3, 6 and 7.
- The grid-line visibility and width requirement maps to Tasks 6 and 7.
- The zoom and pan requirement maps to Task 6.
- Manual drawing, image conversion and templates map to Tasks 6 and 8.
- Material, quote, effect/construction exports and editable projects map to Tasks 4, 5 and 9.
- Local-only deployment maps to Tasks 1 and 5.
- No cloud, arbitrary polygon or collaboration work is included.
