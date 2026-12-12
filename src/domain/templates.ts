import { createId, type DesignProject, type Tile } from '../types'
import { getVenueLayout } from './venue'

export type TemplateId = 'checkerboard' | 'track' | 'rainbow' | 'geometric'

export const TEMPLATE_OPTIONS: { id: TemplateId; name: string; description: string }[] = [
  { id: 'checkerboard', name: '棋盘格', description: '绿白交替，适合活动区' },
  { id: 'track', name: '跑道条纹', description: '中间跑道，两侧缓冲区' },
  { id: 'rainbow', name: '彩虹条带', description: '多色纵向条带' },
  { id: 'geometric', name: '几何中心', description: '中心圆形色块' },
]

export function generateTemplate(templateId: TemplateId, project: DesignProject): Tile[] {
  const { cols, rows } = getVenueLayout(project.settings)
  const tiles: Tile[] = []
  const palette = ['green', 'blue', 'yellow', 'orange', 'red', 'white']

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let colorId = 'green'
      if (templateId === 'checkerboard') {
        colorId = (col + row) % 2 === 0 ? 'green' : 'white'
      } else if (templateId === 'track') {
        const middleStart = Math.floor(rows * 0.3)
        const middleEnd = Math.ceil(rows * 0.7)
        colorId =
          row >= middleStart && row < middleEnd
            ? col % 6 < 2
              ? 'blue'
              : 'orange'
            : col % 8 < 2
              ? 'yellow'
              : 'green'
      } else if (templateId === 'rainbow') {
        colorId = palette[col % palette.length]
      } else {
        const nx = ((col + 0.5) / cols) * 2 - 1
        const ny = ((row + 0.5) / rows) * 2 - 1
        const distance = Math.sqrt(nx * nx + ny * ny)
        colorId = distance < 0.35 ? 'red' : distance < 0.6 ? 'yellow' : distance < 0.85 ? 'blue' : 'white'
      }
      tiles.push({ id: createId('tile'), col, row, colorId })
    }
  }
  return tiles
}
