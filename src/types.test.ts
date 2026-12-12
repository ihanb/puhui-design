import {
  clampRgbChannel,
  createDefaultProject,
  hexToRgb,
  rgbToHex,
} from './types'

describe('floor color RGB conversion', () => {
  it('converts HEX colors to RGB channels', () => {
    expect(hexToRgb('#34D399')).toEqual({ r: 52, g: 211, b: 153 })
    expect(hexToRgb('60A5FA')).toEqual({ r: 96, g: 165, b: 250 })
  })

  it('formats RGB channels as uppercase HEX', () => {
    expect(rgbToHex({ r: 18, g: 52, b: 86 })).toBe('#123456')
    expect(rgbToHex({ r: 0, g: 255, b: 13 })).toBe('#00FF0D')
  })

  it('clamps and rounds RGB input', () => {
    expect(clampRgbChannel(-5)).toBe(0)
    expect(clampRgbChannel(300)).toBe(255)
    expect(clampRgbChannel(12.6)).toBe(13)
    expect(clampRgbChannel(Number.NaN)).toBe(0)
  })

  it('falls back to black for an invalid HEX color', () => {
    expect(hexToRgb('not-a-color')).toEqual({ r: 0, g: 0, b: 0 })
  })
})

describe('default floor design model', () => {
  it('creates a canonical v2 project with one tile size and no tiles', () => {
    const project = createDefaultProject()

    expect(project.version).toBe(2)
    expect(project.settings.widthM).toBe(12)
    expect(project.settings.lengthM).toBe(8)
    expect(project.settings.tileSizeCm).toBe(25)
    expect(project.settings.showTileLines).toBe(true)
    expect(project.settings.tileLineWidth).toBe(1)
    expect(project.settings.showCourtLines).toBe(true)
    expect(project.courts).toEqual([])
    expect(project.colors).toHaveLength(6)
    expect(project.tiles).toEqual([])
    expect(project).not.toHaveProperty('tileSizes')
    expect(project.settings).not.toHaveProperty('baseCellCm')
  })
})
