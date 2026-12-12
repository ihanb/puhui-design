export type Tool = 'brush' | 'eraser' | 'fill' | 'rect' | 'select' | 'pan' | 'court'

export type FloorColor = {
  id: string
  name: string
  hex: string
  pricePerSqm: number
}

export type RgbColor = {
  r: number
  g: number
  b: number
}

export function clampRgbChannel(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(255, Math.max(0, Math.round(value)))
}

export function rgbToHex(color: RgbColor): string {
  return `#${[color.r, color.g, color.b]
    .map((channel) => clampRgbChannel(channel).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
}

export function hexToRgb(hex: string): RgbColor {
  const value = hex.trim().replace(/^#/, '')
  if (!/^[\da-f]{6}$/i.test(value)) return { r: 0, g: 0, b: 0 }
  const parsed = Number.parseInt(value, 16)
  return { r: (parsed >> 16) & 255, g: (parsed >> 8) & 255, b: parsed & 255 }
}

export type TileSizeCm = 25 | 50 | 75 | 100

export const TILE_SIZE_OPTIONS: TileSizeCm[] = [25, 50, 75, 100]

export type Tile = {
  id: string
  col: number
  row: number
  colorId: string
}

export type ProjectSettings = {
  widthM: number
  lengthM: number
  tileSizeCm: TileSizeCm
  lossRate: number
  freight: number
  installation: number
  showTileLines: boolean
  tileLineWidth: number
  /** 是否显示运动场地线（地板表面油漆线，不占用地板） */
  showCourtLines: boolean
}

/** 场地线图形的变换：以场地中心为参照，支持平移、等比缩放与旋转 */
export type CourtTransform = {
  centerXM: number
  centerYM: number
  scale: number
  rotationDeg: number
}

/** 运动场地线覆盖层：地板照常铺满，场地线以油漆形式绘制在地板之上 */
export type CourtOverlay = {
  /** 图形实例 id，用于多图形选中与更新 */
  id: string
  /** 场地类型：basketball / badminton / tennis / volleyball */
  sportId: string
  widthM: number
  lengthM: number
  /** 线条颜色，十六进制，例如 #FFFFFF */
  lineColor: string
  /** 线条宽度（厘米），范围 1–20 */
  lineWidthCm: number
  /** 锁定后禁止拖动、旋转、缩放等几何操作，但仍可改色、改线宽与删除 */
  locked: boolean
  transform: CourtTransform
}

export type DesignProject = {
  version: 2
  id: string
  name: string
  updatedAt: string
  settings: ProjectSettings
  colors: FloorColor[]
  tiles: Tile[]
  /** 一个项目可以插入多个场地图形，各自独立平移、旋转、缩放 */
  courts: CourtOverlay[]
}

export type MaterialRow = {
  colorId: string
  colorName: string
  hex: string
  count: number
  purchaseCount: number
  areaSqm: number
  unitPrice: number
  subtotal: number
}

export type ProjectStats = {
  rows: MaterialRow[]
  tileSizeCm: TileSizeCm
  totalTiles: number
  totalPurchaseTiles: number
  coveredAreaSqm: number
  totalAreaSqm: number
  coverage: number
  materialTotal: number
  freight: number
  installation: number
  quoteTotal: number
}

export const DEFAULT_COLORS: FloorColor[] = [
  { id: 'green', name: '草绿', hex: '#34D399', pricePerSqm: 58 },
  { id: 'blue', name: '天空蓝', hex: '#60A5FA', pricePerSqm: 62 },
  { id: 'yellow', name: '阳光黄', hex: '#FBBF24', pricePerSqm: 60 },
  { id: 'orange', name: '活力橙', hex: '#FB923C', pricePerSqm: 64 },
  { id: 'white', name: '洁白', hex: '#F8FAFC', pricePerSqm: 54 },
  { id: 'red', name: '珊瑚红', hex: '#F87171', pricePerSqm: 66 },
]

export function createId(prefix = 'item'): string {
  const value = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `${prefix}-${value}`
}

export function createDefaultProject(name = '幼儿园活动场方案'): DesignProject {
  return {
    version: 2,
    id: createId('project'),
    name,
    updatedAt: new Date().toISOString(),
    settings: {
      widthM: 12,
      lengthM: 8,
      tileSizeCm: 25,
      lossRate: 5,
      freight: 800,
      installation: 0,
      showTileLines: true,
      tileLineWidth: 1,
      showCourtLines: true,
    },
    colors: DEFAULT_COLORS.map((color) => ({ ...color })),
    tiles: [],
    courts: [],
  }
}
