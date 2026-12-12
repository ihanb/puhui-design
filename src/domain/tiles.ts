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
  const minX = Math.floor(Math.min(x1, x2))
  const minY = Math.floor(Math.min(y1, y2))
  const maxX = Math.floor(Math.max(x1, x2))
  const maxY = Math.floor(Math.max(y1, y2))
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  }
}

export function rectTilePositions(rect: CellRect): { x: number; y: number }[] {
  const x = Math.floor(rect.x)
  const y = Math.floor(rect.y)
  const width = Math.floor(rect.width)
  const height = Math.floor(rect.height)
  const positions: { x: number; y: number }[] = []
  for (let row = y; row < y + height; row += 1) {
    for (let col = x; col < x + width; col += 1) {
      positions.push({ x: col, y: row })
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
  const x = Math.floor(rect.x)
  const y = Math.floor(rect.y)
  const width = Math.floor(rect.width)
  const height = Math.floor(rect.height)
  return tiles.filter(
    (tile) =>
      tile.col >= x &&
      tile.row >= y &&
      tile.col < x + width &&
      tile.row < y + height,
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

  let clampedX = Math.trunc(dx)
  let clampedY = Math.trunc(dy)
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
  let clampedX = Math.trunc(dx)
  let clampedY = Math.trunc(dy)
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
