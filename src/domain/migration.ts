import type { DesignProject, FloorColor, TileSizeCm } from '../types'
import { alignVenue } from './venue'

export type LegacyProject = {
  version: 1
  id: string
  name: string
  updatedAt: string
  settings: {
    widthM: number
    lengthM: number
    baseCellCm: number
    lossRate: number
    freight: number
    installation: number
    showGrid: boolean
    gridWidth: number
  }
  colors: FloorColor[]
  tileSizes: unknown[]
  tiles: unknown[]
}

export function migrateLegacyProject(project: LegacyProject, tileSizeCm: TileSizeCm): DesignProject {
  const venue = alignVenue(project.settings.widthM, project.settings.lengthM, tileSizeCm)
  return {
    version: 2,
    id: project.id,
    name: project.name,
    updatedAt: new Date().toISOString(),
    settings: {
      widthM: venue.widthM,
      lengthM: venue.lengthM,
      tileSizeCm,
      lossRate: project.settings.lossRate,
      freight: project.settings.freight,
      installation: project.settings.installation,
      showTileLines: project.settings.showGrid,
      tileLineWidth: project.settings.gridWidth,
      showCourtLines: true,
    },
    colors: project.colors.map((color) => ({ ...color })),
    tiles: [],
    courts: [],
  }
}
