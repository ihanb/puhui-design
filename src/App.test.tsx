import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject } from './types'
import * as projectExports from './domain/export'
import App from './App'

vi.mock('./domain/export', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./domain/export')>()),
  exportProjectJson: vi.fn(),
  exportMaterialCsv: vi.fn(),
  exportQuoteHtml: vi.fn(),
  exportPng: vi.fn(),
}))

vi.mock('./components/CanvasBoard', () => ({
  default: ({ project }: {
    project: {
      tiles: unknown[]
      courts: { lineColor: string }[]
      settings: { tileSizeCm: number }
    }
  }) => (
    <div
      data-testid="canvas"
      data-tiles={project.tiles.length}
      data-size={project.settings.tileSizeCm}
      data-court-color={project.courts[0]?.lineColor ?? ''}
    />
  ),
}))

describe('App tile size changes', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the project unchanged when confirmation is cancelled', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'tile', col: 0, row: 0, colorId: 'green' }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(screen.getByTestId('canvas').getAttribute('data-size')).toBe('25')
    expect(screen.getByTestId('canvas').getAttribute('data-tiles')).toBe('1')
  })

  it('clears tiles after confirmed tile size change', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'tile', col: 0, row: 0, colorId: 'green' }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(screen.getByTestId('canvas').getAttribute('data-size')).toBe('50')
    expect(screen.getByTestId('canvas').getAttribute('data-tiles')).toBe('0')
  })

  it('applies a palette color to the selected court line when the court tool is active', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#2563EB',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    render(<App />)

    // 先用快捷键 T 切到「场地线」工具，再从右侧列表选中图形
    fireEvent.keyDown(document.body, { key: 't' })
    fireEvent.click(screen.getByRole('button', { name: /^篮球场/ }))
    fireEvent.click(screen.getByRole('button', { name: '天空蓝' }))

    expect(screen.getByTestId('canvas').getAttribute('data-court-color')).toBe('#60A5FA')
  })

  it('keeps the palette as brush color when the brush tool is active', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#2563EB',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(project))
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '天空蓝' }))
    expect(screen.getByTestId('canvas').getAttribute('data-court-color')).toBe('#2563EB')
  })

  it('blocks exports until a local legacy project is migrated', () => {
    const current = createDefaultProject('旧方案')
    localStorage.setItem('floor-canvas-project-v1', JSON.stringify({
      ...current,
      version: 1,
      settings: {
        widthM: 12,
        lengthM: 8,
        baseCellCm: 25,
        lossRate: 5,
        freight: 800,
        installation: 0,
        showGrid: true,
        gridWidth: 1,
      },
      tileSizes: [],
      tiles: [],
    }))
    render(<App />)
    expect(screen.getByRole('dialog', { name: '迁移旧项目' })).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true })
    expect(projectExports.exportProjectJson).not.toHaveBeenCalled()
    expect(screen.getByText('请先完成旧项目迁移')).toBeTruthy()
  })
})
