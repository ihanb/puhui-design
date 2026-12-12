import type { ProjectSettings, TileSizeCm } from '../types'

export type VenueLayout = {
  cols: number
  rows: number
  widthM: number
  lengthM: number
}

export function alignVenue(widthM: number, lengthM: number, tileSizeCm: TileSizeCm): VenueLayout {
  const safeWidth = Math.min(100, Math.max(1, Number.isFinite(widthM) ? widthM : 1))
  const safeLength = Math.min(100, Math.max(1, Number.isFinite(lengthM) ? lengthM : 1))
  const widthCm = Math.round(safeWidth * 100)
  const lengthCm = Math.round(safeLength * 100)
  const cols = Math.max(1, Math.floor(widthCm / tileSizeCm))
  const rows = Math.max(1, Math.floor(lengthCm / tileSizeCm))

  return {
    cols,
    rows,
    widthM: (cols * tileSizeCm) / 100,
    lengthM: (rows * tileSizeCm) / 100,
  }
}

export function getVenueLayout(
  settings: Pick<ProjectSettings, 'widthM' | 'lengthM' | 'tileSizeCm'>,
): VenueLayout {
  return alignVenue(settings.widthM, settings.lengthM, settings.tileSizeCm)
}

export function tileSizeLabel(tileSizeCm: TileSizeCm): string {
  return `${tileSizeCm} × ${tileSizeCm} cm`
}
