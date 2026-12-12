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
