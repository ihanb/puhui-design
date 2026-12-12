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
