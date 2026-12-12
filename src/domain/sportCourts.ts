import type { VenueLayout } from './venue'
import { createId, type CourtOverlay, type CourtTransform, type ProjectSettings } from '../types'

export type SportCourtId = 'basketball' | 'badminton' | 'tennis' | 'volleyball'

/**
 * 场地线几何：坐标单位为米，原点在场地左上角。
 * x 沿横向、y 沿纵向；圆弧角度以 x 轴正方向为 0°、y 轴正方向为 90°。
 * 这些线只是「油漆」覆盖层，不参与地板数据与用料统计。
 */
export type CourtLine =
  | { kind: 'segment'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'arc'; cx: number; cy: number; r: number; startDeg: number; endDeg: number }

export type SportCourt = {
  id: SportCourtId
  name: string
  description: string
  widthM: number
  lengthM: number
  baseColorId: string
  lineColorId: string
  lines: CourtLine[]
}

/** 场地线默认宽度（米），可通过覆盖层的 lineWidthCm 覆盖 */
export const COURT_LINE_WIDTH_M = 0.05

const segment = (x1: number, y1: number, x2: number, y2: number): CourtLine => ({
  kind: 'segment',
  x1,
  y1,
  x2,
  y2,
})

/** 矩形四边，用于场地外框 */
const frame = (widthM: number, lengthM: number): CourtLine[] => [
  segment(0, 0, widthM, 0),
  segment(widthM, 0, widthM, lengthM),
  segment(widthM, lengthM, 0, lengthM),
  segment(0, lengthM, 0, 0),
]

// 篮球场：28 × 15 m，篮筐中心距底线 1.575 m，三分半径 6.75 m，罚球区 5.8 × 4.9 m
const basketball: SportCourt = {
  id: 'basketball',
  name: '篮球场',
  description: '标准 28 × 15 m，含中线、中圈、罚球区与三分弧',
  widthM: 28,
  lengthM: 15,
  baseColorId: 'green',
  lineColorId: 'white',
  lines: [
    ...frame(28, 15),
    segment(14, 0, 14, 15),
    { kind: 'circle', cx: 14, cy: 7.5, r: 1.8 },
    // 左侧罚球区与罚球圈
    segment(0, 5.05, 5.8, 5.05),
    segment(0, 9.95, 5.8, 9.95),
    segment(5.8, 5.05, 5.8, 9.95),
    { kind: 'circle', cx: 5.8, cy: 7.5, r: 1.8 },
    // 右侧罚球区与罚球圈
    segment(22.2, 5.05, 28, 5.05),
    segment(22.2, 9.95, 28, 9.95),
    segment(22.2, 5.05, 22.2, 9.95),
    { kind: 'circle', cx: 22.2, cy: 7.5, r: 1.8 },
    // 左侧三分弧与底角直线
    { kind: 'arc', cx: 1.575, cy: 7.5, r: 6.75, startDeg: -90, endDeg: 90 },
    segment(0, 0.75, 1.575, 0.75),
    segment(0, 14.25, 1.575, 14.25),
    // 右侧三分弧与底角直线
    { kind: 'arc', cx: 26.425, cy: 7.5, r: 6.75, startDeg: 90, endDeg: 270 },
    segment(26.425, 0.75, 28, 0.75),
    segment(26.425, 14.25, 28, 14.25),
  ],
}

// 羽毛球场：13.4 × 6.1 m，网线在场地正中
const badminton: SportCourt = {
  id: 'badminton',
  name: '羽毛球场',
  description: '标准 13.4 × 6.1 m，含单打边线、前发球线与后发球线',
  widthM: 13.4,
  lengthM: 6.1,
  baseColorId: 'green',
  lineColorId: 'white',
  lines: [
    ...frame(13.4, 6.1),
    // 双打后发球线
    segment(0.76, 0, 0.76, 6.1),
    segment(12.64, 0, 12.64, 6.1),
    // 前发球线
    segment(4.72, 0, 4.72, 6.1),
    segment(8.68, 0, 8.68, 6.1),
    // 单打边线
    segment(0, 0.46, 13.4, 0.46),
    segment(0, 5.64, 13.4, 5.64),
    // 中线（两侧发球区之间）
    segment(0, 3.05, 4.72, 3.05),
    segment(8.68, 3.05, 13.4, 3.05),
  ],
}

// 网球场：23.77 × 10.97 m（双打），网线在正中，发球线距网 6.4 m
const tennis: SportCourt = {
  id: 'tennis',
  name: '网球场',
  description: '标准 23.77 × 10.97 m，含单打边线、发球线与发球区中线',
  widthM: 23.77,
  lengthM: 10.97,
  baseColorId: 'blue',
  lineColorId: 'white',
  lines: [
    ...frame(23.77, 10.97),
    // 单打边线
    segment(0, 1.37, 23.77, 1.37),
    segment(0, 9.6, 23.77, 9.6),
    // 发球线
    segment(5.485, 1.37, 5.485, 9.6),
    segment(18.285, 1.37, 18.285, 9.6),
    // 发球区中线
    segment(5.485, 5.485, 18.285, 5.485),
  ],
}

// 排球场：18 × 9 m，中线在正中，进攻线距中线 3 m
const volleyball: SportCourt = {
  id: 'volleyball',
  name: '排球场',
  description: '标准 18 × 9 m，含中线与两条三米进攻线',
  widthM: 18,
  lengthM: 9,
  baseColorId: 'orange',
  lineColorId: 'white',
  lines: [
    ...frame(18, 9),
    segment(9, 0, 9, 9),
    segment(6, 0, 6, 9),
    segment(12, 0, 12, 9),
  ],
}

export const SPORT_COURTS: SportCourt[] = [basketball, badminton, tennis, volleyball]

export function getSportCourt(courtId: string): SportCourt | undefined {
  return SPORT_COURTS.find((court) => court.id === courtId)
}

export type CourtSegment = { x1: number; y1: number; x2: number; y2: number }
export type CourtArc = { cx: number; cy: number; r: number; startDeg: number; endDeg: number }
export type CourtGeometry = {
  segments: CourtSegment[]
  arcs: CourtArc[]
  lineWidthM: number
}

type CourtGeometryInput = {
  sportId: string
  widthM: number
  lengthM: number
  transform?: Partial<CourtTransform>
  lineWidthCm?: number
}

/**
 * 把场地线换算到当前场地的米制坐标。
 * 场地图形始终按真实标准尺寸绘制（1 单位 = 1 米），不做「铺满场地」的适配；
 * 再叠加用户的等比缩放、旋转与平移，因此比例永不失真。
 */
export function courtGeometry(court: CourtGeometryInput, layout: VenueLayout): CourtGeometry {
  const definition = getSportCourt(court.sportId)
  if (!definition || court.widthM <= 0 || court.lengthM <= 0) {
    return { segments: [], arcs: [], lineWidthM: COURT_LINE_WIDTH_M }
  }

  const transform = court.transform ?? {}
  const userScale = Number.isFinite(transform.scale) ? (transform.scale as number) : 1
  const scale = Math.max(0.05, userScale)
  const rotationDeg = Number.isFinite(transform.rotationDeg) ? (transform.rotationDeg as number) : 0
  const radians = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const centerX = Number.isFinite(transform.centerXM)
    ? (transform.centerXM as number)
    : layout.widthM / 2
  const centerY = Number.isFinite(transform.centerYM)
    ? (transform.centerYM as number)
    : layout.lengthM / 2

  // 先把图形本地坐标平移到「以图形中心为原点」，再缩放、旋转，最后平移到用户指定位置
  const mapPoint = (x: number, y: number) => {
    const localX = (x - court.widthM / 2) * scale
    const localY = (y - court.lengthM / 2) * scale
    return {
      x: centerX + localX * cos - localY * sin,
      y: centerY + localX * sin + localY * cos,
    }
  }

  const segments: CourtSegment[] = []
  const arcs: CourtArc[] = []
  for (const line of definition.lines) {
    if (line.kind === 'segment') {
      const start = mapPoint(line.x1, line.y1)
      const end = mapPoint(line.x2, line.y2)
      segments.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y })
    } else {
      const center = mapPoint(line.cx, line.cy)
      arcs.push({
        cx: center.x,
        cy: center.y,
        r: line.r * scale,
        startDeg: (line.kind === 'circle' ? 0 : line.startDeg) + rotationDeg,
        endDeg: (line.kind === 'circle' ? 360 : line.endDeg) + rotationDeg,
      })
    }
  }

  const lineWidthCm = Number.isFinite(court.lineWidthCm) ? (court.lineWidthCm as number) : 5
  return { segments, arcs, lineWidthM: Math.max(0.01, lineWidthCm / 100) }
}

/**
 * 判断某个米制坐标点是否落在场地图形内（考虑缩放、旋转与平移）。
 * 反过来把点变换回图形本地坐标再判断范围，用于「点住图形直接拖动」。
 */
export function isPointInCourt(
  court: Pick<CourtOverlay, 'sportId' | 'widthM' | 'lengthM' | 'transform'>,
  point: { x: number; y: number },
): boolean {
  if (!getSportCourt(court.sportId)) return false
  // 与渲染一致：真实尺寸叠乘用户缩放，不再按场地适配
  const scale = Math.max(0.05, court.transform.scale)
  if (scale <= 0) return false

  const radians = (court.transform.rotationDeg * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const dx = point.x - court.transform.centerXM
  const dy = point.y - court.transform.centerYM
  // 反向旋转后再除缩放，得到以图形中心为原点的本地米制坐标
  const localX = (dx * cos + dy * sin) / scale + court.widthM / 2
  const localY = (-dx * sin + dy * cos) / scale + court.lengthM / 2
  return localX >= 0 && localX <= court.widthM && localY >= 0 && localY <= court.lengthM
}

/** 图形四角在场地中的米制坐标，用于画布上的选中框 */
export function courtCorners(
  court: Pick<CourtOverlay, 'widthM' | 'lengthM' | 'transform'>,
): { x: number; y: number }[] {
  const scale = Math.max(0.05, court.transform.scale)
  const radians = (court.transform.rotationDeg * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const halfWidth = (court.widthM / 2) * scale
  const halfHeight = (court.lengthM / 2) * scale
  const localCorners = [
    { x: -halfWidth, y: -halfHeight },
    { x: halfWidth, y: -halfHeight },
    { x: halfWidth, y: halfHeight },
    { x: -halfWidth, y: halfHeight },
  ]
  return localCorners.map((corner) => ({
    x: court.transform.centerXM + corner.x * cos - corner.y * sin,
    y: court.transform.centerYM + corner.x * sin + corner.y * cos,
  }))
}

/**
 * 插入运动场地图形：不改变场地尺寸与地板，只生成一个等比适配、居中、0° 的覆盖层。
 * existingCount 用于让多个图形依次错开 1m，避免完全重叠看不出区别。
 */
export function createCourtOverlay(
  sportId: SportCourtId,
  settings: ProjectSettings,
  existingCount = 0,
): CourtOverlay {
  const court = getSportCourt(sportId)
  if (!court) throw new Error('未知的运动场地模板')

  const cascade = existingCount * 1
  return {
    id: createId('court'),
    sportId: court.id,
    widthM: court.widthM,
    lengthM: court.lengthM,
    lineColor: '#2563EB',
    lineWidthCm: 5,
    locked: false,
    transform: {
      centerXM: settings.widthM / 2 + cascade,
      centerYM: settings.lengthM / 2 + cascade,
      scale: 1,
      rotationDeg: 0,
    },
  }
}

