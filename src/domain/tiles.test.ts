import type { Tile } from '../types'
import {
  eraseAt,
  eraseContained,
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

  it('floors fractional rectangle endpoints', () => {
    expect(normalizeRect(2.9, 1.1, 0.2, 0.2)).toEqual({ x: 0, y: 0, width: 3, height: 2 })
  })

  it('emits only integer coordinates for a fractional rectangle', () => {
    const positions = rectTilePositions({ x: 0.5, y: 1.2, width: 2.9, height: 1.9 })
    expect(positions).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ])
    expect(positions.every((position) => Number.isInteger(position.x) && Number.isInteger(position.y))).toBe(true)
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

  it('returns the original array when the existing tile has the same color', () => {
    const before = [tile('same', 1, 1)]
    expect(placeTile(before, tile('same', 1, 1), layout)).toBe(before)
  })

  it('replaces an existing tile inside the filled rectangle', () => {
    const result = fillRectArea([tile('old', 1, 1)], { x: 1, y: 1, width: 1, height: 1 }, 'blue', layout)
    expect(result).toHaveLength(1)
    expect(result[0].id).not.toBe('old')
    expect(result[0].colorId).toBe('blue')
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

  it('removes only tiles inside the rectangle', () => {
    const result = eraseContained(
      [tile('in', 1, 1), tile('edge', 4, 4), tile('out', 5, 5)],
      { x: 1, y: 1, width: 3, height: 3 },
    )
    expect(result.map((item) => item.id)).toEqual(['edge', 'out'])
  })

  it('truncates fractional movement deltas', () => {
    const result = moveTiles([tile('move', 1, 1)], ['move'], 1.7, -0.5, layout)
    expect(result[0]).toMatchObject({ col: 2, row: 1 })
  })

  it('truncates fractional paste deltas', () => {
    const result = pasteTiles([], [tile('copy', 1, 1)], 1.7, -0.5, layout)
    expect(result[0]).toMatchObject({ col: 2, row: 1 })
    expect(result[0].id).not.toBe('copy')
  })

  it('returns the original array when no ids match', () => {
    const before = [tile('a', 1, 1)]
    expect(moveTiles(before, ['missing'], 1, 1, layout)).toBe(before)
  })

  it('returns the original array for an empty clipboard', () => {
    const before = [tile('a', 1, 1)]
    expect(pasteTiles(before, [], 1, 1, layout)).toBe(before)
  })
})
