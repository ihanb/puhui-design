# 单一地板单元实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将铺绘改为单规格地板设计工具，一块地板对应一个画布单元，场地按地板规格向下对齐，彻底移除底格和混铺倍率模型。

**Architecture:** 项目使用 v2 数据模型，地板只保存 `col / row / colorId`；`venue.ts` 统一负责米、厘米和完整行列换算，`tiles.ts` 统一负责单格铺装与编辑。画布、图片、模板、统计和导出都读取同一套场地布局，旧 v1 项目通过显式迁移窗口转换。

**Tech Stack:** React 19、TypeScript 5.7、Vite 5、Vitest 2、Testing Library、Canvas 2D。

**Repository note:** 当前目录不是 Git 仓库，因此本计划不包含提交步骤。

---

## 文件结构

- `src/types.ts`：v2 项目、地板、场地设置和统计类型。
- `src/domain/venue.ts`：场地向下取整、完整行列和尺寸标签。
- `src/domain/tiles.ts`：单格铺装、填充、框选、移动和粘贴。
- `src/domain/stats.ts`：分颜色用料和报价。
- `src/domain/image.ts`：一个像素对应一块地板。
- `src/domain/templates.ts`：单格图案模板。
- `src/domain/migration.ts`：v1 项目迁移。
- `src/domain/export.ts`：v2 JSON 校验、CSV、报价和 PNG。
- `src/hooks/useProject.ts`：v2 自动保存、历史记录和迁移状态。
- `src/components/SettingsPanel.tsx`：唯一地板规格、场地输入和地板分隔线。
- `src/components/PalettePanel.tsx`：仅保留颜色相关操作。
- `src/components/CanvasBoard.tsx`：单格画布渲染和编辑。
- `src/components/ProjectMigrationDialog.tsx`：旧项目规格选择与确认。
- `src/App.tsx`：组合新模型、切换确认和导入迁移。
- `src/styles.css`：新控件样式和旧尺寸列表样式清理。

## 执行约定

1. 每个任务先写测试并运行到预期失败，再写实现。
2. 每个任务只运行该任务涉及的测试；全部任务完成后运行完整测试和构建。
3. 不使用 Git 提交、推送或分支操作。
4. 旧 `grid.ts` 和旧测试保留到迁移完成，最后统一删除，避免中途丢失参照。
5. 所有场地尺寸最终必须满足 `widthM * 100 == cols * tileSizeCm`，长度同理。

---

### Task 1: 建立 v2 类型与场地换算

**Files:**
- Modify: `src/types.ts`
- Create: `src/domain/venue.ts`
- Create: `src/domain/venue.test.ts`
- Modify: `src/types.test.ts`

- [ ] **Step 1: 写场地换算失败测试**

创建 `src/domain/venue.test.ts`：

```ts
import { alignVenue, getVenueLayout, tileSizeLabel } from './venue'
import { createDefaultProject } from '../types'

describe('venue alignment', () => {
  it('floors meter dimensions to complete tile rows and columns', () => {
    expect(alignVenue(12.1, 8, 50)).toEqual({
      cols: 24,
      rows: 16,
      widthM: 12,
      lengthM: 8,
    })
  })

  it('uses integer centimeters to avoid floating point drift', () => {
    expect(alignVenue(1.1, 2.3, 25)).toEqual({
      cols: 4,
      rows: 9,
      widthM: 1,
      lengthM: 2.25,
    })
  })

  it('clamps inputs and keeps at least one tile', () => {
    expect(alignVenue(0.1, 0.1, 100)).toEqual({
      cols: 1,
      rows: 1,
      widthM: 1,
      lengthM: 1,
    })
    expect(alignVenue(101, 101, 25).cols).toBe(400)
  })

  it('reads the canonical layout from project settings', () => {
    const project = createDefaultProject()
    expect(getVenueLayout(project.settings)).toEqual({
      cols: 48,
      rows: 32,
      widthM: 12,
      lengthM: 8,
    })
  })

  it('formats the single tile size for UI and exports', () => {
    expect(tileSizeLabel(25)).toBe('25 × 25 cm')
    expect(tileSizeLabel(100)).toBe('100 × 100 cm')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/domain/venue.test.ts`

Expected: FAIL，提示无法解析 `./venue` 或 `alignVenue is not a function`。

- [ ] **Step 3: 实现场地换算**

创建 `src/domain/venue.ts`：

```ts
import type { ProjectSettings, TileSizeCm } from '../types'

export type VenueLayout = {
  cols: number
  rows: number
  widthM: number
  lengthM: number
}

export function alignVenue(widthM: number, lengthM: number, tileSizeCm: TileSizeCm): VenueLayout {
  const safeWidth = Math.min(100, Math.max(1, Number.isFinite(widthM) ? widthM : 1))
  const safeLength = Math.min(100, Math.max(1, Number.isFinite(lengthM) ? lengthM : 1))
  const widthCm = Math.round(safeWidth * 100)
  const lengthCm = Math.round(safeLength * 100)
  const cols = Math.max(1, Math.floor(widthCm / tileSizeCm))
  const rows = Math.max(1, Math.floor(lengthCm / tileSizeCm))

  return {
    cols,
    rows,
    widthM: (cols * tileSizeCm) / 100,
    lengthM: (rows * tileSizeCm) / 100,
  }
}

export function getVenueLayout(
  settings: Pick<ProjectSettings, 'widthM' | 'lengthM' | 'tileSizeCm'>,
): VenueLayout {
  return alignVenue(settings.widthM, settings.lengthM, settings.tileSizeCm)
}

export function tileSizeLabel(tileSizeCm: TileSizeCm): string {
  return `${tileSizeCm} × ${tileSizeCm} cm`
}
```

- [ ] **Step 4: 替换项目类型和默认项目**

在 `src/types.ts` 中，将 `TileSize`、`Tile`、`ProjectSettings`、`DesignProject`、`MaterialRow`、`ProjectStats` 整段替换为：

```ts
export type TileSizeCm = 25 | 50 | 75 | 100

export const TILE_SIZE_OPTIONS: TileSizeCm[] = [25, 50, 75, 100]

export type Tile = {
  id: string
  col: number
  row: number
  colorId: string
}

export type ProjectSettings = {
  widthM: number
  lengthM: number
  tileSizeCm: TileSizeCm
  lossRate: number
  freight: number
  installation: number
  showTileLines: boolean
  tileLineWidth: number
}

export type DesignProject = {
  version: 2
  id: string
  name: string
  updatedAt: string
  settings: ProjectSettings
  colors: FloorColor[]
  tiles: Tile[]
}

export type MaterialRow = {
  colorId: string
  colorName: string
  hex: string
  count: number
  purchaseCount: number
  areaSqm: number
  unitPrice: number
  subtotal: number
}

export type ProjectStats = {
  rows: MaterialRow[]
  tileSizeCm: TileSizeCm
  totalTiles: number
  totalPurchaseTiles: number
  coveredAreaSqm: number
  totalAreaSqm: number
  coverage: number
  materialTotal: number
  freight: number
  installation: number
  quoteTotal: number
}
```

删除 `createTileSizes` 函数，并将 `createDefaultProject` 完整替换为：

```ts
export function createDefaultProject(name = '幼儿园活动场方案'): DesignProject {
  return {
    version: 2,
    id: createId('project'),
    name,
    updatedAt: new Date().toISOString(),
    settings: {
      widthM: 12,
      lengthM: 8,
      tileSizeCm: 25,
      lossRate: 5,
      freight: 800,
      installation: 0,
      showTileLines: true,
      tileLineWidth: 1,
    },
    colors: DEFAULT_COLORS.map((color) => ({ ...color })),
    tiles: [],
  }
}
```

- [ ] **Step 5: 更新默认模型测试**

将 `src/types.test.ts` 中 `default floor design model` 测试块替换为：

```ts
describe('default floor design model', () => {
  it('creates a canonical v2 project with one tile size and no tiles', () => {
    const project = createDefaultProject()

    expect(project.version).toBe(2)
    expect(project.settings.widthM).toBe(12)
    expect(project.settings.lengthM).toBe(8)
    expect(project.settings.tileSizeCm).toBe(25)
    expect(project.settings.showTileLines).toBe(true)
    expect(project.settings.tileLineWidth).toBe(1)
    expect(project.colors).toHaveLength(6)
    expect(project.tiles).toEqual([])
    expect(project).not.toHaveProperty('tileSizes')
    expect(project.settings).not.toHaveProperty('baseCellCm')
  })
})
```

同时从测试导入中删除 `createTileSizes`。

- [ ] **Step 6: 运行定向测试确认通过**

Run: `npm test -- src/domain/venue.test.ts src/types.test.ts`

Expected: PASS，场地换算和 v2 默认模型全部通过。

---

### Task 2: 用单格地板操作替换底格算法

**Files:**
- Create: `src/domain/tiles.ts`
- Create: `src/domain/tiles.test.ts`
- Delete later: `src/domain/grid.ts`、`src/domain/grid.test.ts`

- [ ] **Step 1: 写单格操作失败测试**

创建 `src/domain/tiles.test.ts`：

```ts
import type { Tile } from '../types'
import {
  eraseAt,
  fillEmptyTiles,
  fillRectArea,
  isInside,
  moveTiles,
  normalizeRect,
  pasteTiles,
  placeTile,
  rectTilePositions,
  recolorTiles,
  selectContained,
} from './tiles'

const tile = (id: string, col: number, row: number, colorId = 'green'): Tile => ({
  id,
  col,
  row,
  colorId,
})

const layout = { cols: 8, rows: 8, widthM: 2, lengthM: 2 }

describe('single tile geometry', () => {
  it('accepts only integer tile coordinates inside the venue', () => {
    expect(isInside(tile('a', 7, 7), layout)).toBe(true)
    expect(isInside(tile('a', 8, 7), layout)).toBe(false)
    expect(isInside(tile('a', 1.5, 1), layout)).toBe(false)
  })

  it('normalizes reverse rectangles and includes both endpoints', () => {
    expect(normalizeRect(5, 4, 2, 1)).toEqual({ x: 2, y: 1, width: 4, height: 4 })
    expect(normalizeRect(3, 3, 3, 3)).toEqual({ x: 3, y: 3, width: 1, height: 1 })
  })

  it('lists one position per tile in a rectangle', () => {
    expect(rectTilePositions({ x: 1, y: 2, width: 3, height: 2 })).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 1, y: 3 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ])
  })
})

describe('single tile placement', () => {
  it('replaces the tile at the same coordinate', () => {
    const result = placeTile([tile('old', 1, 1), tile('keep', 2, 2)], tile('next', 1, 1, 'blue'), layout)
    expect(result.map((item) => item.id)).toEqual(['keep', 'next'])
  })

  it('rejects out-of-bounds placement', () => {
    expect(placeTile([], tile('outside', 8, 0), layout)).toEqual([])
  })

  it('erases only the tile at the pointer coordinate', () => {
    expect(eraseAt([tile('a', 1, 1), tile('b', 2, 2)], 1, 1).map((item) => item.id)).toEqual(['b'])
  })

  it('fills every empty coordinate without covering existing tiles', () => {
    const result = fillEmptyTiles([tile('keep', 1, 1, 'red')], layout, 'blue')
    expect(result).toHaveLength(64)
    expect(result.find((item) => item.col === 1 && item.row === 1)?.colorId).toBe('red')
  })

  it('paints a rectangle as individual tiles', () => {
    const result = fillRectArea([], { x: 1, y: 1, width: 3, height: 2 }, 'blue', layout)
    expect(result).toHaveLength(6)
    expect(result.every((item) => item.colorId === 'blue')).toBe(true)
  })
})

describe('single tile selection editing', () => {
  it('selects tiles whose coordinate is inside the rectangle', () => {
    const selected = selectContained(
      [tile('inside', 1, 1), tile('outside', 4, 4)],
      { x: 1, y: 1, width: 3, height: 3 },
    )
    expect(selected.map((item) => item.id)).toEqual(['inside'])
  })

  it('moves selected tiles and removes unselected tiles at target coordinates', () => {
    const result = moveTiles(
      [tile('move', 0, 0), tile('blocker', 2, 0), tile('keep', 5, 5)],
      ['move'],
      2,
      0,
      layout,
    )
    expect(result.map((item) => item.id)).toEqual(['keep', 'move'])
    expect(result[1]).toMatchObject({ col: 2, row: 0 })
  })

  it('clamps movement to the venue', () => {
    const result = moveTiles([tile('move', 7, 7)], ['move'], 5, 5, layout)
    expect(result[0]).toMatchObject({ col: 7, row: 7 })
  })

  it('recolors only selected tiles', () => {
    const result = recolorTiles([tile('a', 0, 0), tile('b', 1, 1)], ['b'], 'red')
    expect(result.map((item) => item.colorId)).toEqual(['green', 'red'])
  })

  it('pastes with new ids and replaces target coordinates', () => {
    const result = pasteTiles([tile('blocker', 3, 1)], [tile('copy', 1, 1)], 2, 0, layout)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ col: 3, row: 1, colorId: 'green' })
    expect(result[0].id).not.toBe('copy')
  })

  it('clamps pasted tiles to the venue', () => {
    const result = pasteTiles([], [tile('copy', 7, 7)], 5, 5, layout)
    expect(result[0]).toMatchObject({ col: 7, row: 7 })
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/domain/tiles.test.ts`

Expected: FAIL，提示无法解析 `./tiles`。

- [ ] **Step 3: 实现单格地板算法**

创建 `src/domain/tiles.ts`：

```ts
import { createId, type Tile } from '../types'
import type { VenueLayout } from './venue'

export type CellRect = {
  x: number
  y: number
  width: number
  height: number
}

export function isInside(tile: Tile, layout: VenueLayout): boolean {
  return (
    Number.isInteger(tile.col) &&
    Number.isInteger(tile.row) &&
    tile.col >= 0 &&
    tile.row >= 0 &&
    tile.col < layout.cols &&
    tile.row < layout.rows
  )
}

export function placeTile(tiles: Tile[], next: Tile, layout: VenueLayout): Tile[] {
  if (!isInside(next, layout)) return tiles
  const existing = tiles.find((tile) => tile.col === next.col && tile.row === next.row)
  if (existing?.colorId === next.colorId) return tiles
  return [...tiles.filter((tile) => tile.col !== next.col || tile.row !== next.row), next]
}

export function eraseAt(tiles: Tile[], col: number, row: number): Tile[] {
  return tiles.filter((tile) => tile.col !== col || tile.row !== row)
}

export function fillEmptyTiles(tiles: Tile[], layout: VenueLayout, colorId: string): Tile[] {
  const occupied = new Set(tiles.map((tile) => `${tile.col}:${tile.row}`))
  const result = [...tiles]
  for (let row = 0; row < layout.rows; row += 1) {
    for (let col = 0; col < layout.cols; col += 1) {
      if (occupied.has(`${col}:${row}`)) continue
      result.push({ id: createId('tile'), col, row, colorId })
    }
  }
  return result
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): CellRect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1) + 1,
    height: Math.abs(y2 - y1) + 1,
  }
}

export function rectTilePositions(rect: CellRect): { x: number; y: number }[] {
  const positions: { x: number; y: number }[] = []
  for (let y = rect.y; y < rect.y + rect.height; y += 1) {
    for (let x = rect.x; x < rect.x + rect.width; x += 1) {
      positions.push({ x, y })
    }
  }
  return positions
}

export function fillRectArea(
  tiles: Tile[],
  rect: CellRect,
  colorId: string,
  layout: VenueLayout,
): Tile[] {
  const positions = rectTilePositions(rect).filter(
    (position) => position.x >= 0 && position.y >= 0 && position.x < layout.cols && position.y < layout.rows,
  )
  const targets = new Set(positions.map((position) => `${position.x}:${position.y}`))
  const result = tiles.filter((tile) => !targets.has(`${tile.col}:${tile.row}`))
  for (const position of positions) {
    result.push({ id: createId('tile'), col: position.x, row: position.y, colorId })
  }
  return result
}

export function selectContained(tiles: Tile[], rect: CellRect): Tile[] {
  return tiles.filter(
    (tile) =>
      tile.col >= rect.x &&
      tile.row >= rect.y &&
      tile.col < rect.x + rect.width &&
      tile.row < rect.y + rect.height,
  )
}

export function moveTiles(
  tiles: Tile[],
  ids: string[],
  dx: number,
  dy: number,
  layout: VenueLayout,
): Tile[] {
  const idSet = new Set(ids)
  const moving = tiles.filter((tile) => idSet.has(tile.id))
  if (moving.length === 0) return tiles

  let clampedX = dx
  let clampedY = dy
  for (const tile of moving) {
    clampedX = Math.max(clampedX, -tile.col)
    clampedX = Math.min(clampedX, layout.cols - 1 - tile.col)
    clampedY = Math.max(clampedY, -tile.row)
    clampedY = Math.min(clampedY, layout.rows - 1 - tile.row)
  }

  const moved = moving.map((tile) => ({ ...tile, col: tile.col + clampedX, row: tile.row + clampedY }))
  const targets = new Set(moved.map((tile) => `${tile.col}:${tile.row}`))
  const result = tiles.filter((tile) => !idSet.has(tile.id) && !targets.has(`${tile.col}:${tile.row}`))
  return [...result, ...moved]
}

export function recolorTiles(tiles: Tile[], ids: string[], colorId: string): Tile[] {
  const idSet = new Set(ids)
  return tiles.map((tile) => (idSet.has(tile.id) ? { ...tile, colorId } : tile))
}

export function eraseContained(tiles: Tile[], rect: CellRect): Tile[] {
  const selected = new Set(selectContained(tiles, rect).map((tile) => tile.id))
  return tiles.filter((tile) => !selected.has(tile.id))
}

export function pasteTiles(
  tiles: Tile[],
  clipboard: Tile[],
  dx: number,
  dy: number,
  layout: VenueLayout,
): Tile[] {
  if (clipboard.length === 0) return tiles
  let clampedX = dx
  let clampedY = dy
  for (const tile of clipboard) {
    clampedX = Math.max(clampedX, -tile.col)
    clampedX = Math.min(clampedX, layout.cols - 1 - tile.col)
    clampedY = Math.max(clampedY, -tile.row)
    clampedY = Math.min(clampedY, layout.rows - 1 - tile.row)
  }

  const pasted = clipboard.map((tile) => ({
    id: createId('tile'),
    col: tile.col + clampedX,
    row: tile.row + clampedY,
    colorId: tile.colorId,
  }))
  const targets = new Set(pasted.map((tile) => `${tile.col}:${tile.row}`))
  const result = tiles.filter((tile) => !targets.has(`${tile.col}:${tile.row}`))
  return [...result, ...pasted]
}
```

- [ ] **Step 4: 运行定向测试确认通过**

Run: `npm test -- src/domain/tiles.test.ts`

Expected: PASS，单格布局、铺装和选择编辑全部通过。

---

### Task 3: 统计改为分颜色用料

**Files:**
- Modify: `src/domain/stats.ts`
- Modify: `src/domain/stats.test.ts`

- [ ] **Step 1: 写统计失败测试**

将 `src/domain/stats.test.ts` 完整替换为：

```ts
import { createDefaultProject, type DesignProject } from '../types'
import { calculateStats } from './stats'

function createFixture(): DesignProject {
  const project = createDefaultProject()
  project.settings.widthM = 2
  project.settings.lengthM = 2
  project.settings.tileSizeCm = 50
  project.settings.lossRate = 5
  project.settings.freight = 100
  project.settings.installation = 200
  project.tiles = [
    { id: 'g1', col: 0, row: 0, colorId: 'green' },
    { id: 'g2', col: 1, row: 0, colorId: 'green' },
    { id: 'b1', col: 0, row: 1, colorId: 'blue' },
  ]
  return project
}

describe('material statistics', () => {
  it('groups tiles by color and exposes the single project tile size', () => {
    const stats = calculateStats(createFixture())
    expect(stats.rows).toHaveLength(2)
    expect(stats.rows.find((row) => row.colorId === 'green')?.count).toBe(2)
    expect(stats.tileSizeCm).toBe(50)
    expect(stats.totalTiles).toBe(3)
  })

  it('rounds purchase quantity up per color', () => {
    const stats = calculateStats(createFixture())
    expect(stats.rows.find((row) => row.colorId === 'green')?.purchaseCount).toBe(3)
    expect(stats.rows.find((row) => row.colorId === 'blue')?.purchaseCount).toBe(2)
    expect(stats.totalPurchaseTiles).toBe(5)
  })

  it('calculates covered area and coverage from the single tile area', () => {
    const stats = calculateStats(createFixture())
    expect(stats.coveredAreaSqm).toBeCloseTo(0.75)
    expect(stats.totalAreaSqm).toBe(4)
    expect(stats.coverage).toBeCloseTo(18.75)
  })

  it('adds freight and installation to the quote total', () => {
    const stats = calculateStats(createFixture())
    expect(stats.materialTotal).toBeCloseTo(74.5)
    expect(stats.quoteTotal).toBeCloseTo(374.5)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/domain/stats.test.ts`

Expected: FAIL，旧实现仍读取 `sizeCells`、`tileSizes` 和 `baseCellCm`。

- [ ] **Step 3: 实现分颜色统计**

将 `src/domain/stats.ts` 完整替换为：

```ts
import type { DesignProject, MaterialRow, ProjectStats } from '../types'
import { getVenueLayout } from './venue'

export function calculateStats(project: DesignProject): ProjectStats {
  const counts = new Map<string, number>()
  for (const tile of project.tiles) {
    counts.set(tile.colorId, (counts.get(tile.colorId) ?? 0) + 1)
  }

  const edgeM = project.settings.tileSizeCm / 100
  const tileArea = edgeM * edgeM
  const rows: MaterialRow[] = [...counts.entries()].map(([colorId, count]) => {
    const color = project.colors.find((item) => item.id === colorId)
    const purchaseCount = Math.ceil(count * (1 + project.settings.lossRate / 100))
    const unitPrice = (color?.pricePerSqm ?? 0) * tileArea
    return {
      colorId,
      colorName: color?.name ?? '未知颜色',
      hex: color?.hex ?? '#94A3B8',
      count,
      purchaseCount,
      areaSqm: count * tileArea,
      unitPrice,
      subtotal: purchaseCount * unitPrice,
    }
  })

  const layout = getVenueLayout(project.settings)
  const totalAreaSqm = layout.widthM * layout.lengthM
  const coveredAreaSqm = rows.reduce((sum, row) => sum + row.areaSqm, 0)
  const materialTotal = rows.reduce((sum, row) => sum + row.subtotal, 0)

  return {
    rows,
    tileSizeCm: project.settings.tileSizeCm,
    totalTiles: project.tiles.length,
    totalPurchaseTiles: rows.reduce((sum, row) => sum + row.purchaseCount, 0),
    coveredAreaSqm,
    totalAreaSqm,
    coverage: totalAreaSqm > 0 ? (coveredAreaSqm / totalAreaSqm) * 100 : 0,
    materialTotal,
    freight: project.settings.freight,
    installation: project.settings.installation,
    quoteTotal: materialTotal + project.settings.freight + project.settings.installation,
  }
}
```

- [ ] **Step 4: 运行定向测试确认通过**

Run: `npm test -- src/domain/stats.test.ts`

Expected: PASS。

---

### Task 4: 图片和模板改为一块地板一个单元

**Files:**
- Modify: `src/domain/image.ts`
- Modify: `src/domain/image.test.ts`
- Modify: `src/domain/templates.ts`
- Modify: `src/domain/templates.test.ts`

- [ ] **Step 1: 写图片和模板失败测试**

将 `src/domain/image.test.ts` 中合并测试替换为：

```ts
it('creates one tile for every image pixel without merging', () => {
  const grid = [
    ['green', 'green', 'blue'],
    ['green', 'green', 'blue'],
    ['blue', 'blue', 'blue'],
  ]

  const tiles = colorGridToTiles(grid, DEFAULT_COLORS)

  expect(tiles).toHaveLength(9)
  expect(tiles[0]).toMatchObject({ col: 0, row: 0, colorId: 'green' })
  expect(tiles[1]).toMatchObject({ col: 1, row: 0, colorId: 'green' })
  expect(tiles.every((tile) => !('sizeCells' in tile))).toBe(true)
})
```

将 `src/domain/templates.test.ts` 完整替换为：

```ts
import { createDefaultProject } from '../types'
import { getVenueLayout } from './venue'
import { isInside } from './tiles'
import { generateTemplate, TEMPLATE_OPTIONS } from './templates'

describe('pattern templates', () => {
  it.each(TEMPLATE_OPTIONS)('fills every venue coordinate with $name', (template) => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const layout = getVenueLayout(project.settings)
    const tiles = generateTemplate(template.id, project)

    expect(tiles).toHaveLength(layout.cols * layout.rows)
    expect(tiles.every((tile) => isInside(tile, layout))).toBe(true)
    expect(new Set(tiles.map((tile) => `${tile.col}:${tile.row}`)).size).toBe(tiles.length)
  })

  it('uses more than one color for the checkerboard template', () => {
    const tiles = generateTemplate('checkerboard', createDefaultProject())
    expect(new Set(tiles.map((tile) => tile.colorId)).size).toBeGreaterThan(1)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/domain/image.test.ts src/domain/templates.test.ts`

Expected: FAIL，旧图片实现仍合并 2×2，旧模板仍生成 `sizeCells: 2`。

- [ ] **Step 3: 替换图片颜色网格转换**

将 `src/domain/image.ts` 的 `colorGridToTiles` 完整替换为：

```ts
export function colorGridToTiles(grid: string[][], colors: FloorColor[]): Tile[] {
  const tiles: Tile[] = []
  for (let row = 0; row < grid.length; row += 1) {
    for (let col = 0; col < grid[row].length; col += 1) {
      const colorId = grid[row][col]
      if (!colors.some((color) => color.id === colorId)) continue
      tiles.push({ id: createId('tile'), col, row, colorId })
    }
  }
  return tiles
}
```

- [ ] **Step 4: 替换模板生成器**

将 `src/domain/templates.ts` 完整替换为：

```ts
import { createId, type DesignProject, type Tile } from '../types'
import { getVenueLayout } from './venue'

export type TemplateId = 'checkerboard' | 'track' | 'rainbow' | 'geometric'

export const TEMPLATE_OPTIONS: { id: TemplateId; name: string; description: string }[] = [
  { id: 'checkerboard', name: '棋盘格', description: '绿白交替，适合活动区' },
  { id: 'track', name: '跑道条纹', description: '中间跑道，两侧缓冲区' },
  { id: 'rainbow', name: '彩虹条带', description: '多色纵向条带' },
  { id: 'geometric', name: '几何中心', description: '中心圆形色块' },
]

export function generateTemplate(templateId: TemplateId, project: DesignProject): Tile[] {
  const { cols, rows } = getVenueLayout(project.settings)
  const tiles: Tile[] = []
  const palette = ['green', 'blue', 'yellow', 'orange', 'red', 'white']

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let colorId = 'green'
      if (templateId === 'checkerboard') {
        colorId = (col + row) % 2 === 0 ? 'green' : 'white'
      } else if (templateId === 'track') {
        const middleStart = Math.floor(rows * 0.3)
        const middleEnd = Math.ceil(rows * 0.7)
        colorId =
          row >= middleStart && row < middleEnd
            ? col % 6 < 2
              ? 'blue'
              : 'orange'
            : col % 8 < 2
              ? 'yellow'
              : 'green'
      } else if (templateId === 'rainbow') {
        colorId = palette[col % palette.length]
      } else {
        const nx = ((col + 0.5) / cols) * 2 - 1
        const ny = ((row + 0.5) / rows) * 2 - 1
        const distance = Math.sqrt(nx * nx + ny * ny)
        colorId = distance < 0.35 ? 'red' : distance < 0.6 ? 'yellow' : distance < 0.85 ? 'blue' : 'white'
      }
      tiles.push({ id: createId('tile'), col, row, colorId })
    }
  }
  return tiles
}
```

- [ ] **Step 5: 运行定向测试确认通过**

Run: `npm test -- src/domain/image.test.ts src/domain/templates.test.ts`

Expected: PASS。

---

### Task 5: 建立 v1 迁移、v2 校验和新导出

**Files:**
- Create: `src/domain/migration.ts`
- Create: `src/domain/migration.test.ts`
- Modify: `src/domain/export.ts`
- Modify: `src/domain/export.test.ts`

- [ ] **Step 1: 写迁移失败测试**

创建 `src/domain/migration.test.ts`：

```ts
import { createDefaultProject } from '../types'
import { migrateLegacyProject, type LegacyProject } from './migration'

function legacyProject(): LegacyProject {
  const current = createDefaultProject('旧方案')
  return {
    version: 1,
    id: current.id,
    name: current.name,
    updatedAt: current.updatedAt,
    settings: {
      widthM: 12.1,
      lengthM: 8,
      baseCellCm: 25,
      lossRate: 7,
      freight: 900,
      installation: 300,
      showGrid: true,
      gridWidth: 1.4,
    },
    colors: current.colors,
    tileSizes: [],
    tiles: [{ id: 'old', x: 0, y: 0, sizeCells: 2, colorId: 'green' }],
  }
}

describe('legacy project migration', () => {
  it('preserves business metadata, selects one size, and clears old tiles', () => {
    const migrated = migrateLegacyProject(legacyProject(), 50)
    expect(migrated.version).toBe(2)
    expect(migrated.name).toBe('旧方案')
    expect(migrated.colors).toEqual(legacyProject().colors)
    expect(migrated.tiles).toEqual([])
    expect(migrated.settings).toMatchObject({
      widthM: 12,
      lengthM: 8,
      tileSizeCm: 50,
      lossRate: 7,
      freight: 900,
      installation: 300,
      showTileLines: true,
      tileLineWidth: 1.4,
    })
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/domain/migration.test.ts`

Expected: FAIL，提示无法解析 `./migration`。

- [ ] **Step 3: 实现迁移函数**

创建 `src/domain/migration.ts`：

```ts
import type { DesignProject, FloorColor, TileSizeCm } from '../types'
import { alignVenue } from './venue'

export type LegacyProject = {
  version: 1
  id: string
  name: string
  updatedAt: string
  settings: {
    widthM: number
    lengthM: number
    baseCellCm: number
    lossRate: number
    freight: number
    installation: number
    showGrid: boolean
    gridWidth: number
  }
  colors: FloorColor[]
  tileSizes: unknown[]
  tiles: unknown[]
}

export function migrateLegacyProject(project: LegacyProject, tileSizeCm: TileSizeCm): DesignProject {
  const venue = alignVenue(project.settings.widthM, project.settings.lengthM, tileSizeCm)
  return {
    version: 2,
    id: project.id,
    name: project.name,
    updatedAt: new Date().toISOString(),
    settings: {
      widthM: venue.widthM,
      lengthM: venue.lengthM,
      tileSizeCm,
      lossRate: project.settings.lossRate,
      freight: project.settings.freight,
      installation: project.settings.installation,
      showTileLines: project.settings.showGrid,
      tileLineWidth: project.settings.gridWidth,
    },
    colors: project.colors.map((color) => ({ ...color })),
    tiles: [],
  }
}
```

- [ ] **Step 4: 写 v2 导入导出失败测试**

将 `src/domain/export.test.ts` 完整替换为：

```ts
import { createDefaultProject, type MaterialRow } from '../types'
import { isInside } from './tiles'
import { getVenueLayout } from './venue'
import { calculateStats } from './stats'
import {
  buildQuoteHtml,
  LegacyProjectError,
  parseProjectJson,
  projectToJson,
  renderProjectPng,
  toMaterialCsv,
} from './export'

describe('project exports', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('round-trips a v2 editable project', () => {
    const project = createDefaultProject('测试方案')
    expect(parseProjectJson(projectToJson(project)).name).toBe('测试方案')
  })

  it('uses the custom project title in quote exports', () => {
    const project = createDefaultProject('阳光幼儿园 <A> 区')
    const html = buildQuoteHtml(project)
    expect(html).toContain('<title>阳光幼儿园 &lt;A&gt; 区 · 报价单</title>')
    expect(html).toContain('<h1>阳光幼儿园 &lt;A&gt; 区</h1>')
    expect(html).toContain('25 × 25 cm 地板')
    expect(html).not.toContain('<th>尺寸</th>')
    expect(html).toContain('采购数量已按颜色计入')
  })

  it('rejects unsupported project versions', () => {
    expect(() => parseProjectJson(JSON.stringify({ version: 3 }))).toThrow('不支持的项目文件版本')
  })

  it('returns a typed migration request for v1 projects', () => {
    const project = createDefaultProject('旧方案')
    const legacy = {
      ...project,
      version: 1,
      settings: {
        widthM: 12,
        lengthM: 8,
        baseCellCm: 25,
        lossRate: 5,
        freight: 800,
        installation: 0,
        showGrid: true,
        gridWidth: 1,
      },
      tileSizes: [],
      tiles: [],
    }
    expect(() => parseProjectJson(JSON.stringify(legacy))).toThrow(LegacyProjectError)
  })

  it('rejects duplicate tile coordinates', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'a', col: 0, row: 0, colorId: 'green' },
      { id: 'b', col: 0, row: 0, colorId: 'blue' },
    ]
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目地板坐标无效')
  })

  it('rejects venue dimensions that are not aligned to the selected tile size', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    project.settings.widthM = 12.1
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目场地参数未按地板规格取整')
  })

  it('accepts tiles inside the canonical venue', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'last', col: 47, row: 31, colorId: 'green' }]
    const layout = getVenueLayout(project.settings)
    expect(isInside(project.tiles[0], layout)).toBe(true)
    expect(parseProjectJson(projectToJson(project)).tiles).toHaveLength(1)
  })

  it('escapes commas, quotes and newlines in material CSV cells', () => {
    const row: MaterialRow = {
      colorId: 'green',
      colorName: '草绿, "春季"',
      hex: '#34D399',
      count: 2,
      purchaseCount: 3,
      areaSqm: 0.125,
      unitPrice: 14.5,
      subtotal: 43.5,
    }
    expect(toMaterialCsv([row])).toContain('"草绿, ""春季"""')
  })

  it('includes the project title and one unified tile size in material CSV metadata', () => {
    const project = createDefaultProject('阳光幼儿园')
    const stats = calculateStats(project)
    const csv = toMaterialCsv(stats.rows, project.name, stats.tileSizeCm)
    expect(csv).toContain('阳光幼儿园')
    expect(csv).toContain('地板规格,25 × 25 cm')
    expect(csv).not.toContain('颜色,色值,地板尺寸')
  })

  it('numbers every tile in a construction PNG', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'a', col: 0, row: 0, colorId: 'green' },
      { id: 'b', col: 1, row: 0, colorId: 'blue' },
    ]
    const context = {
      fillRect: vi.fn(), fillText: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
      clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    renderProjectPng(project, 'construction')
    expect(context.fillText).toHaveBeenCalledWith('1', expect.any(Number), expect.any(Number))
    expect(context.fillText).toHaveBeenCalledWith('2', expect.any(Number), expect.any(Number))
  })
})
```

- [ ] **Step 5: 运行测试确认失败**

Run: `npm test -- src/domain/export.test.ts`

Expected: FAIL，旧解析器只接受 v1，且 `LegacyProjectError` 尚不存在。

- [ ] **Step 6: 替换导入校验与迁移错误**

在 `src/domain/export.ts` 顶部加入：

```ts
import { getVenueLayout, tileSizeLabel } from './venue'
import { isInside } from './tiles'
import { TILE_SIZE_OPTIONS, type DesignProject, type MaterialRow, type TileSizeCm } from '../types'
import type { LegacyProject } from './migration'

export class LegacyProjectError extends Error {
  constructor(public readonly project: LegacyProject) {
    super('旧版项目需要选择地板规格')
    this.name = 'LegacyProjectError'
  }
}
```

删除原有 `getGridDimensions` 导入和重复的类型导入，将 `parseProjectJson` 完整替换为：

```ts
export function parseProjectJson(text: string): DesignProject {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('项目文件不是有效的 JSON')
  }

  const project = parsed as Partial<DesignProject> & { version?: number }
  if (project.version === 1) {
    const legacy = project as unknown as LegacyProject
    if (
      typeof legacy.id !== 'string' ||
      typeof legacy.name !== 'string' ||
      typeof legacy.updatedAt !== 'string' ||
      !legacy.settings ||
      !Array.isArray(legacy.colors) ||
      legacy.colors.length === 0 ||
      !Array.isArray(legacy.tileSizes) ||
      !Array.isArray(legacy.tiles) ||
      !Number.isFinite(legacy.settings.widthM) ||
      !Number.isFinite(legacy.settings.lengthM) ||
      !Number.isFinite(legacy.settings.baseCellCm) ||
      !Number.isFinite(legacy.settings.lossRate) ||
      !Number.isFinite(legacy.settings.freight) ||
      !Number.isFinite(legacy.settings.installation) ||
      typeof legacy.settings.showGrid !== 'boolean' ||
      !Number.isFinite(legacy.settings.gridWidth) ||
      legacy.colors.some((color) =>
        !color ||
        typeof color.id !== 'string' ||
        typeof color.name !== 'string' ||
        typeof color.hex !== 'string' ||
        !Number.isFinite(color.pricePerSqm),
      )
    ) {
      throw new Error('项目文件缺少必要数据')
    }
    throw new LegacyProjectError(legacy)
  }
  if (project.version !== 2) throw new Error('不支持的项目文件版本')
  if (
    typeof project.id !== 'string' ||
    typeof project.name !== 'string' ||
    typeof project.updatedAt !== 'string' ||
    !project.settings ||
    !Array.isArray(project.colors) ||
    project.colors.length === 0 ||
    !Array.isArray(project.tiles)
  ) {
    throw new Error('项目文件缺少必要数据')
  }
  if (
    !Number.isFinite(project.settings.widthM) ||
    !Number.isFinite(project.settings.lengthM) ||
    project.settings.widthM < 1 ||
    project.settings.widthM > 100 ||
    project.settings.lengthM < 1 ||
    project.settings.lengthM > 100 ||
    !TILE_SIZE_OPTIONS.includes(project.settings.tileSizeCm as TileSizeCm) ||
    !Number.isFinite(project.settings.lossRate) ||
    project.settings.lossRate < 0 ||
    project.settings.lossRate > 50 ||
    !Number.isFinite(project.settings.freight) ||
    project.settings.freight < 0 ||
    !Number.isFinite(project.settings.installation) ||
    project.settings.installation < 0 ||
    typeof project.settings.showTileLines !== 'boolean' ||
    !Number.isFinite(project.settings.tileLineWidth) ||
    project.settings.tileLineWidth < 0.1 ||
    project.settings.tileLineWidth > 2 ||
    project.colors.some((color) =>
      !color ||
      typeof color.id !== 'string' ||
      typeof color.name !== 'string' ||
      typeof color.hex !== 'string' ||
      !Number.isFinite(color.pricePerSqm),
    )
  ) {
    throw new Error('项目场地参数无效')
  }

  const layout = getVenueLayout(project.settings)
  if (project.settings.widthM !== layout.widthM || project.settings.lengthM !== layout.lengthM) {
    throw new Error('项目场地参数未按地板规格取整')
  }
  const occupied = new Set<string>()
  const colorIds = new Set(project.colors.map((color) => color.id))
  for (const tile of project.tiles) {
    if (!tile) throw new Error('项目地板坐标无效')
    const key = `${tile.col}:${tile.row}`
    if (!isInside(tile, layout) || occupied.has(key) || !colorIds.has(tile.colorId)) {
      throw new Error('项目地板坐标无效')
    }
    occupied.add(key)
  }
  return project as DesignProject
}
```

- [ ] **Step 7: 统一 CSV 与报价单的标题和地板规格**

将 `toMaterialCsv` 和 `exportMaterialCsv` 完整替换为：

```ts
export function toMaterialCsv(
  rows: MaterialRow[],
  projectName = '',
  tileSizeCm?: TileSizeCm,
): string {
  const headers = ['颜色', '色值', '实际块数', '采购块数', '面积(㎡)', '单价(¥)', '小计(¥)']
  const escape = (value: string | number) => {
    const text = String(value)
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const lines = rows.map((row) =>
    [
      row.colorName,
      row.hex,
      row.count,
      row.purchaseCount,
      row.areaSqm.toFixed(3),
      row.unitPrice.toFixed(2),
      row.subtotal.toFixed(2),
    ]
      .map(escape)
      .join(','),
  )
  const metadata = projectName
    ? [escape(projectName), tileSizeCm ? `地板规格,${tileSizeLabel(tileSizeCm)}` : '']
    : []
  return [...metadata, headers.join(','), ...lines].join('\n')
}

export function exportMaterialCsv(project: DesignProject) {
  const stats = calculateStats(project)
  downloadBlob(
    new Blob([`\uFEFF${toMaterialCsv(stats.rows, project.name, stats.tileSizeCm)}`], { type: 'text/csv;charset=utf-8' }),
    `${safeFileName(project.name)}-用料表.csv`,
  )
}
```

在 `buildQuoteHtml` 中删除每一行的 `<td>${escapeHtml(row.sizeLabel)}</td>`。

将 meta 行完整替换为：

```tsx
<div class="meta">场地：${project.settings.widthM} × ${project.settings.lengthM} m · ${project.settings.tileSizeCm} × ${project.settings.tileSizeCm} cm 地板 · 损耗率：${project.settings.lossRate}% · 导出日期：${new Date().toLocaleDateString('zh-CN')}</div>
```

将表头和数据行完整替换为：

```tsx
<thead><tr><th>颜色</th><th>实际块数</th><th>采购块数</th><th>面积(㎡)</th><th>单价</th><th>小计</th></tr></thead>
<tbody>${rows || '<tr><td colspan="6">暂无铺装数据</td></tr>'}</tbody>
```

将报价说明中的“按颜色与尺寸分别计入”替换为“按颜色计入”。

- [ ] **Step 8: 替换 PNG 渲染与导出签名**

将 `renderProjectPng` 和 `exportPng` 完整替换为：

```ts
export function renderProjectPng(
  project: DesignProject,
  mode: 'effect' | 'construction',
): HTMLCanvasElement {
  const layout = getVenueLayout(project.settings)
  const cell = Math.max(4, Math.min(28, 1800 / Math.max(layout.cols, layout.rows)))
  const margin = 48
  const legendHeight = 130
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(layout.cols * cell + margin * 2)
  canvas.height = Math.ceil(layout.rows * cell + margin * 2 + legendHeight)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器无法创建图片画布')

  context.fillStyle = '#F8FAFC'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#0F172A'
  context.font = '600 20px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(project.name, margin, 30)
  context.fillStyle = '#64748B'
  context.font = '13px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(
    `${layout.widthM} × ${layout.lengthM} m · ${project.settings.tileSizeCm}cm 地板 · ${mode === 'effect' ? '效果图' : '施工排版图'}`,
    margin,
    52,
  )

  const fieldX = margin
  const fieldY = margin + 24
  const fieldWidth = layout.cols * cell
  const fieldHeight = layout.rows * cell
  context.fillStyle = '#FFFFFF'
  context.fillRect(fieldX, fieldY, fieldWidth, fieldHeight)
  context.save()
  context.beginPath()
  context.rect(fieldX, fieldY, fieldWidth, fieldHeight)
  context.clip()

  const colorMap = new Map(project.colors.map((color) => [color.id, color.hex]))
  project.tiles.forEach((tile, index) => {
    const x = fieldX + tile.col * cell
    const y = fieldY + tile.row * cell
    context.fillStyle = colorMap.get(tile.colorId) ?? '#94A3B8'
    context.fillRect(x, y, cell, cell)
    if (mode === 'construction') {
      context.fillStyle = 'rgba(15,23,42,.72)'
      context.font = `${Math.max(3, Math.min(9, cell / 3))}px Arial, sans-serif`
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(String(index + 1), x + cell / 2, y + cell / 2)
    }
  })

  if (project.settings.showTileLines) {
    context.beginPath()
    for (let col = 0; col <= layout.cols; col += 1) {
      const x = fieldX + col * cell
      context.moveTo(x, fieldY)
      context.lineTo(x, fieldY + fieldHeight)
    }
    for (let row = 0; row <= layout.rows; row += 1) {
      const y = fieldY + row * cell
      context.moveTo(fieldX, y)
      context.lineTo(fieldX + fieldWidth, y)
    }
    context.strokeStyle = 'rgba(100,116,139,.28)'
    context.lineWidth = project.settings.tileLineWidth
    context.stroke()
  }
  context.restore()
  context.strokeStyle = '#CBD5E1'
  context.lineWidth = 1
  context.strokeRect(fieldX + 0.5, fieldY + 0.5, fieldWidth - 1, fieldHeight - 1)

  const stats = calculateStats(project)
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  context.fillStyle = '#475569'
  context.font = '600 13px Arial, "Microsoft YaHei", sans-serif'
  context.fillText('颜色图例', margin, fieldY + fieldHeight + 34)
  project.colors.forEach((color, index) => {
    const x = margin + (index % 6) * 150
    const y = fieldY + fieldHeight + 52 + Math.floor(index / 6) * 26
    context.fillStyle = color.hex
    context.fillRect(x, y - 12, 16, 16)
    context.strokeStyle = '#CBD5E1'
    context.strokeRect(x + 0.5, y - 11.5, 15, 15)
    context.fillStyle = '#334155'
    context.font = '12px Arial, "Microsoft YaHei", sans-serif'
    context.fillText(color.name, x + 24, y)
  })
  context.fillStyle = '#64748B'
  context.font = '12px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(
    `共 ${stats.totalTiles} 块 · 已铺 ${stats.coveredAreaSqm.toFixed(2)} ㎡ · 覆盖率 ${stats.coverage.toFixed(1)}%`,
    margin,
    canvas.height - 18,
  )
  return canvas
}

export async function exportPng(project: DesignProject, mode: 'effect' | 'construction') {
  const canvas = renderProjectPng(project, mode)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('图片导出失败'))
    }, 'image/png')
  })
  const suffix = mode === 'effect' ? '效果图' : '施工图'
  downloadBlob(blob, `${safeFileName(project.name)}-${suffix}.png`)
}
```

- [ ] **Step 9: 运行定向测试确认通过**

Run: `npm test -- src/domain/migration.test.ts src/domain/export.test.ts`

Expected: PASS。

---

### Task 6: 更新本地保存、历史记录和迁移状态

**Files:**
- Modify: `src/hooks/useProject.ts`
- Modify: `src/hooks/useProject.test.tsx`

- [ ] **Step 1: 写持久化失败测试**

将 `src/hooks/useProject.test.tsx` 完整替换为：

```ts
import { act, renderHook } from '@testing-library/react'
import { createDefaultProject, type Tile } from '../types'
import { useProject } from './useProject'

const storageKey = 'floor-canvas-project-v2'
const legacyStorageKey = 'floor-canvas-project-v1'
const sampleTile: Tile = { id: 'tile-1', col: 0, row: 0, colorId: 'green' }

describe('useProject', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('supports undo and redo for tile changes', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    expect(result.current.project.tiles).toHaveLength(1)
    act(() => result.current.undo())
    expect(result.current.project.tiles).toHaveLength(0)
    act(() => result.current.redo())
    expect(result.current.project.tiles).toHaveLength(1)
  })

  it('updates color metadata and supports undo', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.updateColor('green', { name: '森林绿', hex: '#123456' }))
    expect(result.current.project.colors[0]).toMatchObject({ name: '森林绿', hex: '#123456' })
    act(() => result.current.undo())
    expect(result.current.project.colors[0]).toMatchObject({ name: '草绿', hex: '#34D399' })
  })

  it('debounces autosave to the v2 key', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    expect(result.current.saveState).toBe('saving')
    expect(localStorage.getItem(storageKey)).toBeNull()
    act(() => vi.advanceTimersByTime(450))
    expect(result.current.saveState).toBe('saved')
    expect(localStorage.getItem(storageKey)).toContain('tile-1')
  })

  it('restores a saved v2 project on first render', () => {
    const saved = createDefaultProject('已保存方案')
    localStorage.setItem(storageKey, JSON.stringify(saved))
    const { result } = renderHook(() => useProject())
    expect(result.current.project.name).toBe('已保存方案')
  })

  it('aligns resized venues and removes out-of-bounds tiles', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([
      sampleTile,
      { id: 'edge', col: 47, row: 31, colorId: 'blue' },
    ]))
    act(() => result.current.updateSettings({ widthM: 1 }))
    expect(result.current.project.settings.widthM).toBe(1)
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])
  })

  it('keeps existing tiles when the venue is enlarged', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    act(() => result.current.updateSettings({ widthM: 15, lengthM: 10 }))
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])
    expect(result.current.project.settings).toMatchObject({ widthM: 15, lengthM: 10 })
  })

  it('clears tiles when the project tile size changes', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    act(() => result.current.updateSettings({ tileSizeCm: 50 }))
    expect(result.current.project.settings.tileSizeCm).toBe(50)
    expect(result.current.project.tiles).toEqual([])
  })

  it('pauses autosave for legacy data and migrates only after confirmation', () => {
    vi.useFakeTimers()
    const legacy = {
      ...createDefaultProject('旧方案'),
      version: 1,
      settings: {
        widthM: 12,
        lengthM: 8,
        baseCellCm: 25,
        lossRate: 5,
        freight: 800,
        installation: 0,
        showGrid: true,
        gridWidth: 1,
      },
      tileSizes: [],
      tiles: [],
    }
    localStorage.setItem(legacyStorageKey, JSON.stringify(legacy))
    const { result } = renderHook(() => useProject())
    expect(result.current.legacyProject?.name).toBe('旧方案')
    act(() => vi.advanceTimersByTime(450))
    expect(localStorage.getItem(storageKey)).toBeNull()
    expect(localStorage.getItem(legacyStorageKey)).not.toBeNull()

    act(() => result.current.migrateProject(50))
    act(() => vi.advanceTimersByTime(450))
    expect(result.current.legacyProject).toBeNull()
    expect(result.current.project.version).toBe(2)
    expect(result.current.project.settings.tileSizeCm).toBe(50)
    expect(localStorage.getItem(legacyStorageKey)).toBeNull()
    expect(localStorage.getItem(storageKey)).toContain('"version": 2')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/hooks/useProject.test.tsx`

Expected: FAIL，旧 Hook 仍写入 v1 键且没有迁移状态。

- [ ] **Step 3: 替换持久化 Hook**

将 `src/hooks/useProject.ts` 完整替换为：

```ts
import { useCallback, useEffect, useState } from 'react'
import { alignVenue } from '../domain/venue'
import { isInside } from '../domain/tiles'
import { LegacyProjectError, parseProjectJson } from '../domain/export'
import { migrateLegacyProject, type LegacyProject } from '../domain/migration'
import {
  createDefaultProject,
  type DesignProject,
  type FloorColor,
  type ProjectSettings,
  type Tile,
  type TileSizeCm,
} from '../types'

const STORAGE_KEY = 'floor-canvas-project-v2'
const LEGACY_STORAGE_KEY = 'floor-canvas-project-v1'
const HISTORY_LIMIT = 80

type HistoryState = {
  past: DesignProject[]
  present: DesignProject
  future: DesignProject[]
}

type SaveState = 'saved' | 'saving' | 'error'

type LoadResult = {
  project: DesignProject
  legacyProject: LegacyProject | null
}

function loadProject(): LoadResult {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { project: parseProjectJson(raw), legacyProject: null }
  } catch {
    return { project: createDefaultProject(), legacyProject: null }
  }

  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacyRaw) {
      parseProjectJson(legacyRaw)
    }
  } catch (error) {
    if (error instanceof LegacyProjectError) {
      return { project: createDefaultProject(), legacyProject: error.project }
    }
  }
  return { project: createDefaultProject(), legacyProject: null }
}

export function useProject() {
  const [initial] = useState(loadProject)
  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: initial.project,
    future: [],
  }))
  const [legacyProject, setLegacyProject] = useState<LegacyProject | null>(initial.legacyProject)
  const [saveState, setSaveState] = useState<SaveState>('saved')

  const commit = useCallback((updater: (project: DesignProject) => DesignProject) => {
    setHistory((current) => {
      const next = updater(current.present)
      if (JSON.stringify(next) === JSON.stringify(current.present)) return current
      return {
        past: [...current.past, current.present].slice(-HISTORY_LIMIT),
        present: { ...next, updatedAt: new Date().toISOString() },
        future: [],
      }
    })
  }, [])

  const setTiles = useCallback((tiles: Tile[]) => {
    commit((project) => ({ ...project, tiles }))
  }, [commit])

  const updateSettings = useCallback((patch: Partial<ProjectSettings>) => {
    commit((project) => {
      const merged = { ...project.settings, ...patch }
      const venue = alignVenue(merged.widthM, merged.lengthM, merged.tileSizeCm)
      const sizeChanged = patch.tileSizeCm !== undefined && patch.tileSizeCm !== project.settings.tileSizeCm
      return {
        ...project,
        settings: { ...merged, widthM: venue.widthM, lengthM: venue.lengthM },
        tiles: sizeChanged ? [] : project.tiles.filter((tile) => isInside(tile, venue)),
      }
    })
  }, [commit])

  const updateColor = useCallback((id: string, patch: Partial<FloorColor>) => {
    commit((project) => ({
      ...project,
      colors: project.colors.map((color) => (color.id === id ? { ...color, ...patch } : color)),
    }))
  }, [commit])

  const renameProject = useCallback((name: string) => {
    commit((project) => ({ ...project, name }))
  }, [commit])

  const replaceProject = useCallback((project: DesignProject) => {
    commit(() => project)
  }, [commit])

  const resetProject = useCallback(() => {
    commit(() => createDefaultProject('未命名方案'))
  }, [commit])

  const migrateProject = useCallback((tileSizeCm: TileSizeCm) => {
    if (!legacyProject) return
    const migrated = migrateLegacyProject(legacyProject, tileSizeCm)
    setHistory({ past: [], present: migrated, future: [] })
    setLegacyProject(null)
  }, [legacyProject])

  const undo = useCallback(() => {
    setHistory((current) => {
      const previous = current.past.at(-1)
      if (!previous) return current
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future].slice(0, HISTORY_LIMIT),
      }
    })
  }, [])

  const redo = useCallback(() => {
    setHistory((current) => {
      const next = current.future[0]
      if (!next) return current
      return {
        past: [...current.past, current.present].slice(0, HISTORY_LIMIT),
        present: next,
        future: current.future.slice(1),
      }
    })
  }, [])

  useEffect(() => {
    if (legacyProject) return
    setSaveState('saving')
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history.present))
        localStorage.removeItem(LEGACY_STORAGE_KEY)
        setSaveState('saved')
      } catch {
        setSaveState('error')
      }
    }, 400)
    return () => window.clearTimeout(timer)
  }, [history.present, legacyProject])

  return {
    project: history.present,
    legacyProject,
    saveState,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    setTiles,
    updateSettings,
    updateColor,
    renameProject,
    replaceProject,
    resetProject,
    migrateProject,
    undo,
    redo,
  }
}
```

- [ ] **Step 4: 运行定向测试确认通过**

Run: `npm test -- src/hooks/useProject.test.tsx`

Expected: PASS。

---

### Task 7: 更新场地、色卡和统计界面

**Files:**
- Modify: `src/components/SettingsPanel.tsx`
- Modify: `src/components/SettingsPanel.test.tsx`
- Modify: `src/components/PalettePanel.tsx`
- Modify: `src/components/PalettePanel.test.tsx`
- Modify: `src/components/StatsPanel.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: 写场地设置失败测试**

将 `src/components/SettingsPanel.test.tsx` 完整替换为：

```ts
import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject } from '../types'
import SettingsPanel from './SettingsPanel'

function renderPanel(overrides: { tileCount?: number; showTileLines?: boolean } = {}) {
  const project = createDefaultProject()
  const onChange = vi.fn()
  const onTileSizeChange = vi.fn()
  render(
    <SettingsPanel
      settings={{ ...project.settings, showTileLines: overrides.showTileLines ?? true }}
      tileCount={overrides.tileCount ?? 0}
      onChange={onChange}
      onTileSizeChange={onTileSizeChange}
      onReset={vi.fn()}
    />,
  )
  return { onChange, onTileSizeChange }
}

describe('SettingsPanel single tile model', () => {
  it('offers one project tile size and no base cell setting', () => {
    renderPanel()
    const select = screen.getByLabelText('地板规格') as HTMLSelectElement
    expect([...select.options].map((option) => option.value)).toEqual(['25', '50', '75', '100'])
    expect(select.value).toBe('25')
    expect(screen.queryByLabelText('最小底格')).toBeNull()
    expect(screen.getByText(/48 列 × 32 行/)).toBeTruthy()
  })

  it('reports a selected tile size through the dedicated callback', () => {
    const { onTileSizeChange } = renderPanel()
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(onTileSizeChange).toHaveBeenCalledWith(50)
  })

  it('commits measured venue dimensions on blur', () => {
    const { onChange } = renderPanel()
    const width = screen.getByRole('spinbutton', { name: /场地宽度/ })
    fireEvent.change(width, { target: { value: '12.1' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.blur(width)
    expect(onChange).toHaveBeenCalledWith({ widthM: 12.1 })
  })

  it('exposes a 0.1–2px tile line slider with 0.1px steps', () => {
    renderPanel()
    const slider = screen.getByRole('slider', { name: '地板线宽' }) as HTMLInputElement
    expect(slider.min).toBe('0.1')
    expect(slider.max).toBe('2')
    expect(slider.step).toBe('0.1')
    expect(slider.value).toBe('1')
    expect(screen.getByLabelText('当前地板线宽').textContent).toBe('1.0px')
  })

  it('reports fractional tile line widths', () => {
    const { onChange } = renderPanel()
    fireEvent.change(screen.getByRole('slider', { name: '地板线宽' }), { target: { value: '0.3' } })
    expect(onChange).toHaveBeenCalledWith({ tileLineWidth: 0.3 })
  })

  it('disables tile line width when tile lines are hidden', () => {
    renderPanel({ showTileLines: false })
    expect((screen.getByRole('slider', { name: '地板线宽' }) as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByText('网格显示')).toBeNull()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/components/SettingsPanel.test.tsx`

Expected: FAIL，旧界面没有地板规格和新的线宽名称。

- [ ] **Step 3: 替换场地设置组件**

将 `src/components/SettingsPanel.tsx` 完整替换为：

```tsx
import { Grid3X3, RotateCcw, Ruler } from 'lucide-react'
import { getVenueLayout } from '../domain/venue'
import { TILE_SIZE_OPTIONS, type ProjectSettings, type TileSizeCm } from '../types'

type SettingsPanelProps = {
  settings: ProjectSettings
  tileCount: number
  onChange: (patch: Partial<ProjectSettings>) => void
  onTileSizeChange: (size: TileSizeCm) => void
  onReset: () => void
}

const presets = [
  { name: '12 × 8', widthM: 12, lengthM: 8 },
  { name: '20 × 10', widthM: 20, lengthM: 10 },
  { name: '28 × 15', widthM: 28, lengthM: 15 },
]

export default function SettingsPanel({
  settings,
  tileCount,
  onChange,
  onTileSizeChange,
  onReset,
}: SettingsPanelProps) {
  const layout = getVenueLayout(settings)
  const commitDimension = (key: 'widthM' | 'lengthM', value: string) => {
    const next = Number(value)
    if (Number.isFinite(next)) onChange({ [key]: next })
  }

  return (
    <section className="panel-section settings-section">
      <div className="section-heading">
        <h2><Ruler size={16} />场地设置</h2>
        <span>矩形场地</span>
      </div>
      <div className="preset-row">
        {presets.map((preset) => (
          <button
            type="button"
            key={preset.name}
            className={settings.widthM === preset.widthM && settings.lengthM === preset.lengthM ? 'active' : ''}
            onClick={() => onChange({ widthM: preset.widthM, lengthM: preset.lengthM })}
          >
            {preset.name} m
          </button>
        ))}
      </div>
      <div className="field-row">
        <label className="field-label">
          <span>场地宽度</span>
          <div className="input-with-suffix">
            <input
              key={`width-${settings.widthM}-${settings.tileSizeCm}`}
              type="number"
              min="1"
              max="100"
              step="0.25"
              defaultValue={settings.widthM}
              onBlur={(event) => commitDimension('widthM', event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <span>m</span>
          </div>
        </label>
        <label className="field-label">
          <span>场地长度</span>
          <div className="input-with-suffix">
            <input
              key={`length-${settings.lengthM}-${settings.tileSizeCm}`}
              type="number"
              min="1"
              max="100"
              step="0.25"
              defaultValue={settings.lengthM}
              onBlur={(event) => commitDimension('lengthM', event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <span>m</span>
          </div>
        </label>
      </div>
      <label className="field-label">
        <span>地板规格</span>
        <select
          aria-label="地板规格"
          value={settings.tileSizeCm}
          onChange={(event) => onTileSizeChange(Number(event.target.value) as TileSizeCm)}
        >
          {TILE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size} × {size} cm</option>)}
        </select>
      </label>
      <div className="venue-summary" role="status">
        已按 {settings.tileSizeCm}cm 地板取整为 {layout.widthM} × {layout.lengthM} m · {layout.cols} 列 × {layout.rows} 行，共 {layout.cols * layout.rows} 块
      </div>

      <div className="section-heading tile-line-heading">
        <h2><Grid3X3 size={16} />地板分隔线</h2>
      </div>
      <div className="toggle-row">
        <span>显示地板分隔线</span>
        <button
          type="button"
          role="switch"
          aria-label="显示地板分隔线"
          aria-checked={settings.showTileLines}
          className={`toggle ${settings.showTileLines ? 'active' : ''}`}
          onClick={() => onChange({ showTileLines: !settings.showTileLines })}
        >
          <span />
        </button>
      </div>
      <div className="tile-line-width-control">
        <input
          type="range"
          aria-label="地板线宽"
          min="0.1"
          max="2"
          step="0.1"
          value={settings.tileLineWidth}
          onChange={(event) => onChange({ tileLineWidth: Number(event.target.value) })}
          disabled={!settings.showTileLines}
        />
        <output aria-label="当前地板线宽">{settings.tileLineWidth.toFixed(1)}px</output>
      </div>

      <div className="section-heading quote-heading">
        <h2>报价参数</h2>
      </div>
      <div className="field-row">
        <label className="field-label">
          <span>损耗率</span>
          <div className="input-with-suffix">
            <input
              type="number"
              min="0"
              max="50"
              step="1"
              value={settings.lossRate}
              onChange={(event) => onChange({ lossRate: Math.min(50, Math.max(0, Number(event.target.value))) })}
            />
            <span>%</span>
          </div>
        </label>
        <label className="field-label">
          <span>运费</span>
          <div className="input-with-suffix">
            <span>¥</span>
            <input
              type="number"
              min="0"
              step="100"
              value={settings.freight}
              onChange={(event) => onChange({ freight: Math.max(0, Number(event.target.value)) })}
            />
          </div>
        </label>
      </div>
      <label className="field-label">
        <span>施工费</span>
        <div className="input-with-suffix">
          <span>¥</span>
          <input
            type="number"
            min="0"
            step="100"
            value={settings.installation}
            onChange={(event) => onChange({ installation: Math.max(0, Number(event.target.value)) })}
          />
        </div>
      </label>
      <button type="button" className="text-button reset-button" onClick={onReset} disabled={tileCount === 0}>
        <RotateCcw size={15} />
        恢复默认方案
      </button>
    </section>
  )
}
```

- [ ] **Step 4: 移除色卡区的地板尺寸**

在 `src/components/PalettePanel.tsx` 中删除 `selectedSizeCells`、`onSizeChange` 两个 prop 及对应解构；删除从 `<div className="section-heading size-heading">` 到该尺寸列表结束的整段 JSX。

在 `src/components/PalettePanel.test.tsx` 的 `ColorHarness` 中删除 `selectedSizeCells` 状态、`onSizeChange` prop，并向组件传入：

```tsx
<PalettePanel
  project={project}
  selectedColorId={selectedColorId}
  onColorChange={setSelectedColorId}
  onColorUpdate={updateColor}
  onOpenImport={() => {}}
  onClear={() => {}}
/>
```

追加测试：

```tsx
it('does not show a second tile size selector', () => {
  const { queryByText } = render(<ColorHarness />)
  expect(queryByText('地板尺寸')).toBeNull()
  expect(queryByText(/× .* 格/)).toBeNull()
})
```

- [ ] **Step 5: 更新统计表和样式**

在 `src/components/StatsPanel.tsx` 中：

- 将 `分色分尺寸用料` 改为 `分颜色用料`。
- 将表头 `颜色 / 尺寸` 改为 `颜色`。
- 将行 key 改为 `row.colorId`。
- 删除每行中的 `<small>{row.sizeLabel}</small>`。
- 将标题右侧项数改为 `{stats.tileSizeCm}cm · {stats.rows.length} 项`。

在 `src/styles.css` 中：

- 删除 `.size-heading`、`.size-list`、`.size-button`、`.size-preview` 及相关 hover/active 规则。
- 将 `.grid-heading` 改为 `.tile-line-heading`。
- 将 `.grid-width-control` 全部改为 `.tile-line-width-control`。
- 在场地设置样式附近加入：

```css
.venue-summary { margin: -2px 0 12px; padding: 9px 10px; border-radius: 8px; background: #f8fafc; color: #64748b; font-size: 10px; line-height: 1.6; }
```

- [ ] **Step 6: 运行定向测试确认通过**

Run: `npm test -- src/components/SettingsPanel.test.tsx src/components/PalettePanel.test.tsx`

Expected: PASS。

---

### Task 8: 画布改为单格渲染

**Files:**
- Create: `src/components/CanvasBoard.render.test.tsx`
- Modify: `src/components/CanvasBoard.tsx`

- [ ] **Step 1: 写画布渲染失败测试**

创建 `src/components/CanvasBoard.render.test.tsx`：

```tsx
import { render } from '@testing-library/react'
import { createDefaultProject } from '../types'
import CanvasBoard from './CanvasBoard'

function mockCanvasContext() {
  const context = {
    lineWidth: 0,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    setLineDash: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  return context
}

function renderBoard(project = createDefaultProject()) {
  return render(<CanvasBoard project={project} tool="brush" colorId="green" onTilesCommit={vi.fn()} />)
}

describe('CanvasBoard single tile rendering', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('draws one boundary line per tile coordinate', () => {
    const context = mockCanvasContext()
    renderBoard()
    expect(context.moveTo).toHaveBeenCalledTimes(82)
  })

  it('uses the project tile size to derive venue rows and columns', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const { container } = renderBoard(project)
    expect(context.moveTo).toHaveBeenCalledTimes(42)
    expect(container.querySelector('.canvas-badge')?.textContent).toContain('50cm')
    expect(container.querySelector('.canvas-badge')?.textContent).toContain('24 × 16')
    expect(container.querySelector('.canvas-badge')?.textContent).not.toContain('底格')
  })

  it('draws tile borders with the configured width', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.tileLineWidth = 0.3
    project.tiles = [{ id: 'tile', col: 1, row: 1, colorId: 'green' }]
    renderBoard(project)
    const widths: number[] = []
    context.strokeRect.mockImplementation(() => widths.push(context.lineWidth))
    renderBoard(project)
    expect(widths).toContain(0.3)
  })

  it('does not draw tile boundaries when tile lines are hidden', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.showTileLines = false
    project.tiles = [{ id: 'tile', col: 1, row: 1, colorId: 'green' }]
    renderBoard(project)
    expect(context.moveTo).toHaveBeenCalledTimes(0)
    expect(context.strokeRect).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/components/CanvasBoard.render.test.tsx`

Expected: FAIL，旧画布仍要求 `sizeCells`，并显示底格和网格。

- [ ] **Step 3: 更新画布导入、属性和坐标辅助函数**

在 `src/components/CanvasBoard.tsx` 中：

- 从 `../domain/grid` 的导入改为 `../domain/tiles`，并将 `fillEmptyGrid` 导入改名为 `fillEmptyTiles`。
- 导入 `getVenueLayout`。
- 删除 `snapDown`、`snapRectToSize`、`getGridDimensions` 导入。
- 删除 `sizeCells` prop 及解构。
- 将 `tileAt` 替换为：

```ts
function tileAt(tiles: Tile[], col: number, row: number): Tile | undefined {
  return tiles.find((tile) => tile.col === col && tile.row === row)
}
```

- 将 `boundingBoxOf` 替换为：

```ts
function boundingBoxOf(tiles: Tile[]): CellRect | null {
  if (tiles.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const tile of tiles) {
    minX = Math.min(minX, tile.col)
    minY = Math.min(minY, tile.row)
    maxX = Math.max(maxX, tile.col + 1)
    maxY = Math.max(maxY, tile.row + 1)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
```

- 将 `const grid = useMemo(...)` 替换为：

```ts
const layout = useMemo(() => getVenueLayout(project.settings), [project.settings])
```

- 将后续 `grid.cols` 改为 `layout.cols`，`grid.rows` 改为 `layout.rows`。

- [ ] **Step 4: 替换地板、边界线和悬停渲染**

将画布绘制中从 `for (const tile of displayTiles)` 开始到灰色网格绘制结束的整段替换为：

```ts
for (const tile of displayTiles) {
  context.fillStyle = colorMap.get(tile.colorId) ?? '#94A3B8'
  context.fillRect(fieldX + tile.col * step, fieldY + tile.row * step, step, step)
}

if (project.settings.showTileLines && step >= 5) {
  context.beginPath()
  for (let col = 0; col <= layout.cols; col += 1) {
    const x = fieldX + col * step
    context.moveTo(x, fieldY)
    context.lineTo(x, fieldY + fieldHeight)
  }
  for (let row = 0; row <= layout.rows; row += 1) {
    const y = fieldY + row * step
    context.moveTo(fieldX, y)
    context.lineTo(fieldX + fieldWidth, y)
  }
  context.strokeStyle = 'rgba(100, 116, 139, 0.24)'
  context.lineWidth = project.settings.tileLineWidth
  context.stroke()
}

if (project.settings.showTileLines) {
  for (const tile of displayTiles) {
    const inset = project.settings.tileLineWidth / 2
    context.strokeStyle = 'rgba(255, 255, 255, 0.72)'
    context.lineWidth = project.settings.tileLineWidth
    context.strokeRect(
      fieldX + tile.col * step + inset,
      fieldY + tile.row * step + inset,
      Math.max(0, step - project.settings.tileLineWidth),
      Math.max(0, step - project.settings.tileLineWidth),
    )
  }
}
```

将悬停预览整段替换为：

```ts
if (hoverCell && (tool === 'brush' || tool === 'eraser')) {
  if (tool === 'eraser') {
    const target = tileAt(displayTiles, hoverCell.x, hoverCell.y)
    if (target) {
      context.fillStyle = 'rgba(239, 68, 68, 0.18)'
      context.fillRect(fieldX + target.col * step, fieldY + target.row * step, step, step)
      context.strokeStyle = '#DC2626'
      context.lineWidth = 2
      context.strokeRect(fieldX + target.col * step, fieldY + target.row * step, step, step)
    }
  } else {
    context.globalAlpha = 0.5
    context.fillStyle = colorMap.get(colorId) ?? '#2563EB'
    context.fillRect(fieldX + hoverCell.x * step, fieldY + hoverCell.y * step, step, step)
    context.globalAlpha = 1
    context.strokeStyle = '#1D4ED8'
    context.lineWidth = 2
    context.strokeRect(fieldX + hoverCell.x * step, fieldY + hoverCell.y * step, step, step)
  }
}
```

将矩形预览循环替换为：

```ts
for (const position of rectTilePositions(rectDraft)) {
  context.globalAlpha = 0.45
  context.fillStyle = colorMap.get(colorId) ?? '#2563EB'
  context.fillRect(fieldX + position.x * step, fieldY + position.y * step, step, step)
  context.globalAlpha = 1
}
```

将选中地板描边替换为：

```ts
context.strokeRect(
  fieldX + tile.col * step + 1,
  fieldY + tile.row * step + 1,
  step - 2,
  step - 2,
)
```

- [ ] **Step 5: 更新依赖、视口和画布信息**

- 将绘制 effect 依赖中的 `project.settings.gridWidth`、`project.settings.showGrid`、`sizeCells` 替换为 `project.settings.tileLineWidth`、`project.settings.showTileLines`。
- 将所有 `fitViewport(..., grid.cols, grid.rows, ...)` 改为使用 `layout.cols`、`layout.rows`。
- 将画布徽标替换为：

```tsx
<div className="canvas-badge">
  {layout.widthM} × {layout.lengthM} m
  <span>{project.settings.tileSizeCm}cm 地板</span>
  <span>{layout.cols} × {layout.rows} 块</span>
</div>
```

- [ ] **Step 6: 运行渲染测试确认通过**

Run: `npm test -- src/components/CanvasBoard.render.test.tsx`

Expected: PASS。此时交互函数仍可能引用旧变量，由 Task 9 处理。

---

### Task 9: 画布交互改为单格坐标

**Files:**
- Create: `src/components/CanvasBoard.interaction.test.tsx`
- Modify: `src/components/CanvasBoard.tsx`

- [ ] **Step 1: 写画布交互失败测试**

创建 `src/components/CanvasBoard.interaction.test.tsx`：

```tsx
import { fireEvent, render } from '@testing-library/react'
import { createDefaultProject, type DesignProject } from '../types'
import { fitViewport } from '../domain/viewport'
import { getVenueLayout } from '../domain/venue'
import CanvasBoard from './CanvasBoard'

function mockCanvasContext() {
  const context = {
    lineWidth: 0, setTransform: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    strokeRect: vi.fn(), setLineDash: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
}

function pointAtCell(project: DesignProject, x: number, y: number) {
  const layout = getVenueLayout(project.settings)
  const viewport = fitViewport(800, 600, layout.cols, layout.rows, 24)
  return {
    clientX: viewport.offsetX + (x + 0.1) * 24 * viewport.zoom,
    clientY: viewport.offsetY + (y + 0.1) * 24 * viewport.zoom,
  }
}

function preparePointer(canvas: HTMLCanvasElement) {
  canvas.setPointerCapture = vi.fn()
  canvas.hasPointerCapture = vi.fn(() => false)
}

function dispatchPointer(canvas: HTMLCanvasElement, type: string, point: { clientX: number; clientY: number }) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, ...point })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(canvas, event)
}

function renderBoard(project: DesignProject, tool: 'brush' | 'rect' | 'select' | 'eraser' | 'fill', onTilesCommit: (tiles: unknown[]) => void) {
  return render(<CanvasBoard project={project} tool={tool} colorId="green" onTilesCommit={onTilesCommit} />)
}

describe('CanvasBoard single tile interactions', () => {
  beforeEach(() => {
    mockCanvasContext()
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('places a brush tile at the pointed coordinate', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'brush', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 5, 5)
    dispatchPointer(canvas, 'pointerdown', point)
    dispatchPointer(canvas, 'pointerup', point)
    expect(onTilesCommit.mock.calls[0][0]).toEqual([
      expect.objectContaining({ col: 5, row: 5 }),
    ])
  })

  it('paints every coordinate in a rectangle', () => {
    const project = createDefaultProject()
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'rect', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 2, 2))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 4, 3))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 4, 3))
    const tiles = onTilesCommit.mock.calls[0][0]
    expect(tiles.map((tile: { col: number; row: number }) => [tile.col, tile.row])).toEqual([
      [2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3],
    ])
  })

  it('erases only the tile at the pointer coordinate', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'erase', col: 1, row: 1, colorId: 'green' },
      { id: 'keep', col: 2, row: 2, colorId: 'blue' },
    ]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'eraser', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 1, 1)
    dispatchPointer(canvas, 'pointerdown', point)
    dispatchPointer(canvas, 'pointerup', point)
    expect(onTilesCommit.mock.calls[0][0].map((tile: { id: string }) => tile.id)).toEqual(['keep'])
  })

  it('fills empty coordinates without covering existing tiles', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    project.tiles = [{ id: 'keep', col: 1, row: 1, colorId: 'blue' }]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'fill', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 2, 2)
    dispatchPointer(canvas, 'pointerdown', point)
    const tiles = onTilesCommit.mock.calls[0][0]
    expect(tiles).toHaveLength(24 * 16)
    expect(tiles.find((tile: { col: number; row: number }) => tile.col === 1 && tile.row === 1)?.colorId).toBe('blue')
  })

  it('moves selected tiles by whole coordinates', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'move', col: 0, row: 0, colorId: 'green' }]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'select', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 3, 0))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 3, 0))
    expect(onTilesCommit.mock.calls[0][0]).toEqual([
      expect.objectContaining({ id: 'move', col: 3, row: 0 }),
    ])
  })

  it('pastes one tile to the right without overlapping the original', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'original', col: 1, row: 1, colorId: 'green' }]
    const onTilesCommit = vi.fn()
    const { container, getByRole } = renderBoard(project, 'select', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 1, 1))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 1, 1))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 1, 1))
    fireEvent.click(getByRole('button', { name: '复制' }))
    fireEvent.click(getByRole('button', { name: '粘贴' }))
    expect(onTilesCommit.mock.calls[0][0].map((tile: { col: number; row: number }) => [tile.col, tile.row])).toEqual([
      [1, 1], [2, 1],
    ])
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/components/CanvasBoard.interaction.test.tsx`

Expected: FAIL，旧交互仍写入 `x / y / sizeCells`。

- [ ] **Step 3: 替换粘贴、绘制和矩形交互**

- 将 `pasteClipboard` 中的偏移计算替换为：

```ts
const offsetX = box ? box.width : 1
const offsetY = 0
```

- 将 `applyDraw` 中画笔分支替换为：

```ts
gesture.tiles = placeTile(
  gesture.tiles,
  { id: createId('tile'), col: cell.x, row: cell.y, colorId },
  layout,
)
gesture.changed = true
```

- 将填充调用替换为：

```ts
onTilesCommit(fillEmptyTiles(project.tiles, layout, colorId))
```

- 将矩形按下时的矩形计算替换为：

```ts
const rect = normalizeRect(cell.x, cell.y, cell.x, cell.y)
```

- 将矩形拖动分支替换为：

```ts
gesture.rect = normalizeRect(gesture.startCell.x, gesture.startCell.y, clamped.x, clamped.y)
```

- 将移动分支中的位移替换为：

```ts
clamped.x - gesture.startCell.x,
clamped.y - gesture.startCell.y,
```

- 将矩形完成调用替换为：

```ts
onTilesCommit(fillRectArea(project.tiles, gesture.rect, colorId, layout))
```

- [ ] **Step 4: 运行交互测试确认通过**

Run: `npm test -- src/components/CanvasBoard.interaction.test.tsx src/components/CanvasBoard.render.test.tsx`

Expected: PASS。

---

### Task 10: 接入规格切换确认与旧项目迁移窗口

**Files:**
- Create: `src/components/ProjectMigrationDialog.tsx`
- Create: `src/components/ProjectMigrationDialog.test.tsx`
- Create: `src/App.test.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: 写迁移窗口失败测试**

创建 `src/components/ProjectMigrationDialog.test.tsx`：

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import ProjectMigrationDialog from './ProjectMigrationDialog'

describe('ProjectMigrationDialog', () => {
  it('requires an explicit tile size and confirmation', () => {
    const onConfirm = vi.fn()
    render(<ProjectMigrationDialog projectName="旧方案" onConfirm={onConfirm} />)
    fireEvent.change(screen.getByLabelText('迁移地板规格'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: '迁移并打开' }))
    expect(onConfirm).toHaveBeenCalledWith(50)
    expect(screen.getByText(/旧图案会清空/)).toBeTruthy()
  })

  it('allows cancelling an imported legacy project', () => {
    const onCancel = vi.fn()
    render(<ProjectMigrationDialog projectName="旧方案" onConfirm={vi.fn()} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/components/ProjectMigrationDialog.test.tsx`

Expected: FAIL，组件尚不存在。

- [ ] **Step 3: 实现迁移窗口**

创建 `src/components/ProjectMigrationDialog.tsx`：

```tsx
import { useState } from 'react'
import { TILE_SIZE_OPTIONS, type TileSizeCm } from '../types'

type ProjectMigrationDialogProps = {
  projectName: string
  onConfirm: (tileSizeCm: TileSizeCm) => void
  onCancel?: () => void
}

export default function ProjectMigrationDialog({
  projectName,
  onConfirm,
  onCancel,
}: ProjectMigrationDialogProps) {
  const [tileSizeCm, setTileSizeCm] = useState<TileSizeCm>(25)
  return (
    <div className="dialog-backdrop">
      <div className="import-dialog migration-dialog" role="dialog" aria-modal="true" aria-labelledby="migration-title">
        <div className="dialog-header">
          <div>
            <h2 id="migration-title">迁移旧项目</h2>
            <p>{projectName} 使用旧版混铺格式，需要选择统一的地板规格。</p>
          </div>
        </div>
        <div className="dialog-body">
          <label className="field-label">
            <span>迁移地板规格</span>
            <select
              aria-label="迁移地板规格"
              value={tileSizeCm}
              onChange={(event) => setTileSizeCm(Number(event.target.value) as TileSizeCm)}
            >
              {TILE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size} × {size} cm</option>)}
            </select>
          </label>
          <div className="import-note">项目名称、色卡和报价参数会保留；旧图案会清空，场地按新规格向下取整。</div>
          <div className="dialog-footer">
            <span>迁移后生成 v2 项目文件。</span>
            <div className="migration-actions">
              {onCancel && <button type="button" className="secondary-button" onClick={onCancel}>取消</button>}
              <button type="button" className="primary-button" onClick={() => onConfirm(tileSizeCm)}>迁移并打开</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: 写规格切换失败测试**

创建 `src/App.test.tsx`：

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject } from './types'
import * as projectExports from './domain/export'
import App from './App'

vi.mock('./domain/export', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./domain/export')>()),
  exportProjectJson: vi.fn(),
  exportMaterialCsv: vi.fn(),
  exportQuoteHtml: vi.fn(),
  exportPng: vi.fn(),
}))

vi.mock('./components/CanvasBoard', () => ({
  default: ({ project }: { project: { tiles: unknown[]; settings: { tileSizeCm: number } } }) => (
    <div data-testid="canvas" data-tiles={project.tiles.length} data-size={project.settings.tileSizeCm} />
  ),
}))

describe('App tile size changes', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the project unchanged when confirmation is cancelled', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'tile', col: 0, row: 0, colorId: 'green' }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(screen.getByTestId('canvas').getAttribute('data-size')).toBe('25')
    expect(screen.getByTestId('canvas').getAttribute('data-tiles')).toBe('1')
  })

  it('clears tiles after confirmed tile size change', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'tile', col: 0, row: 0, colorId: 'green' }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(screen.getByTestId('canvas').getAttribute('data-size')).toBe('50')
    expect(screen.getByTestId('canvas').getAttribute('data-tiles')).toBe('0')
  })

  it('blocks exports until a local legacy project is migrated', () => {
    const current = createDefaultProject('旧方案')
    localStorage.setItem('floor-canvas-project-v1', JSON.stringify({
      ...current,
      version: 1,
      settings: {
        widthM: 12,
        lengthM: 8,
        baseCellCm: 25,
        lossRate: 5,
        freight: 800,
        installation: 0,
        showGrid: true,
        gridWidth: 1,
      },
      tileSizes: [],
      tiles: [],
    }))
    render(<App />)
    expect(screen.getByRole('dialog', { name: '迁移旧项目' })).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true })
    expect(projectExports.exportProjectJson).not.toHaveBeenCalled()
    expect(screen.getByText('请先完成旧项目迁移')).toBeTruthy()
  })
})
```

- [ ] **Step 5: 运行测试确认失败**

Run: `npm test -- src/App.test.tsx`

Expected: FAIL，旧 App 仍传入选中的尺寸倍率，没有规格确认，并且迁移期间仍可导出。

- [ ] **Step 6: 更新 App 状态与切换处理**

在 `src/App.tsx` 中：

- 加入 `LegacyProjectError`、`migrateLegacyProject`、`LegacyProject`、`TileSizeCm` 导入。
- 加入 `ProjectMigrationDialog` 导入。
- 从 `useProject` 解构 `legacyProject`、`migrateProject`。
- 删除 `selectedSizeCells` 状态；将原 effect 保留为颜色有效性检查，删除 `tileSizes` / `selectedSizeCells` 分支和依赖。
- 新增 `pendingLegacyProject` 状态。

加入规格切换函数：

```ts
const handleTileSizeChange = (tileSizeCm: TileSizeCm) => {
  if (tileSizeCm === project.settings.tileSizeCm) return
  if (
    project.tiles.length > 0 &&
    !window.confirm(`切换为 ${tileSizeCm}cm 地板会清空当前 ${project.tiles.length} 块图案，并重新计算场地。确定继续吗？`)
  ) {
    return
  }
  updateSettings({ tileSizeCm })
  notify(`已切换为 ${tileSizeCm}cm 地板`)
}
```

将项目导入捕获分支改为：

```ts
} catch (reason) {
  if (reason instanceof LegacyProjectError) {
    setPendingLegacyProject(reason.project)
  } else {
    notify(reason instanceof Error ? reason.message : '项目导入失败')
  }
}
```

在 `notify` 定义后加入迁移期间的导出守卫：

```ts
const migrationPending = Boolean(legacyProject || pendingLegacyProject)
const canExport = useCallback(() => {
  if (migrationPending) {
    notify('请先完成旧项目迁移')
    return false
  }
  return true
}, [migrationPending, notify])
```

在键盘监听函数的目标元素检查之后、任何快捷键分支之前加入：

```ts
if (migrationPending) return
```

并将该 effect 的依赖数组加入 `migrationPending`。

- [ ] **Step 7: 更新 App 组件接线**

- `exportPng(project, mode)` 删除第三个参数。
- `PalettePanel` 删除 `selectedSizeCells`、`onSizeChange`。
- `CanvasBoard` 删除 `sizeCells`。
- `SettingsPanel` 传入 `onTileSizeChange={handleTileSizeChange}`。
- 在 `handleExportPng` 开头加入 `if (!canExport()) return`。
- 将 Header 的三个导出回调改为：

```tsx
onExportProject={() => {
  if (!canExport()) return
  exportProjectJson(project)
  notify('项目文件已导出')
}}
onExportCsv={() => {
  if (!canExport()) return
  exportMaterialCsv(project)
  notify('用料表已导出')
}}
onExportQuote={() => {
  if (!canExport()) return
  exportQuoteHtml(project)
  notify('报价单已导出')
}}
```

- 在 `ImportDialog` 后加入：

```tsx
{legacyProject && (
  <ProjectMigrationDialog
    projectName={legacyProject.name}
    onConfirm={(size) => {
      migrateProject(size)
      notify('旧项目迁移成功')
    }}
  />
)}

{pendingLegacyProject && (
  <ProjectMigrationDialog
    projectName={pendingLegacyProject.name}
    onCancel={() => setPendingLegacyProject(null)}
    onConfirm={(size) => {
      replaceProject(migrateLegacyProject(pendingLegacyProject, size))
      setPendingLegacyProject(null)
      notify('旧项目迁移成功')
    }}
  />
)}
```

- [ ] **Step 8: 运行定向测试确认通过**

Run: `npm test -- src/components/ProjectMigrationDialog.test.tsx src/App.test.tsx`

Expected: PASS。

---

### Task 11: 清理旧概念并完成组件接线

**Files:**
- Create: `src/components/ImportDialog.test.tsx`
- Modify: `src/components/ImportDialog.tsx`
- Modify: `src/styles.css`
- Delete: `src/domain/grid.ts`
- Delete: `src/domain/grid.test.ts`
- Delete: `src/components/CanvasBoard.test.tsx`

- [ ] **Step 1: 写模板替换确认失败测试**

创建 `src/components/ImportDialog.test.tsx`：

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject } from '../types'
import ImportDialog from './ImportDialog'

describe('ImportDialog pattern replacement', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the current pattern when template replacement is cancelled', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'keep', col: 0, row: 0, colorId: 'green' }]
    const onApplyTiles = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<ImportDialog project={project} onClose={vi.fn()} onApplyTiles={onApplyTiles} />)
    fireEvent.click(screen.getByRole('button', { name: /图案模板/ }))
    fireEvent.click(screen.getByRole('button', { name: /棋盘格/ }))
    expect(onApplyTiles).not.toHaveBeenCalled()
  })

  it('applies the template after replacement is confirmed', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'replace', col: 0, row: 0, colorId: 'green' }]
    const onApplyTiles = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ImportDialog project={project} onClose={vi.fn()} onApplyTiles={onApplyTiles} />)
    fireEvent.click(screen.getByRole('button', { name: /图案模板/ }))
    fireEvent.click(screen.getByRole('button', { name: /棋盘格/ }))
    expect(onApplyTiles).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/components/ImportDialog.test.tsx`

Expected: FAIL，旧实现点击模板后直接替换，取消确认无效。

- [ ] **Step 3: 更新图片导入界面与模板确认**

在 `src/components/ImportDialog.tsx` 中：

- 导入 `getVenueLayout`。
- 删除 `mergeLarge` 状态。
- 将图片转换调用改为：

```ts
const layout = getVenueLayout(project.settings)
const colorGrid = imageToColorGrid(image, layout.cols, layout.rows, project.colors)
const tiles = colorGridToTiles(colorGrid, project.colors)
```

- 删除“自动合并 2 × 2 同色区域”的整个 `label`。
- 将采样说明改为：

```tsx
<div className="import-note">
  图片会按当前场地 {getVenueLayout(project.settings).cols} × {getVenueLayout(project.settings).rows} 块地板采样，一个像素对应一块地板，并匹配到现有 {project.colors.length} 色色卡。
</div>
```

将模板应用函数完整替换为：

```ts
const applyTemplate = (templateId: TemplateId) => {
  if (
    project.tiles.length > 0 &&
    !window.confirm(`套用模板会替换当前 ${project.tiles.length} 块地板，确定继续吗？`)
  ) {
    return
  }
  onApplyTiles(generateTemplate(templateId, project))
  onClose()
}
```

- [ ] **Step 4: 运行导入界面定向测试**

Run: `npm test -- src/components/ImportDialog.test.tsx`

Expected: PASS。

- [ ] **Step 5: 补充迁移和场地提示样式**

在 `src/styles.css` 中删除已不再使用的 `.checkbox-row` 全部规则，并加入：

```css
.migration-dialog { width: min(460px, 100%); }
.migration-actions { display: flex; gap: 8px; }
```

- [ ] **Step 6: 删除旧模型文件**

删除：

- `src/domain/grid.ts`
- `src/domain/grid.test.ts`
- `src/components/CanvasBoard.test.tsx`

新的 `tiles.test.ts`、`CanvasBoard.render.test.tsx` 和 `CanvasBoard.interaction.test.tsx` 已覆盖原测试职责。

- [ ] **Step 7: 检查旧概念残留**

使用 Grep 工具在 `src` 搜索：`baseCellCm|sizeCells|tileSizes|showGrid|gridWidth|getGridDimensions|snapDown|snapRectToSize|最小底格|底格|网格显示|网格线宽`

Expected: 无匹配。若仍有匹配，按新模型继续替换；测试文件名和说明文字中的旧网格描述也删除。

- [ ] **Step 8: 运行完整测试**

Run: `npm test`

Expected: PASS，所有测试文件通过，无旧模型运行时错误。

- [ ] **Step 9: 运行生产构建**

Run: `npm run build`

Expected: `tsc --noEmit` 和 `vite build` 均成功。

---

### Task 12: 浏览器验收与最终交付

**Files:**
- No source changes unless verification finds a defect.

- [ ] **Step 1: 启动预览**

Run: `npm run dev -- --host localhost --port 5173`

Expected: Vite 输出本地预览地址。

- [ ] **Step 2: 验证单一地板模型**

1. 打开预览页面。
2. 确认界面不再出现“底格”“最小底格”“网格尺寸”。
3. 确认色卡区没有地板尺寸列表。
4. 确认画布徽标显示“场地 + 地板规格 + 完整块数”。

- [ ] **Step 3: 验证场地向下取整**

1. 选择 `50 × 50cm` 地板。
2. 将场地宽度输入 `12.1`，长度输入 `8`。
3. 失焦或按回车。
4. 确认实际场地变为 `12 × 8m`，显示 `24 列 × 16 行`。
5. 在右侧边缘铺一块地板，再将宽度改为 `11m`，确认越界地板被移除。

- [ ] **Step 4: 验证规格切换确认**

1. 确保场地已有图案。
2. 从 50cm 切换到 75cm。
3. 取消一次，确认图案和规格不变。
4. 再次切换并确认，确认图案清空、场地按 75cm 重新向下取整。

- [ ] **Step 5: 验证分隔线**

1. 关闭“显示地板分隔线”，确认地板边界和定位线消失。
2. 重新打开，将线宽改为 `0.3px` 和 `2px`，确认边界同步变化。
3. 确认隐藏时线宽滑杆禁用。

- [ ] **Step 6: 验证图片、模板与导出**

1. 图片导入说明显示“一个像素对应一块地板”，没有 2×2 合并选项。
2. 套用棋盘格模板，确认每块地板都是当前规格。
3. 导出 JSON、CSV、报价 HTML、效果 PNG 和施工 PNG。
4. 确认项目标题、地板规格、块数、面积和报价一致。
5. 重新导入导出的 JSON，确认图案恢复。

- [ ] **Step 7: 验证旧项目迁移**

1. 使用包含 `version: 1` 的旧项目文件导入。
2. 确认出现迁移窗口。
3. 选择 50cm 并确认。
4. 确认名称、色卡和报价参数保留，图案清空，项目变为 v2。
5. 刷新页面，确认迁移结果保存。

- [ ] **Step 8: 最终检查**

Run: `npm test && npm run build`

Expected: 全部测试通过，生产构建成功，浏览器控制台无错误或警告。

---

## 计划自查

- 规格对应：Task 1、7、8、9、10。
- 场地向下取整：Task 1、6、7、12。
- 单格铺装与编辑：Task 2、8、9。
- 切换确认清空：Task 6、10、12。
- v1 迁移：Task 5、6、10、12。
- 图片和模板：Task 4、11、12。
- 统计和导出：Task 3、5、12。
- 分隔线：Task 7、8、12。
- 无底格和混铺残留：Task 11。
- 测试、构建和浏览器验收：Task 12。
