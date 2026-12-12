import { fireEvent, render } from '@testing-library/react'
import { createDefaultProject, type DesignProject } from '../types'
import { fitViewport } from '../domain/viewport'
import { getVenueLayout } from '../domain/venue'
import CanvasBoard from './CanvasBoard'

function mockCanvasContext() {
  const context = {
    lineWidth: 0, setTransform: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    strokeRect: vi.fn(), setLineDash: vi.fn(), arc: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
}

function pointAtCell(project: DesignProject, x: number, y: number) {
  const layout = getVenueLayout(project.settings)
  const viewport = fitViewport(800, 600, layout.cols, layout.rows, 24)
  return {
    clientX: viewport.offsetX + (x + 0.1) * 24 * viewport.zoom,
    clientY: viewport.offsetY + (y + 0.1) * 24 * viewport.zoom,
  }
}

function preparePointer(canvas: HTMLCanvasElement) {
  canvas.setPointerCapture = vi.fn()
  canvas.hasPointerCapture = vi.fn(() => false)
}

function dispatchPointer(canvas: HTMLCanvasElement, type: string, point: { clientX: number; clientY: number }) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, ...point })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(canvas, event)
}

function renderBoard(project: DesignProject, tool: 'brush' | 'rect' | 'select' | 'eraser' | 'fill' | 'court', onTilesCommit: (tiles: unknown[]) => void, onCourtsCommit: (courts: unknown[]) => void = vi.fn()) {
  return render(
    <CanvasBoard
      project={project}
      tool={tool}
      colorId="green"
      onTilesCommit={onTilesCommit}
      onCourtsCommit={onCourtsCommit}
      selectedCourtId={null}
      onSelectCourt={vi.fn()}
    />,
  )
}

describe('CanvasBoard single tile interactions', () => {
  beforeEach(() => {
    mockCanvasContext()
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('places a brush tile at the pointed coordinate', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'brush', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 5, 5)
    dispatchPointer(canvas, 'pointerdown', point)
    dispatchPointer(canvas, 'pointerup', point)
    expect(onTilesCommit.mock.calls[0][0]).toEqual([
      expect.objectContaining({ col: 5, row: 5 }),
    ])
  })

  it('paints every coordinate in a rectangle', () => {
    const project = createDefaultProject()
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'rect', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 2, 2))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 4, 3))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 4, 3))
    const tiles = onTilesCommit.mock.calls[0][0]
    expect(tiles.map((tile: { col: number; row: number }) => [tile.col, tile.row])).toEqual([
      [2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3],
    ])
  })

  it('erases only the tile at the pointer coordinate', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'erase', col: 1, row: 1, colorId: 'green' },
      { id: 'keep', col: 2, row: 2, colorId: 'blue' },
    ]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'eraser', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 1, 1)
    dispatchPointer(canvas, 'pointerdown', point)
    dispatchPointer(canvas, 'pointerup', point)
    expect(onTilesCommit.mock.calls[0][0].map((tile: { id: string }) => tile.id)).toEqual(['keep'])
  })

  it('fills empty coordinates without covering existing tiles', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    project.tiles = [{ id: 'keep', col: 1, row: 1, colorId: 'blue' }]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'fill', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    const point = pointAtCell(project, 2, 2)
    dispatchPointer(canvas, 'pointerdown', point)
    const tiles = onTilesCommit.mock.calls[0][0]
    expect(tiles).toHaveLength(24 * 16)
    expect(tiles.find((tile: { col: number; row: number }) => tile.col === 1 && tile.row === 1)?.colorId).toBe('blue')
  })

  it('moves selected tiles by whole coordinates', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'move', col: 0, row: 0, colorId: 'green' }]
    const onTilesCommit = vi.fn()
    const { container } = renderBoard(project, 'select', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 0, 0))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 3, 0))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 3, 0))
    expect(onTilesCommit.mock.calls[0][0]).toEqual([
      expect.objectContaining({ id: 'move', col: 3, row: 0 }),
    ])
  })

  it('pastes one tile to the right without overlapping the original', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'original', col: 1, row: 1, colorId: 'green' }]
    const onTilesCommit = vi.fn()
    const { container, getByRole } = renderBoard(project, 'select', onTilesCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 1, 1))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 1, 1))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 1, 1))
    fireEvent.click(getByRole('button', { name: '复制' }))
    fireEvent.click(getByRole('button', { name: '粘贴' }))
    expect(onTilesCommit.mock.calls[0][0].map((tile: { col: number; row: number }) => [tile.col, tile.row])).toEqual([
      [1, 1], [2, 1],
    ])
  })

  it('drags a court shape and commits once on pointer up', () => {
    const project = createDefaultProject()
    project.settings.widthM = 28
    project.settings.lengthM = 15
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF', lineWidthCm: 5, locked: false,
      transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0 },
    }]
    const onCourtsCommit = vi.fn()
    const { container } = renderBoard(project, 'court', vi.fn(), onCourtsCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 10, 10))
    // 中间多来一帧移动，验证位移不会被重复累加导致图形越拖越远
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 12, 12))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 20, 18))
    expect(onCourtsCommit).not.toHaveBeenCalled()
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 20, 18))

    expect(onCourtsCommit).toHaveBeenCalledTimes(1)
    const committed = onCourtsCommit.mock.calls[0][0] as {
      id: string
      transform: { centerXM: number; centerYM: number }
    }[]
    // 25cm 地板下移动 10 列 × 8 行 = 2.5 m × 2 m
    expect(committed[0].id).toBe('court-1')
    expect(committed[0].transform.centerXM).toBeCloseTo(16.5)
    expect(committed[0].transform.centerYM).toBeCloseTo(9.5)
  })

  it('paints inside a court shape with the brush instead of moving it', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    const onTilesCommit = vi.fn()
    const onCourtsCommit = vi.fn()
    const { container } = renderBoard(project, 'brush', onTilesCommit, onCourtsCommit)
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    // 先滚轮缩小，让整块图形落在画布内，再在图形内部按下画笔
    fireEvent.wheel(canvas, { deltaY: 600, clientX: 400, clientY: 300 })
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 20, 14))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 20, 14))

    expect(onTilesCommit).toHaveBeenCalledTimes(1)
    expect(onCourtsCommit).not.toHaveBeenCalled()
  })

  it('selects but does not drag a locked court shape', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5,
      locked: true,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    const onCourtsCommit = vi.fn()
    const onSelectCourt = vi.fn()
    const { container } = render(
      <CanvasBoard
        project={project}
        tool="court"
        colorId="green"
        onTilesCommit={vi.fn()}
        onCourtsCommit={onCourtsCommit}
        selectedCourtId={null}
        onSelectCourt={onSelectCourt}
      />,
    )
    const canvas = container.querySelector('canvas')!
    preparePointer(canvas)
    fireEvent.wheel(canvas, { deltaY: 600, clientX: 400, clientY: 300 })
    dispatchPointer(canvas, 'pointerdown', pointAtCell(project, 20, 14))
    dispatchPointer(canvas, 'pointermove', pointAtCell(project, 24, 14))
    dispatchPointer(canvas, 'pointerup', pointAtCell(project, 24, 14))

    expect(onSelectCourt).toHaveBeenCalledWith('court-1')
    expect(onCourtsCommit).not.toHaveBeenCalled()
  })
})
