import { createDefaultProject, type CourtOverlay } from '../types'
import {
  COURT_LINE_WIDTH_M,
  courtCorners,
  courtGeometry,
  createCourtOverlay,
  isPointInCourt,
  SPORT_COURTS,
} from './sportCourts'

function overlay(patch: Partial<CourtOverlay['transform']> = {}): CourtOverlay {
  return {
    id: 'court-1',
    sportId: 'basketball',
    widthM: 28,
    lengthM: 15,
    lineColor: '#2563EB',
    lineWidthCm: 5, locked: false,
    transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0, ...patch },
  }
}

describe('sport court overlay', () => {
  it.each(SPORT_COURTS)('creates a centered overlay for $name', (court) => {
    const project = createDefaultProject()
    project.settings.widthM = 20
    project.settings.lengthM = 10

    const result = createCourtOverlay(court.id, project.settings)

    expect(result).toMatchObject({
      sportId: court.id,
      widthM: court.widthM,
      lengthM: court.lengthM,
      lineColor: '#2563EB',
      lineWidthCm: 5,
      transform: { centerXM: 10, centerYM: 5, scale: 1, rotationDeg: 0 },
    })
    expect(result.id).toMatch(/^court-/)
  })

  it('offsets each additional court so overlapping shapes stay distinguishable', () => {
    const project = createDefaultProject()
    const first = createCourtOverlay('basketball', project.settings, 0)
    const second = createCourtOverlay('tennis', project.settings, 1)

    expect(first.transform.centerXM).toBe(6)
    expect(second.transform.centerXM).toBe(7)
    expect(second.transform.centerYM).toBe(5)
    expect(first.id).not.toBe(second.id)
    expect(second.sportId).toBe('tennis')
  })

  it('does not touch venue dimensions or floor data when inserting', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'keep', col: 0, row: 0, colorId: 'blue' }]
    createCourtOverlay('basketball', project.settings)

    expect(project.settings.widthM).toBe(12)
    expect(project.settings.lengthM).toBe(8)
    expect(project.tiles).toHaveLength(1)
  })
})

describe('court line geometry', () => {
  const layout = { cols: 112, rows: 60, widthM: 28, lengthM: 15 }

  it('keeps every line and arc of the basketball court', () => {
    const geometry = courtGeometry(overlay(), layout)

    expect(geometry.segments).toHaveLength(15)
    expect(geometry.arcs).toHaveLength(5)
    expect(geometry.lineWidthM).toBe(COURT_LINE_WIDTH_M)
    expect(geometry.segments[0]).toMatchObject({ x1: 0, x2: 28, y1: 0, y2: 0 })
    expect(geometry.arcs[0]).toMatchObject({ cx: 14, cy: 7.5 })
    expect(geometry.arcs[0].r).toBeCloseTo(1.8)
  })

  it('keeps the real standard size instead of stretching to the venue', () => {
    const bigger = { cols: 200, rows: 120, widthM: 50, lengthM: 30 }
    const geometry = courtGeometry(overlay({ centerXM: 25, centerYM: 15 }), bigger)

    // 50 × 30 m 场地里，篮球场仍是 28 × 15 m，居中后横向 11 ~ 39 m、纵向 7.5 ~ 22.5 m
    expect(geometry.segments[0]).toMatchObject({ x1: 11, x2: 39, y1: 7.5, y2: 7.5 })
    expect(geometry.segments[1]).toMatchObject({ x1: 39, x2: 39, y1: 7.5, y2: 22.5 })
    expect(geometry.arcs[0].r).toBeCloseTo(1.8)
  })

  it('applies the user scale and center offset', () => {
    const geometry = courtGeometry(overlay({ scale: 0.5, centerXM: 10, centerYM: 6 }), layout)

    expect(geometry.segments[0]).toMatchObject({ x1: 3, x2: 17 })
    expect(geometry.arcs[0].r).toBeCloseTo(0.9)
    expect(geometry.arcs[0].cx).toBeCloseTo(10)
    expect(geometry.arcs[0].cy).toBeCloseTo(6)
  })

  it('rotates the court around its center', () => {
    const geometry = courtGeometry(overlay({ rotationDeg: 90 }), layout)
    const first = geometry.segments[0]

    expect(first.x1).toBeCloseTo(first.x2)
    expect(Math.hypot(first.x2 - first.x1, first.y2 - first.y1)).toBeCloseTo(28)
    expect(geometry.arcs[0].startDeg).toBeCloseTo(90)
  })

  it('uses the overlay line width in meters', () => {
    const geometry = courtGeometry({ ...overlay(), lineWidthCm: 12 }, layout)
    expect(geometry.lineWidthM).toBeCloseTo(0.12)
  })

  it('returns empty geometry for an unknown sport', () => {
    const geometry = courtGeometry(
      { sportId: 'soccer', widthM: 10, lengthM: 10 },
      { cols: 10, rows: 10, widthM: 10, lengthM: 10 },
    )

    expect(geometry.segments).toHaveLength(0)
    expect(geometry.arcs).toHaveLength(0)
  })
})

describe('court hit testing and bounds', () => {
  it('detects points inside and outside the shape', () => {
    expect(isPointInCourt(overlay(), { x: 14, y: 7.5 })).toBe(true)
    expect(isPointInCourt(overlay(), { x: 0.5, y: 0.5 })).toBe(true)
    expect(isPointInCourt(overlay(), { x: 35, y: 7.5 })).toBe(false)
    expect(isPointInCourt(overlay(), { x: 14, y: -2 })).toBe(false)
  })

  it('accounts for user scale when hit testing', () => {
    const scaled = overlay({ scale: 0.5 })
    expect(isPointInCourt(scaled, { x: 8, y: 7.5 })).toBe(true)
    expect(isPointInCourt(scaled, { x: 3, y: 7.5 })).toBe(false)
  })

  it('reports four corners that follow rotation', () => {
    const corners = courtCorners(overlay())
    expect(corners[0]).toMatchObject({ x: 0, y: 0 })
    expect(corners[2]).toMatchObject({ x: 28, y: 15 })
    expect(corners).toHaveLength(4)
  })
})
