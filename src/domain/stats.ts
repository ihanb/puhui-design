import type { DesignProject, MaterialRow, ProjectStats } from '../types'
import { getVenueLayout } from './venue'

export function calculateStats(project: DesignProject): ProjectStats {
  const counts = new Map<string, number>()
  for (const tile of project.tiles) {
    counts.set(tile.colorId, (counts.get(tile.colorId) ?? 0) + 1)
  }

  const edgeM = project.settings.tileSizeCm / 100
  const tileArea = edgeM * edgeM
  const rows: MaterialRow[] = [...counts.entries()].map(([colorId, count]) => {
    const color = project.colors.find((item) => item.id === colorId)
    const purchaseCount = Math.ceil(count * (1 + project.settings.lossRate / 100))
    const unitPrice = (color?.pricePerSqm ?? 0) * tileArea
    return {
      colorId,
      colorName: color?.name ?? '未知颜色',
      hex: color?.hex ?? '#94A3B8',
      count,
      purchaseCount,
      areaSqm: count * tileArea,
      unitPrice,
      subtotal: purchaseCount * unitPrice,
    }
  })

  const layout = getVenueLayout(project.settings)
  const totalAreaSqm = layout.widthM * layout.lengthM
  const coveredAreaSqm = rows.reduce((sum, row) => sum + row.areaSqm, 0)
  const materialTotal = rows.reduce((sum, row) => sum + row.subtotal, 0)

  return {
    rows,
    tileSizeCm: project.settings.tileSizeCm,
    totalTiles: project.tiles.length,
    totalPurchaseTiles: rows.reduce((sum, row) => sum + row.purchaseCount, 0),
    coveredAreaSqm,
    totalAreaSqm,
    coverage: totalAreaSqm > 0 ? (coveredAreaSqm / totalAreaSqm) * 100 : 0,
    materialTotal,
    freight: project.settings.freight,
    installation: project.settings.installation,
    quoteTotal: materialTotal + project.settings.freight + project.settings.installation,
  }
}
