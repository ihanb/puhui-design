import { clampZoom, fitViewport, screenToWorld, zoomAt, type Viewport } from './viewport'

describe('canvas viewport', () => {
  it('clamps zoom to the supported range', () => {
    expect(clampZoom(0.05)).toBe(0.1)
    expect(clampZoom(0.1)).toBe(0.1)
    expect(clampZoom(9)).toBe(8)
    expect(clampZoom(1.5)).toBe(1.5)
  })

  it('converts screen coordinates to world grid coordinates', () => {
    const viewport: Viewport = { zoom: 2, offsetX: 100, offsetY: 50 }

    expect(screenToWorld(148, 74, viewport, 24)).toEqual({ x: 1, y: 0.5 })
  })

  it('keeps the world point under the cursor while zooming', () => {
    const viewport: Viewport = { zoom: 1, offsetX: 20, offsetY: 30 }
    const next = zoomAt(viewport, 140, 90, 2, 24)
    const before = screenToWorld(140, 90, viewport, 24)
    const after = screenToWorld(140, 90, next, 24)

    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })

  it('fits the field centered inside the canvas', () => {
    const viewport = fitViewport(800, 500, 40, 30, 24, 40)

    expect(viewport.zoom).toBeGreaterThan(0.25)
    expect(viewport.offsetX).toBeGreaterThanOrEqual(40)
    expect(viewport.offsetY).toBeGreaterThanOrEqual(40)
  })
})
