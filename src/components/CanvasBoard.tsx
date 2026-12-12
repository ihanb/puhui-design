import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  eraseAt,
  fillEmptyTiles,
  fillRectArea,
  moveTiles,
  normalizeRect,
  pasteTiles,
  placeTile,
  rectTilePositions,
  recolorTiles,
  selectContained,
  type CellRect,
} from '../domain/tiles'
import { getVenueLayout } from '../domain/venue'
import { paintCourtLines } from '../domain/export'
import { courtCorners, isPointInCourt } from '../domain/sportCourts'
import { clampZoom, fitViewport, screenToWorld, zoomAt, type Viewport } from '../domain/viewport'
import { createId, type CourtOverlay, type DesignProject, type Tile, type Tool } from '../types'

const CELL_PX = 24

type CanvasBoardProps = {
  project: DesignProject
  tool: Tool
  colorId: string
  onTilesCommit: (tiles: Tile[]) => void
  /** 拖动场地图形后提交整个列表，一次拖动只记一步撤销 */
  onCourtsCommit: (courts: CourtOverlay[]) => void
  selectedCourtId: string | null
  onSelectCourt: (courtId: string | null) => void
}

type DrawGesture = {
  kind: 'draw'
  pointerId: number
  tiles: Tile[]
  visited: Set<string>
  changed: boolean
}

type PanGesture = {
  kind: 'pan'
  pointerId: number
  startX: number
  startY: number
  viewport: Viewport
}

type RectGesture = {
  kind: 'rect'
  pointerId: number
  startCell: { x: number; y: number }
  rect: CellRect
}

type MarqueeGesture = {
  kind: 'marquee'
  pointerId: number
  startCell: { x: number; y: number }
  rect: CellRect
}

type MoveGesture = {
  kind: 'move'
  pointerId: number
  startCell: { x: number; y: number }
  tiles: Tile[]
}

type CourtGesture = {
  kind: 'court'
  pointerId: number
  startMeters: { x: number; y: number }
  /** 被拖动的图形 id 与按下瞬间的列表快照 */
  targetId: string
  courts: CourtOverlay[]
  /** 按下瞬间的图形中心，每帧都从它算总位移，避免位移被重复累加 */
  originCenter: { x: number; y: number }
}

type Gesture = DrawGesture | PanGesture | RectGesture | MarqueeGesture | MoveGesture | CourtGesture

function tileAt(tiles: Tile[], col: number, row: number): Tile | undefined {
  return tiles.find((tile) => tile.col === col && tile.row === row)
}

function boundingBoxOf(tiles: Tile[]): CellRect | null {
  if (tiles.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const tile of tiles) {
    minX = Math.min(minX, tile.col)
    minY = Math.min(minY, tile.row)
    maxX = Math.max(maxX, tile.col + 1)
    maxY = Math.max(maxY, tile.row + 1)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function rectContains(rect: CellRect, cell: { x: number; y: number }): boolean {
  return (
    cell.x >= rect.x &&
    cell.y >= rect.y &&
    cell.x < rect.x + rect.width &&
    cell.y < rect.y + rect.height
  )
}

export default function CanvasBoard({
  project,
  tool,
  colorId,
  onTilesCommit,
  onCourtsCommit,
  selectedCourtId,
  onSelectCourt,
}: CanvasBoardProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const clipboardRef = useRef<Tile[]>([])
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [viewport, setViewport] = useState<Viewport>({ zoom: 1, offsetX: 0, offsetY: 0 })
  // 画布首次拿到尺寸后需要先完成「适应画布」，在此之前不绘制，避免用默认视口多画一帧。
  const [viewportReady, setViewportReady] = useState(false)
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null)
  const [draftTiles, setDraftTiles] = useState<Tile[] | null>(null)
  const [moveDraft, setMoveDraft] = useState<Tile[] | null>(null)
  const [rectDraft, setRectDraft] = useState<CellRect | null>(null)
  const [selection, setSelection] = useState<CellRect | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [spacePressed, setSpacePressed] = useState(false)
  const [courtsDraft, setCourtsDraft] = useState<CourtOverlay[] | null>(null)

  // 场地行列由唯一地板规格换算得出，画布不再有底格或倍率概念。
  const layout = useMemo(() => getVenueLayout(project.settings), [project.settings])
  const colorMap = useMemo(
    () => new Map(project.colors.map((color) => [color.id, color.hex])),
    [project.colors],
  )
  const displayTiles = moveDraft ?? draftTiles ?? project.tiles
  const displayCourts = courtsDraft ?? project.courts

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const updateSize = () => {
      const rect = element.getBoundingClientRect()
      setCanvasSize({
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      })
    }
    updateSize()
    const observer = new ResizeObserver(([entry]) => {
      setCanvasSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      })
    })
    observer.observe(element)
    window.addEventListener('resize', updateSize)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateSize)
    }
  }, [])

  useEffect(() => {
    if (!canvasSize.width || !canvasSize.height) return
    setViewport(fitViewport(canvasSize.width, canvasSize.height, layout.cols, layout.rows, CELL_PX))
    setViewportReady(true)
  }, [canvasSize.width, canvasSize.height, layout.cols, layout.rows])

  useEffect(() => {
    if (tool !== 'select') {
      setSelection(null)
      setSelectedIds([])
    }
  }, [tool])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return
      if (event.code === 'Space') {
        event.preventDefault()
        setSpacePressed(true)
      }
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpacePressed(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      setViewport((current) =>
        zoomAt(current, point.x, point.y, clampZoom(current.zoom * Math.exp(-event.deltaY * 0.0015)), CELL_PX),
      )
    }
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [])

  const deleteSelection = () => {
    if (selectedIds.length === 0) return
    const idSet = new Set(selectedIds)
    onTilesCommit(project.tiles.filter((tile) => !idSet.has(tile.id)))
    setSelection(null)
    setSelectedIds([])
  }

  const recolorSelection = () => {
    if (selectedIds.length === 0) return
    onTilesCommit(recolorTiles(project.tiles, selectedIds, colorId))
  }

  const copySelection = () => {
    if (selectedIds.length === 0) return
    const idSet = new Set(selectedIds)
    clipboardRef.current = project.tiles.filter((tile) => idSet.has(tile.id)).map((tile) => ({ ...tile }))
  }

  const pasteClipboard = () => {
    const clipboard = clipboardRef.current
    if (clipboard.length === 0) return
    // 默认在选中区域右侧一格粘贴；越界时由 pasteTiles 夹取到场地内。
    const box = boundingBoxOf(clipboard)
    const offsetX = box ? box.width : 1
    const offsetY = 0
    const next = pasteTiles(project.tiles, clipboard, offsetX, offsetY, layout)
    onTilesCommit(next)
    // pasteTiles 会把新地板追加到末尾，取末尾相同数量即为刚粘贴的地板。
    const pasted = next.slice(next.length - clipboard.length)
    setSelectedIds(pasted.map((tile) => tile.id))
    setSelection(boundingBoxOf(pasted))
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return
      if (tool !== 'select') return
      if (event.key === 'Escape') {
        setSelection(null)
        setSelectedIds([])
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.length > 0) {
        event.preventDefault()
        deleteSelection()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
        copySelection()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        event.preventDefault()
        pasteClipboard()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !canvasSize.width || !canvasSize.height || !viewportReady) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(canvasSize.width * dpr)
    canvas.height = Math.round(canvasSize.height * dpr)
    const context = canvas.getContext('2d')
    if (!context) return
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    context.clearRect(0, 0, canvasSize.width, canvasSize.height)
    context.fillStyle = '#EEF2F7'
    context.fillRect(0, 0, canvasSize.width, canvasSize.height)

    const step = CELL_PX * viewport.zoom
    const fieldWidth = layout.cols * step
    const fieldHeight = layout.rows * step
    const fieldX = viewport.offsetX
    const fieldY = viewport.offsetY
    const pxPerMeter = fieldWidth / layout.widthM

    context.save()
    context.shadowColor = 'rgba(15, 23, 42, 0.12)'
    context.shadowBlur = 24
    context.shadowOffsetY = 8
    context.fillStyle = '#FFFFFF'
    context.fillRect(fieldX, fieldY, fieldWidth, fieldHeight)
    context.restore()

    context.save()
    context.beginPath()
    context.rect(fieldX, fieldY, fieldWidth, fieldHeight)
    context.clip()

    for (const tile of displayTiles) {
      context.fillStyle = colorMap.get(tile.colorId) ?? '#94A3B8'
      context.fillRect(fieldX + tile.col * step, fieldY + tile.row * step, step, step)
    }

    if (project.settings.showTileLines && step >= 5) {
      context.beginPath()
      for (let col = 0; col <= layout.cols; col += 1) {
        const x = fieldX + col * step
        context.moveTo(x, fieldY)
        context.lineTo(x, fieldY + fieldHeight)
      }
      for (let row = 0; row <= layout.rows; row += 1) {
        const y = fieldY + row * step
        context.moveTo(fieldX, y)
        context.lineTo(fieldX + fieldWidth, y)
      }
      context.strokeStyle = 'rgba(100, 116, 139, 0.24)'
      context.lineWidth = project.settings.tileLineWidth
      context.stroke()
    }

    if (project.settings.showTileLines) {
      for (const tile of displayTiles) {
        const inset = project.settings.tileLineWidth / 2
        context.strokeStyle = 'rgba(255, 255, 255, 0.72)'
        context.lineWidth = project.settings.tileLineWidth
        context.strokeRect(
          fieldX + tile.col * step + inset,
          fieldY + tile.row * step + inset,
          Math.max(0, step - project.settings.tileLineWidth),
          Math.max(0, step - project.settings.tileLineWidth),
        )
      }
    }

    // 场地线是画在地板之上的油漆层，不占用地板块
    paintCourtLines(
      context,
      { courts: displayCourts, show: project.settings.showCourtLines },
      layout,
      { x: fieldX, y: fieldY, width: fieldWidth, height: fieldHeight },
    )

    // 选中图形画虚线框，方便在多个场地图形之间辨认
    const selectedCourt = displayCourts.find((court) => court.id === selectedCourtId)
    if (selectedCourt) {
      const corners = courtCorners(selectedCourt)
      context.save()
      context.setLineDash([6, 4])
      context.strokeStyle = '#7C3AED'
      context.lineWidth = 1.5
      context.beginPath()
      corners.forEach((corner, index) => {
        const x = fieldX + corner.x * pxPerMeter
        const y = fieldY + corner.y * pxPerMeter
        if (index === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      })
      context.closePath()
      context.stroke()
      context.setLineDash([])
      context.restore()
    }

    if (hoverCell && (tool === 'brush' || tool === 'eraser')) {
      if (tool === 'eraser') {
        const target = tileAt(displayTiles, hoverCell.x, hoverCell.y)
        if (target) {
          context.fillStyle = 'rgba(239, 68, 68, 0.18)'
          context.fillRect(fieldX + target.col * step, fieldY + target.row * step, step, step)
          context.strokeStyle = '#DC2626'
          context.lineWidth = 2
          context.strokeRect(fieldX + target.col * step, fieldY + target.row * step, step, step)
        }
      } else {
        context.globalAlpha = 0.5
        context.fillStyle = colorMap.get(colorId) ?? '#2563EB'
        context.fillRect(fieldX + hoverCell.x * step, fieldY + hoverCell.y * step, step, step)
        context.globalAlpha = 1
        context.strokeStyle = '#1D4ED8'
        context.lineWidth = 2
        context.strokeRect(fieldX + hoverCell.x * step, fieldY + hoverCell.y * step, step, step)
      }
    }

    if (rectDraft && (tool === 'rect' || tool === 'select')) {
      const rectX = fieldX + rectDraft.x * step
      const rectY = fieldY + rectDraft.y * step
      const rectW = rectDraft.width * step
      const rectH = rectDraft.height * step
      if (tool === 'rect') {
        for (const position of rectTilePositions(rectDraft)) {
          context.globalAlpha = 0.45
          context.fillStyle = colorMap.get(colorId) ?? '#2563EB'
          context.fillRect(fieldX + position.x * step, fieldY + position.y * step, step, step)
          context.globalAlpha = 1
        }
      } else {
        context.fillStyle = 'rgba(37, 99, 235, 0.08)'
        context.fillRect(rectX, rectY, rectW, rectH)
      }
      context.setLineDash([6, 4])
      context.strokeStyle = tool === 'rect' ? '#2563EB' : '#7C3AED'
      context.lineWidth = 2
      context.strokeRect(rectX + 1, rectY + 1, rectW - 2, rectH - 2)
      context.setLineDash([])
    }

    if (selection && tool === 'select') {
      const selectedSet = new Set(selectedIds)
      for (const tile of displayTiles) {
        if (!selectedSet.has(tile.id)) continue
        context.strokeStyle = '#2563EB'
        context.lineWidth = 2
        context.strokeRect(
          fieldX + tile.col * step + 1,
          fieldY + tile.row * step + 1,
          step - 2,
          step - 2,
        )
      }
      context.setLineDash([6, 4])
      context.strokeStyle = '#2563EB'
      context.lineWidth = 2
      context.strokeRect(
        fieldX + selection.x * step + 1,
        fieldY + selection.y * step + 1,
        selection.width * step - 2,
        selection.height * step - 2,
      )
      context.setLineDash([])
    }

    context.restore()
    context.strokeStyle = '#CBD5E1'
    context.lineWidth = 1
    context.strokeRect(fieldX + 0.5, fieldY + 0.5, fieldWidth - 1, fieldHeight - 1)
  }, [
    canvasSize,
    colorId,
    colorMap,
    displayCourts,
    displayTiles,
    layout.cols,
    layout.rows,
    layout.widthM,
    layout.lengthM,
    hoverCell,
    project.settings.showCourtLines,
    project.settings.showTileLines,
    project.settings.tileLineWidth,
    rectDraft,
    selection,
    selectedIds,
    selectedCourtId,
    tool,
    viewport,
    viewportReady,
  ])

  const eventPoint = (event: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const eventCell = (event: { clientX: number; clientY: number }) => {
    const point = eventPoint(event)
    const world = screenToWorld(point.x, point.y, viewport, CELL_PX)
    const x = Math.floor(world.x)
    const y = Math.floor(world.y)
    if (x < 0 || y < 0 || x >= layout.cols || y >= layout.rows) return null
    return { x, y }
  }

  const eventCellClamped = (event: { clientX: number; clientY: number }) => {
    const point = eventPoint(event)
    const world = screenToWorld(point.x, point.y, viewport, CELL_PX)
    return {
      x: Math.min(Math.max(0, Math.floor(world.x)), layout.cols - 1),
      y: Math.min(Math.max(0, Math.floor(world.y)), layout.rows - 1),
    }
  }

  /** 指针位置换算成场地米制坐标，用于拖动场地线图形 */
  const eventMeters = (event: { clientX: number; clientY: number }) => {
    const point = eventPoint(event)
    const world = screenToWorld(point.x, point.y, viewport, CELL_PX)
    return {
      x: (world.x / layout.cols) * layout.widthM,
      y: (world.y / layout.rows) * layout.lengthM,
    }
  }

  const applyDraw = (cell: { x: number; y: number }) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.kind !== 'draw') return
    const key = `${cell.x}:${cell.y}`
    if (gesture.visited.has(key)) return
    gesture.visited.add(key)

    if (tool === 'eraser') {
      gesture.tiles = eraseAt(gesture.tiles, cell.x, cell.y)
      gesture.changed = true
    } else {
      gesture.tiles = placeTile(
        gesture.tiles,
        { id: createId('tile'), col: cell.x, row: cell.y, colorId },
        layout,
      )
      gesture.changed = true
    }
    setDraftTiles(gesture.tiles)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.button !== 1) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = eventPoint(event)

    if (event.button === 1 || tool === 'pan' || spacePressed) {
      gestureRef.current = {
        kind: 'pan',
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        viewport,
      }
      return
    }

    // 「场地线」工具：按住图形本体拖动它；点空白取消选中，不误铺地板
    if (tool === 'court') {
      const startMeters = eventMeters(event)
      const hitCourt = [...displayCourts].reverse().find((court) => isPointInCourt(court, startMeters))
      if (!hitCourt) {
        onSelectCourt(null)
        return
      }
      if (hitCourt.id !== selectedCourtId) onSelectCourt(hitCourt.id)
      // 锁定图形只允许选中查看，不能拖动
      if (hitCourt.locked) return
      gestureRef.current = {
        kind: 'court',
        pointerId: event.pointerId,
        startMeters,
        targetId: hitCourt.id,
        courts: displayCourts,
        originCenter: {
          x: hitCourt.transform.centerXM,
          y: hitCourt.transform.centerYM,
        },
      }
      return
    }

    const cell = eventCell(event)
    if (!cell) return
    if (tool === 'fill') {
      onTilesCommit(fillEmptyTiles(project.tiles, layout, colorId))
      return
    }

    if (tool === 'rect') {
      const rect = normalizeRect(cell.x, cell.y, cell.x, cell.y)
      gestureRef.current = { kind: 'rect', pointerId: event.pointerId, startCell: cell, rect }
      setRectDraft(rect)
      return
    }

    if (tool === 'select') {
      if (selection && selectedIds.length > 0 && rectContains(selection, cell)) {
        gestureRef.current = { kind: 'move', pointerId: event.pointerId, startCell: cell, tiles: project.tiles }
        return
      }
      const rect = normalizeRect(cell.x, cell.y, cell.x, cell.y)
      gestureRef.current = { kind: 'marquee', pointerId: event.pointerId, startCell: cell, rect }
      setRectDraft(rect)
      return
    }

    gestureRef.current = {
      kind: 'draw',
      pointerId: event.pointerId,
      tiles: project.tiles,
      visited: new Set<string>(),
      changed: false,
    }
    setDraftTiles(project.tiles)
    applyDraw(cell)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const cell = eventCell(event)
    setHoverCell(cell)
    const gesture = gestureRef.current
    if (!gesture) return

    if (gesture.kind === 'pan') {
      const point = eventPoint(event)
      setViewport({
        ...gesture.viewport,
        offsetX: gesture.viewport.offsetX + point.x - gesture.startX,
        offsetY: gesture.viewport.offsetY + point.y - gesture.startY,
      })
    } else if (gesture.kind === 'court') {
      const meters = eventMeters(event)
      // 用「按下时的中心 + 指针总位移」计算，多次 pointermove 不会累加出漂移；
      // 同时把中心夹在场地范围内，避免拖出场地后图形完全看不见。
      const nextCourts = gesture.courts.map((court) =>
        court.id === gesture.targetId
          ? {
              ...court,
              transform: {
                ...court.transform,
                centerXM: Math.min(
                  layout.widthM,
                  Math.max(0, gesture.originCenter.x + (meters.x - gesture.startMeters.x)),
                ),
                centerYM: Math.min(
                  layout.lengthM,
                  Math.max(0, gesture.originCenter.y + (meters.y - gesture.startMeters.y)),
                ),
              },
            }
          : court,
      )
      gesture.courts = nextCourts
      setCourtsDraft(nextCourts)
    } else if (gesture.kind === 'rect' || gesture.kind === 'marquee') {
      const clamped = eventCellClamped(event)
      gesture.rect = normalizeRect(gesture.startCell.x, gesture.startCell.y, clamped.x, clamped.y)
      setRectDraft(gesture.rect)
    } else if (gesture.kind === 'move') {
      const clamped = eventCellClamped(event)
      const tiles = moveTiles(
        project.tiles,
        selectedIds,
        clamped.x - gesture.startCell.x,
        clamped.y - gesture.startCell.y,
        layout,
      )
      gesture.tiles = tiles
      setMoveDraft(tiles)
    } else if (cell) {
      applyDraw(cell)
    }
  }

  const finishGesture = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current
    if (gesture?.kind === 'draw' && gesture.changed) {
      onTilesCommit(gesture.tiles)
    } else if (gesture?.kind === 'rect') {
      onTilesCommit(fillRectArea(project.tiles, gesture.rect, colorId, layout))
      setRectDraft(null)
    } else if (gesture?.kind === 'marquee') {
      const contained = selectContained(project.tiles, gesture.rect)
      setRectDraft(null)
      setSelection(contained.length > 0 ? gesture.rect : null)
      setSelectedIds(contained.map((tile) => tile.id))
    } else if (gesture?.kind === 'move') {
      onTilesCommit(gesture.tiles)
      const moved = gesture.tiles.filter((tile) => selectedIds.includes(tile.id))
      setSelection(boundingBoxOf(moved))
      setMoveDraft(null)
    } else if (gesture?.kind === 'court') {
      onCourtsCommit(gesture.courts)
      setCourtsDraft(null)
    }
    gestureRef.current = null
    setDraftTiles(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const zoomBy = (factor: number) => {
    setViewport((current) =>
      zoomAt(current, canvasSize.width / 2, canvasSize.height / 2, current.zoom * factor, CELL_PX),
    )
  }

  const resetZoom = () => {
    setViewport({
      zoom: 1,
      offsetX: (canvasSize.width - layout.cols * CELL_PX) / 2,
      offsetY: (canvasSize.height - layout.rows * CELL_PX) / 2,
    })
  }

  const cursor =
    spacePressed || tool === 'pan'
      ? 'grab'
      : tool === 'select'
        ? 'default'
        : tool === 'court'
          ? 'move'
          : 'crosshair'

  return (
    <div className="canvas-board" ref={containerRef}>
      <canvas
        ref={canvasRef}
        className="floor-canvas"
        style={{ cursor }}
        aria-label="悬浮地板设计画布，可拖动绘制，滚轮缩放，空格加拖动平移"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onPointerLeave={() => setHoverCell(null)}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div className="canvas-badge">
        {layout.widthM} × {layout.lengthM} m
        <span>{project.settings.tileSizeCm}cm 地板</span>
        <span>{layout.cols} × {layout.rows} 块</span>
      </div>
      <div className="canvas-hint">滚轮缩放 · 空格 + 拖动平移</div>
      {tool === 'select' && selection && selectedIds.length > 0 && (
        <div className="selection-actions" role="toolbar" aria-label="选中图案操作">
          <span>已选 {selectedIds.length} 块</span>
          <button type="button" onClick={recolorSelection}>换色</button>
          <button type="button" onClick={copySelection}>复制</button>
          <button type="button" onClick={pasteClipboard}>粘贴</button>
          <button type="button" onClick={deleteSelection}>删除</button>
          <button type="button" onClick={() => { setSelection(null); setSelectedIds([]) }}>取消</button>
        </div>
      )}
      <div className="canvas-controls" aria-label="画布缩放控制">
        <button type="button" onClick={() => zoomBy(1 / 1.2)} aria-label="缩小">
          −
        </button>
        <span>{Math.round(viewport.zoom * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="放大">
          +
        </button>
        <button type="button" onClick={() => setViewport(fitViewport(canvasSize.width, canvasSize.height, layout.cols, layout.rows, CELL_PX))}>
          适应
        </button>
        <button type="button" onClick={resetZoom}>
          100%
        </button>
      </div>
    </div>
  )
}
