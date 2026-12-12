import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject } from '../types'
import ImportDialog from './ImportDialog'

function renderDialog(project = createDefaultProject(), onApplyTiles = vi.fn(), onApplyCourt = vi.fn()) {
  render(
    <ImportDialog
      project={project}
      onClose={vi.fn()}
      onApplyTiles={onApplyTiles}
      onApplyCourt={onApplyCourt}
    />,
  )
  return { onApplyTiles, onApplyCourt }
}

describe('ImportDialog pattern replacement', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the current pattern when template replacement is cancelled', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'keep', col: 0, row: 0, colorId: 'green' }]
    const onApplyTiles = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderDialog(project, onApplyTiles)
    fireEvent.click(screen.getByRole('button', { name: /图案模板/ }))
    fireEvent.click(screen.getByRole('button', { name: /棋盘格/ }))
    expect(onApplyTiles).not.toHaveBeenCalled()
  })

  it('applies the template after replacement is confirmed', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'replace', col: 0, row: 0, colorId: 'green' }]
    const onApplyTiles = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderDialog(project, onApplyTiles)
    fireEvent.click(screen.getByRole('button', { name: /图案模板/ }))
    fireEvent.click(screen.getByRole('button', { name: /棋盘格/ }))
    expect(onApplyTiles).toHaveBeenCalledTimes(1)
  })
})

describe('ImportDialog sport court templates', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists the built-in sport courts at their real sizes', () => {
    renderDialog()
    fireEvent.click(screen.getByRole('button', { name: /运动场地/ }))

    expect(screen.getByRole('button', { name: /篮球场/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /羽毛球场/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /网球场/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /排球场/ })).toBeTruthy()
    expect(screen.getByText(/真实尺寸 13\.4 × 6\.1 m · 不随场地放大/)).toBeTruthy()
  })

  it('inserts a centered court overlay without touching venue or floor', () => {
    const onApplyCourt = vi.fn()
    renderDialog(createDefaultProject(), vi.fn(), onApplyCourt)
    fireEvent.click(screen.getByRole('button', { name: /运动场地/ }))
    fireEvent.click(screen.getByRole('button', { name: /篮球场/ }))

    expect(onApplyCourt).toHaveBeenCalledTimes(1)
    const inserted = onApplyCourt.mock.calls[0][0]
    expect(inserted).toMatchObject({
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#2563EB',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    })
    expect(inserted.id).toMatch(/^court-/)
  })

  it('adds another shape with an offset when the project already has courts', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'tennis',
      widthM: 23.77,
      lengthM: 10.97,
      lineColor: '#FFFFFF',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    const onApplyCourt = vi.fn()
    renderDialog(project, vi.fn(), onApplyCourt)
    fireEvent.click(screen.getByRole('button', { name: /运动场地/ }))
    fireEvent.click(screen.getByRole('button', { name: /篮球场/ }))

    expect(onApplyCourt).toHaveBeenCalledTimes(1)
    const inserted = onApplyCourt.mock.calls[0][0]
    expect(inserted.transform.centerXM).toBe(7)
    expect(inserted.transform.centerYM).toBe(5)
  })

  it('stops adding more than six shapes', () => {
    const project = createDefaultProject()
    project.courts = Array.from({ length: 6 }, (_, index) => ({
      id: `court-${index}`,
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5,
      locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }))
    const onApplyCourt = vi.fn()
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    renderDialog(project, vi.fn(), onApplyCourt)
    fireEvent.click(screen.getByRole('button', { name: /运动场地/ }))
    fireEvent.click(screen.getByRole('button', { name: /篮球场/ }))
    expect(onApplyCourt).not.toHaveBeenCalled()
  })
})
