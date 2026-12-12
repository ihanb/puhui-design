import { render } from '@testing-library/react'
import { createDefaultProject } from '../types'
import CanvasBoard from './CanvasBoard'

function mockCanvasContext() {
  const context = {
    lineWidth: 0,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    setLineDash: vi.fn(),
    arc: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  return context
}

function renderBoard(project = createDefaultProject()) {
  return render(
    <CanvasBoard
      project={project}
      tool="brush"
      colorId="green"
      onTilesCommit={vi.fn()}
      onCourtsCommit={vi.fn()}
      selectedCourtId={null}
      onSelectCourt={vi.fn()}
    />,
  )
}

describe('CanvasBoard single tile rendering', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('draws one boundary line per tile coordinate', () => {
    const context = mockCanvasContext()
    renderBoard()
    expect(context.moveTo).toHaveBeenCalledTimes(82)
  })

  it('uses the project tile size to derive venue rows and columns', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const { container } = renderBoard(project)
    expect(context.moveTo).toHaveBeenCalledTimes(42)
    expect(container.querySelector('.canvas-badge')?.textContent).toContain('50cm')
    expect(container.querySelector('.canvas-badge')?.textContent).toContain('24 × 16')
    expect(container.querySelector('.canvas-badge')?.textContent).not.toContain('底格')
  })

  it('draws tile borders with the configured width', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.tileLineWidth = 0.3
    project.tiles = [{ id: 'tile', col: 1, row: 1, colorId: 'green' }]
    renderBoard(project)
    const widths: number[] = []
    context.strokeRect.mockImplementation(() => widths.push(context.lineWidth))
    renderBoard(project)
    expect(widths).toContain(0.3)
  })

  it('does not draw tile boundaries when tile lines are hidden', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.showTileLines = false
    project.tiles = [{ id: 'tile', col: 1, row: 1, colorId: 'green' }]
    renderBoard(project)
    expect(context.moveTo).toHaveBeenCalledTimes(0)
    expect(context.strokeRect).toHaveBeenCalledTimes(1)
  })

  it('paints court lines on top of the floor when the project has a court overlay', () => {
    const context = mockCanvasContext()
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
    renderBoard(project)
    expect(context.arc).toHaveBeenCalledTimes(5)
  })

  it('skips court lines when they are hidden in settings', () => {
    const context = mockCanvasContext()
    const project = createDefaultProject()
    project.settings.widthM = 28
    project.settings.lengthM = 15
    project.settings.showCourtLines = false
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF', lineWidthCm: 5, locked: false,
      transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0 },
    }]
    renderBoard(project)
    expect(context.arc).not.toHaveBeenCalled()
  })
})
