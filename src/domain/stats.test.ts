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
