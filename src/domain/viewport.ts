export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 8

export type Viewport = {
  zoom: number
  offsetX: number
  offsetY: number
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  viewport: Viewport,
  cellPx: number,
): { x: number; y: number } {
  return {
    x: (screenX - viewport.offsetX) / (cellPx * viewport.zoom),
    y: (screenY - viewport.offsetY) / (cellPx * viewport.zoom),
  }
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  viewport: Viewport,
  cellPx: number,
): { x: number; y: number } {
  return {
    x: worldX * cellPx * viewport.zoom + viewport.offsetX,
    y: worldY * cellPx * viewport.zoom + viewport.offsetY,
  }
}

export function zoomAt(
  viewport: Viewport,
  screenX: number,
  screenY: number,
  nextZoom: number,
  cellPx: number,
): Viewport {
  const zoom = clampZoom(nextZoom)
  const world = screenToWorld(screenX, screenY, viewport, cellPx)
  return {
    zoom,
    offsetX: screenX - world.x * cellPx * zoom,
    offsetY: screenY - world.y * cellPx * zoom,
  }
}

export function fitViewport(
  width: number,
  height: number,
  cols: number,
  rows: number,
  cellPx: number,
  padding = 40,
): Viewport {
  const availableWidth = Math.max(1, width - padding * 2)
  const availableHeight = Math.max(1, height - padding * 2)
  const zoom = clampZoom(
    Math.min(availableWidth / (cols * cellPx), availableHeight / (rows * cellPx)),
  )
  const fieldWidth = cols * cellPx * zoom
  const fieldHeight = rows * cellPx * zoom
  return {
    zoom,
    offsetX: (width - fieldWidth) / 2,
    offsetY: (height - fieldHeight) / 2,
  }
}
