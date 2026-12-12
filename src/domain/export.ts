import { calculateStats } from './stats'
import { getVenueLayout, tileSizeLabel, type VenueLayout } from './venue'
import { isInside } from './tiles'
import { courtGeometry, getSportCourt } from './sportCourts'
import {
  TILE_SIZE_OPTIONS,
  createId,
  type CourtOverlay,
  type CourtTransform,
  type DesignProject,
  type FloorColor,
  type MaterialRow,
  type ProjectSettings,
  type TileSizeCm,
} from '../types'
import type { LegacyProject } from './migration'

/**
 * 旧版（version: 1）项目无法直接进入新模型，需要用户先选择地板规格再迁移。
 * 解析导入文件时抛出该错误，由界面弹出迁移窗口。
 */
export class LegacyProjectError extends Error {
  constructor(public readonly project: LegacyProject) {
    super('旧版项目需要选择地板规格')
    this.name = 'LegacyProjectError'
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '-').trim() || '铺绘方案'
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function projectToJson(project: DesignProject): string {
  return JSON.stringify(project, null, 2)
}

export function parseProjectJson(text: string): DesignProject {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('项目文件不是有效的 JSON')
  }

  const project = parsed as { version?: number } & Omit<Partial<DesignProject>, 'version'>
  // v1 项目先做结构校验，再抛出迁移错误，避免把损坏文件当成旧项目。
  if (project.version === 1) {
    const legacy = project as unknown as LegacyProject
    if (
      typeof legacy.id !== 'string' ||
      typeof legacy.name !== 'string' ||
      typeof legacy.updatedAt !== 'string' ||
      !legacy.settings ||
      !Array.isArray(legacy.colors) ||
      legacy.colors.length === 0 ||
      !Array.isArray(legacy.tileSizes) ||
      !Array.isArray(legacy.tiles) ||
      !Number.isFinite(legacy.settings.widthM) ||
      !Number.isFinite(legacy.settings.lengthM) ||
      !Number.isFinite(legacy.settings.baseCellCm) ||
      !Number.isFinite(legacy.settings.lossRate) ||
      !Number.isFinite(legacy.settings.freight) ||
      !Number.isFinite(legacy.settings.installation) ||
      typeof legacy.settings.showGrid !== 'boolean' ||
      !Number.isFinite(legacy.settings.gridWidth) ||
      legacy.colors.some(
        (color) =>
          !color ||
          typeof color.id !== 'string' ||
          typeof color.name !== 'string' ||
          typeof color.hex !== 'string' ||
          !Number.isFinite(color.pricePerSqm),
      )
    ) {
      throw new Error('项目文件缺少必要数据')
    }
    throw new LegacyProjectError(legacy)
  }
  if (project.version !== 2) throw new Error('不支持的项目文件版本')
  if (
    typeof project.id !== 'string' ||
    typeof project.name !== 'string' ||
    typeof project.updatedAt !== 'string' ||
    !project.settings ||
    !Array.isArray(project.colors) ||
    project.colors.length === 0 ||
    !Array.isArray(project.tiles)
  ) {
    throw new Error('项目文件缺少必要数据')
  }
  if (
    !Number.isFinite(project.settings.widthM) ||
    !Number.isFinite(project.settings.lengthM) ||
    (project.settings.widthM as number) < 1 ||
    (project.settings.widthM as number) > 100 ||
    (project.settings.lengthM as number) < 1 ||
    (project.settings.lengthM as number) > 100 ||
    !TILE_SIZE_OPTIONS.includes(project.settings.tileSizeCm as TileSizeCm) ||
    !Number.isFinite(project.settings.lossRate) ||
    project.settings.lossRate < 0 ||
    project.settings.lossRate > 50 ||
    !Number.isFinite(project.settings.freight) ||
    project.settings.freight < 0 ||
    !Number.isFinite(project.settings.installation) ||
    project.settings.installation < 0 ||
    typeof project.settings.showTileLines !== 'boolean' ||
    !Number.isFinite(project.settings.tileLineWidth) ||
    project.settings.tileLineWidth < 0.1 ||
    project.settings.tileLineWidth > 2 ||
    (project.settings.showCourtLines !== undefined &&
      typeof project.settings.showCourtLines !== 'boolean') ||
    project.colors.some(
      (color) =>
        !color ||
        typeof color.id !== 'string' ||
        typeof color.name !== 'string' ||
        typeof color.hex !== 'string' ||
        !Number.isFinite(color.pricePerSqm),
    )
  ) {
    throw new Error('项目场地参数无效')
  }

  // 场地尺寸必须已经按地板规格取整，否则坐标无法换算。
  const layout = getVenueLayout(project.settings)
  if (project.settings.widthM !== layout.widthM || project.settings.lengthM !== layout.lengthM) {
    throw new Error('项目场地参数未按地板规格取整')
  }
  const occupied = new Set<string>()
  const colorIds = new Set(project.colors.map((color) => color.id))
  for (const tile of project.tiles) {
    if (!tile) throw new Error('项目地板坐标无效')
    const key = `${tile.col}:${tile.row}`
    if (!isInside(tile, layout) || occupied.has(key) || !colorIds.has(tile.colorId)) {
      throw new Error('项目地板坐标无效')
    }
    occupied.add(key)
  }

  // 场地线覆盖层：支持多个图形；旧项目只有一个 court 字段，自动包成数组。
  const legacyCourt = (project as { court?: unknown }).court
  const courts = normalizeCourtOverlays(project.courts, legacyCourt, project.colors, layout)
  return {
    ...(project as DesignProject),
    settings: {
      ...(project.settings as ProjectSettings),
      showCourtLines: project.settings.showCourtLines ?? true,
    },
    courts,
  }
}

function normalizeCourtItem(
  value: unknown,
  colors: FloorColor[],
  layout: VenueLayout,
): CourtOverlay {
  const court = value as Partial<CourtOverlay> & { lineColorId?: string }
  if (!court || typeof court !== 'object') throw new Error('项目场地线参数无效')

  const rawId = typeof court.id === 'string' ? court.id : ''
  const rawSportId = typeof court.sportId === 'string' ? court.sportId : ''
  // 新格式用 sportId 区分类型；旧格式的 id 就是运动类型，需要重新生成实例 id
  const sportId = rawSportId || rawId
  if (!sportId || !getSportCourt(sportId)) throw new Error('项目场地线参数无效')
  const instanceId = rawSportId ? rawId || createId('court') : createId('court')

  if (
    !Number.isFinite(court.widthM) ||
    (court.widthM as number) <= 0 ||
    !Number.isFinite(court.lengthM) ||
    (court.lengthM as number) <= 0
  ) {
    throw new Error('项目场地线参数无效')
  }

  // 线色：早期版本存的是色卡 id，这里兼容转换为十六进制；缺失时用高对比的蓝色，避免白底看不见
  const paletteHex = court.lineColorId
    ? colors.find((color) => color.id === court.lineColorId)?.hex
    : undefined
  const lineColor =
    typeof court.lineColor === 'string' && /^#[\da-f]{6}$/i.test(court.lineColor)
      ? court.lineColor.toUpperCase()
      : (paletteHex?.toUpperCase() ?? '#2563EB')

  // 变换是后加字段：旧数据缺失时按「居中、适配、0°」补齐；数值非法则拒绝导入。
  const raw = (court.transform ?? {}) as Partial<CourtTransform>
  const finiteNumber = (input: unknown, fallback: number) =>
    typeof input === 'number' && Number.isFinite(input) ? input : fallback
  const scale = finiteNumber(raw.scale, 1)
  if (scale < 0.05 || scale > 5) throw new Error('项目场地线参数无效')
  const lineWidthCm = finiteNumber(court.lineWidthCm, 5)
  if (lineWidthCm < 1 || lineWidthCm > 20) throw new Error('项目场地线参数无效')
  const rotationDeg = finiteNumber(raw.rotationDeg, 0)
  if (rotationDeg < -3600 || rotationDeg > 3600) throw new Error('项目场地线参数无效')

  return {
    id: instanceId,
    sportId,
    widthM: court.widthM as number,
    lengthM: court.lengthM as number,
    lineColor,
    lineWidthCm,
    locked: court.locked === true,
    transform: {
      centerXM: finiteNumber(raw.centerXM, layout.widthM / 2),
      centerYM: finiteNumber(raw.centerYM, layout.lengthM / 2),
      scale,
      rotationDeg: ((rotationDeg % 360) + 360) % 360,
    },
  }
}

function normalizeCourtOverlays(
  value: unknown,
  legacyCourt: unknown,
  colors: FloorColor[],
  layout: VenueLayout,
): CourtOverlay[] {
  const list = Array.isArray(value) ? value : legacyCourt ? [legacyCourt] : []
  const seen = new Set<string>()
  return list.map((item) => {
    const court = normalizeCourtItem(item, colors, layout)
    if (seen.has(court.id)) throw new Error('项目场地线参数无效')
    seen.add(court.id)
    return court
  })
}

export function exportProjectJson(project: DesignProject) {
  downloadBlob(
    new Blob([projectToJson(project)], { type: 'application/json;charset=utf-8' }),
    `${safeFileName(project.name)}.floor.json`,
  )
}

/** 方案集文件标识，用于区分「全部方案」与单个方案 */
export const PROJECT_SUITE_KIND = 'floor-canvas-suite'

export function projectCollectionToJson(projects: DesignProject[]): string {
  return JSON.stringify(
    {
      kind: PROJECT_SUITE_KIND,
      version: 1,
      exportedAt: new Date().toISOString(),
      projects,
    },
    null,
    2,
  )
}

/** 解析「方案集」文件；损坏或 v1 旧格式的条目会被跳过 */
export function parseProjectCollectionJson(text: string): DesignProject[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('方案集不是有效的 JSON')
  }

  const data = parsed as { kind?: unknown; projects?: unknown }
  if (data.kind !== PROJECT_SUITE_KIND || !Array.isArray(data.projects)) {
    throw new Error('不是铺绘方案集文件')
  }

  const projects: DesignProject[] = []
  for (const item of data.projects) {
    try {
      projects.push(parseProjectJson(JSON.stringify(item)))
    } catch (error) {
      // v1 混铺旧方案需要单独迁移，跳过；其余损坏条目同样跳过
      if (!(error instanceof LegacyProjectError)) continue
    }
  }
  if (projects.length === 0) throw new Error('方案集里没有可导入的方案')
  return projects
}

export function exportProjectCollectionJson(projects: DesignProject[]) {
  const date = new Date().toISOString().slice(0, 10)
  downloadBlob(
    new Blob([projectCollectionToJson(projects)], { type: 'application/json;charset=utf-8' }),
    `铺绘-方案集-${date}.suite.json`,
  )
}

export function toMaterialCsv(
  rows: MaterialRow[],
  projectName = '',
  tileSizeCm?: TileSizeCm,
): string {
  const headers = ['颜色', '色值', '实际块数', '采购块数', '面积(㎡)', '单价(¥)', '小计(¥)']
  const escape = (value: string | number) => {
    const text = String(value)
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const lines = rows.map((row) =>
    [
      row.colorName,
      row.hex,
      row.count,
      row.purchaseCount,
      row.areaSqm.toFixed(3),
      row.unitPrice.toFixed(2),
      row.subtotal.toFixed(2),
    ]
      .map(escape)
      .join(','),
  )
  const metadata = projectName
    ? [escape(projectName), tileSizeCm ? `地板规格,${tileSizeLabel(tileSizeCm)}` : '']
    : []
  return [...metadata, headers.join(','), ...lines].join('\n')
}

export function exportMaterialCsv(project: DesignProject) {
  const stats = calculateStats(project)
  downloadBlob(
    new Blob([`\uFEFF${toMaterialCsv(stats.rows, project.name, stats.tileSizeCm)}`], {
      type: 'text/csv;charset=utf-8',
    }),
    `${safeFileName(project.name)}-用料表.csv`,
  )
}

export function buildQuoteHtml(project: DesignProject): string {
  const stats = calculateStats(project)
  const rows = stats.rows
    .map(
      (row) => `<tr>
        <td><span class="swatch" style="background:${escapeHtml(row.hex)}"></span>${escapeHtml(row.colorName)}</td>
        <td>${row.count}</td>
        <td>${row.purchaseCount}</td>
        <td>${row.areaSqm.toFixed(2)}</td>
        <td>¥${row.unitPrice.toFixed(2)}</td>
        <td>¥${row.subtotal.toFixed(2)}</td>
      </tr>`,
    )
    .join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(project.name)} · 报价单</title>
<style>
  body{font-family:Arial,"Microsoft YaHei",sans-serif;color:#172033;max-width:960px;margin:40px auto;padding:0 24px}
  h1{font-size:26px;margin-bottom:8px} .meta{color:#64748b;margin-bottom:28px}
  table{width:100%;border-collapse:collapse;font-size:14px} th,td{padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right}
  th:first-child,td:first-child{text-align:left} th{background:#f8fafc;color:#475569}
  .swatch{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:8px;border:1px solid #cbd5e1}
  .summary{margin-top:24px;margin-left:auto;width:320px} .summary div{display:flex;justify-content:space-between;padding:8px 0}
  .total{font-size:20px;font-weight:700;border-top:2px solid #2563eb;color:#1d4ed8}
  .note{margin-top:28px;color:#64748b;font-size:12px;line-height:1.7}
  @media print{body{margin:0;max-width:none}button{display:none}}
</style>
</head>
<body>
  <h1>${escapeHtml(project.name)}</h1>
  <div class="meta">场地：${project.settings.widthM} × ${project.settings.lengthM} m · ${project.settings.tileSizeCm} × ${project.settings.tileSizeCm} cm 地板 · 损耗率：${project.settings.lossRate}% · 导出日期：${new Date().toLocaleDateString('zh-CN')}</div>
  <table>
    <thead><tr><th>颜色</th><th>实际块数</th><th>采购块数</th><th>面积(㎡)</th><th>单价</th><th>小计</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">暂无铺装数据</td></tr>'}</tbody>
  </table>
  <div class="summary">
    <div><span>材料合计</span><strong>¥${stats.materialTotal.toFixed(2)}</strong></div>
    <div><span>运费</span><span>¥${stats.freight.toFixed(2)}</span></div>
    <div><span>施工费</span><span>¥${stats.installation.toFixed(2)}</span></div>
    <div class="total"><span>报价总额</span><span>¥${stats.quoteTotal.toFixed(2)}</span></div>
  </div>
  <div class="note">采购数量已按颜色计入 ${project.settings.lossRate}% 损耗。最终价格以双方确认的规格、颜色和施工条件为准。</div>
</body>
</html>`
}

export function exportQuoteHtml(project: DesignProject) {
  downloadBlob(
    new Blob([buildQuoteHtml(project)], { type: 'text/html;charset=utf-8' }),
    `${safeFileName(project.name)}-报价单.html`,
  )
}

/**
 * 把运动场地线按米制几何绘制到指定矩形区域。
 * 画布与图片导出共用，保证两侧线条一致。
 */
export function paintCourtLines(
  context: CanvasRenderingContext2D,
  options: { courts: CourtOverlay[]; show: boolean },
  layout: VenueLayout,
  area: { x: number; y: number; width: number; height: number },
) {
  if (!options.show || options.courts.length === 0) return

  const pxPerMeter = area.width / layout.widthM
  const toX = (meters: number) => area.x + meters * pxPerMeter
  const toY = (meters: number) => area.y + meters * pxPerMeter

  for (const court of options.courts) {
    const geometry = courtGeometry(court, layout)
    if (geometry.segments.length === 0 && geometry.arcs.length === 0) continue
    const lineWidth = Math.max(1, geometry.lineWidthM * pxPerMeter)

    context.save()
    context.strokeStyle = court.lineColor
    context.lineWidth = lineWidth
    context.lineCap = 'round'

    if (geometry.segments.length > 0) {
      context.beginPath()
      for (const item of geometry.segments) {
        context.moveTo(toX(item.x1), toY(item.y1))
        context.lineTo(toX(item.x2), toY(item.y2))
      }
      context.stroke()
    }

    for (const item of geometry.arcs) {
      context.beginPath()
      context.arc(
        toX(item.cx),
        toY(item.cy),
        item.r * pxPerMeter,
        (item.startDeg * Math.PI) / 180,
        (item.endDeg * Math.PI) / 180,
      )
      context.stroke()
    }

    context.restore()
  }
}

export function renderProjectPng(
  project: DesignProject,
  mode: 'effect' | 'construction',
): HTMLCanvasElement {
  const layout = getVenueLayout(project.settings)
  const cell = Math.max(4, Math.min(28, 1800 / Math.max(layout.cols, layout.rows)))
  const margin = 48
  const legendHeight = 130
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(layout.cols * cell + margin * 2)
  canvas.height = Math.ceil(layout.rows * cell + margin * 2 + legendHeight)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器无法创建图片画布')

  context.fillStyle = '#F8FAFC'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#0F172A'
  context.font = '600 20px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(project.name, margin, 30)
  context.fillStyle = '#64748B'
  context.font = '13px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(
    `${layout.widthM} × ${layout.lengthM} m · ${project.settings.tileSizeCm}cm 地板 · ${mode === 'effect' ? '效果图' : '施工排版图'}`,
    margin,
    52,
  )

  const fieldX = margin
  const fieldY = margin + 24
  const fieldWidth = layout.cols * cell
  const fieldHeight = layout.rows * cell
  context.fillStyle = '#FFFFFF'
  context.fillRect(fieldX, fieldY, fieldWidth, fieldHeight)
  context.save()
  context.beginPath()
  context.rect(fieldX, fieldY, fieldWidth, fieldHeight)
  context.clip()

  const colorMap = new Map(project.colors.map((color) => [color.id, color.hex]))
  project.tiles.forEach((tile) => {
    const x = fieldX + tile.col * cell
    const y = fieldY + tile.row * cell
    context.fillStyle = colorMap.get(tile.colorId) ?? '#94A3B8'
    context.fillRect(x, y, cell, cell)
  })

  if (project.settings.showTileLines) {
    context.beginPath()
    for (let col = 0; col <= layout.cols; col += 1) {
      const x = fieldX + col * cell
      context.moveTo(x, fieldY)
      context.lineTo(x, fieldY + fieldHeight)
    }
    for (let row = 0; row <= layout.rows; row += 1) {
      const y = fieldY + row * cell
      context.moveTo(fieldX, y)
      context.lineTo(fieldX + fieldWidth, y)
    }
    context.strokeStyle = 'rgba(100,116,139,.28)'
    context.lineWidth = project.settings.tileLineWidth
    context.stroke()
  }

  // 场地线是油漆覆盖层，画在地板与分隔线之上
  paintCourtLines(
    context,
    { courts: project.courts, show: project.settings.showCourtLines },
    layout,
    { x: fieldX, y: fieldY, width: fieldWidth, height: fieldHeight },
  )

  if (mode === 'construction') {
    context.fillStyle = 'rgba(15,23,42,.72)'
    context.font = `${Math.max(3, Math.min(9, cell / 3))}px Arial, sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    project.tiles.forEach((tile, index) => {
      context.fillText(String(index + 1), fieldX + tile.col * cell + cell / 2, fieldY + tile.row * cell + cell / 2)
    })
  }

  context.restore()
  context.strokeStyle = '#CBD5E1'
  context.lineWidth = 1
  context.strokeRect(fieldX + 0.5, fieldY + 0.5, fieldWidth - 1, fieldHeight - 1)

  const stats = calculateStats(project)
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  context.fillStyle = '#475569'
  context.font = '600 13px Arial, "Microsoft YaHei", sans-serif'
  context.fillText('颜色图例', margin, fieldY + fieldHeight + 34)
  project.colors.forEach((color, index) => {
    const x = margin + (index % 6) * 150
    const y = fieldY + fieldHeight + 52 + Math.floor(index / 6) * 26
    context.fillStyle = color.hex
    context.fillRect(x, y - 12, 16, 16)
    context.strokeStyle = '#CBD5E1'
    context.strokeRect(x + 0.5, y - 11.5, 15, 15)
    context.fillStyle = '#334155'
    context.font = '12px Arial, "Microsoft YaHei", sans-serif'
    context.fillText(color.name, x + 24, y)
  })
  context.fillStyle = '#64748B'
  context.font = '12px Arial, "Microsoft YaHei", sans-serif'
  context.fillText(
    `共 ${stats.totalTiles} 块 · 已铺 ${stats.coveredAreaSqm.toFixed(2)} ㎡ · 覆盖率 ${stats.coverage.toFixed(1)}%`,
    margin,
    canvas.height - 18,
  )
  return canvas
}

export async function exportPng(project: DesignProject, mode: 'effect' | 'construction') {
  const canvas = renderProjectPng(project, mode)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('图片导出失败'))
    }, 'image/png')
  })
  const suffix = mode === 'effect' ? '效果图' : '施工图'
  downloadBlob(blob, `${safeFileName(project.name)}-${suffix}.png`)
}
