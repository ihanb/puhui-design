import { DEFAULT_COLORS } from '../types'
import { colorGridToTiles, quantizePixels } from './image'

describe('image pixelation', () => {
  it('maps pixels to the nearest palette color', () => {
    const pixels = new Uint8ClampedArray([
      52, 211, 153, 255,
      96, 165, 250, 255,
    ])

    expect(quantizePixels(pixels, DEFAULT_COLORS)).toEqual(['green', 'blue'])
  })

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
})
