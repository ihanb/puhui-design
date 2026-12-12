import { fireEvent, render, screen } from '@testing-library/react'
import { createDefaultProject, type CourtOverlay } from '../types'
import SettingsPanel from './SettingsPanel'

const courtFixture: CourtOverlay = {
  id: 'court-1',
  sportId: 'basketball',
  widthM: 28,
  lengthM: 15,
  lineColor: '#FFFFFF',
  lineWidthCm: 5,
  locked: false,
  transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
}

const tennisFixture: CourtOverlay = {
  ...courtFixture,
  id: 'court-2',
  sportId: 'tennis',
  lineColor: '#FF0000',
}

function renderPanel(
  overrides: {
    tileCount?: number
    showTileLines?: boolean
    courts?: CourtOverlay[]
    selectedCourtId?: string | null
  } = {},
) {
  const project = createDefaultProject()
  const onChange = vi.fn()
  const onTileSizeChange = vi.fn()
  const onCourtChange = vi.fn()
  const onResetCourt = vi.fn()
  const onRemoveCourt = vi.fn()
  const onDuplicateCourt = vi.fn()
  const onToggleLockCourt = vi.fn()
  const onRemoveCourtById = vi.fn()
  const onSelectCourt = vi.fn()
  render(
    <SettingsPanel
      settings={{ ...project.settings, showTileLines: overrides.showTileLines ?? true }}
      tileCount={overrides.tileCount ?? 0}
      courts={overrides.courts ?? []}
      selectedCourtId={overrides.selectedCourtId ?? null}
      onSelectCourt={onSelectCourt}
      onChange={onChange}
      onTileSizeChange={onTileSizeChange}
      onCourtChange={onCourtChange}
      onResetCourt={onResetCourt}
      onRemoveCourt={onRemoveCourt}
      onRemoveCourtById={onRemoveCourtById}
      onDuplicateCourt={onDuplicateCourt}
      onToggleLockCourt={onToggleLockCourt}
      onReset={vi.fn()}
    />,
  )
  return {
    onChange,
    onTileSizeChange,
    onCourtChange,
    onResetCourt,
    onRemoveCourt,
    onRemoveCourtById,
    onDuplicateCourt,
    onToggleLockCourt,
    onSelectCourt,
  }
}

describe('SettingsPanel single tile model', () => {
  it('offers one project tile size and no base cell setting', () => {
    renderPanel()
    const select = screen.getByLabelText('地板规格') as HTMLSelectElement
    expect([...select.options].map((option) => option.value)).toEqual(['25', '50', '75', '100'])
    expect(select.value).toBe('25')
    expect(screen.queryByLabelText('最小底格')).toBeNull()
    expect(screen.getByText(/48 列 × 32 行/)).toBeTruthy()
  })

  it('reports a selected tile size through the dedicated callback', () => {
    const { onTileSizeChange } = renderPanel()
    fireEvent.change(screen.getByLabelText('地板规格'), { target: { value: '50' } })
    expect(onTileSizeChange).toHaveBeenCalledWith(50)
  })

  it('commits measured venue dimensions on blur', () => {
    const { onChange } = renderPanel()
    const width = screen.getByRole('spinbutton', { name: /场地宽度/ })
    fireEvent.change(width, { target: { value: '12.1' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.blur(width)
    expect(onChange).toHaveBeenCalledWith({ widthM: 12.1 })
  })

  it('exposes a 0.1–2px tile line slider with 0.1px steps', () => {
    renderPanel()
    const slider = screen.getByRole('slider', { name: '地板线宽' }) as HTMLInputElement
    expect(slider.min).toBe('0.1')
    expect(slider.max).toBe('2')
    expect(slider.step).toBe('0.1')
    expect(slider.value).toBe('1')
    expect(screen.getByLabelText('当前地板线宽').textContent).toBe('1.0px')
  })

  it('reports fractional tile line widths', () => {
    const { onChange } = renderPanel()
    fireEvent.change(screen.getByRole('slider', { name: '地板线宽' }), { target: { value: '0.3' } })
    expect(onChange).toHaveBeenCalledWith({ tileLineWidth: 0.3 })
  })

  it('disables tile line width when tile lines are hidden', () => {
    renderPanel({ showTileLines: false })
    expect((screen.getByRole('slider', { name: '地板线宽' }) as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByText('网格显示')).toBeNull()
  })
})

describe('SettingsPanel multiple court shapes', () => {
  it('hides the court section when the project has no court shapes', () => {
    renderPanel()
    expect(screen.queryByLabelText('显示场地线')).toBeNull()
    expect(screen.queryByLabelText('删除选中场地图形')).toBeNull()
  })

  it('lists every court and reports selection', () => {
    const { onSelectCourt } = renderPanel({ courts: [courtFixture, tennisFixture], selectedCourtId: 'court-1' })
    expect(screen.getByText('2 个图形')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^篮球场/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^网球场/ }))
    expect(onSelectCourt).toHaveBeenCalledWith('court-2')
  })

  it('asks to pick a shape when nothing is selected', () => {
    renderPanel({ courts: [courtFixture] })
    expect(screen.getByText(/在画布上点一下某个场地图形/)).toBeTruthy()
    expect(screen.queryByLabelText('场地线颜色')).toBeNull()
  })

  it('toggles and removes the selected court lines', () => {
    const { onChange, onRemoveCourt } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    fireEvent.click(screen.getByLabelText('显示场地线'))
    expect(onChange).toHaveBeenCalledWith({ showCourtLines: false })
    fireEvent.click(screen.getByLabelText('删除选中场地图形'))
    expect(onRemoveCourt).toHaveBeenCalledTimes(1)
  })

  it('deletes any court directly from the list', () => {
    const { onRemoveCourtById } = renderPanel({
      courts: [courtFixture, tennisFixture],
      selectedCourtId: 'court-1',
    })
    fireEvent.click(screen.getByRole('button', { name: '删除网球场2' }))
    expect(onRemoveCourtById).toHaveBeenCalledWith('court-2')
  })

  it('rotates the selected court by 90 degree steps', () => {
    const { onCourtChange } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    fireEvent.click(screen.getByRole('button', { name: /右转 90°/ }))
    expect(onCourtChange).toHaveBeenCalledWith({ transform: { rotationDeg: 90 } })
    fireEvent.click(screen.getByRole('button', { name: /左转 90°/ }))
    expect(onCourtChange).toHaveBeenCalledWith({ transform: { rotationDeg: 270 } })
  })

  it('commits a typed court rotation angle on blur', () => {
    const { onCourtChange } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    const angle = screen.getByLabelText('场地线角度')
    fireEvent.change(angle, { target: { value: '45' } })
    expect(onCourtChange).not.toHaveBeenCalled()
    fireEvent.blur(angle)
    expect(onCourtChange).toHaveBeenCalledWith({ transform: { rotationDeg: 45 } })
  })

  it('commits court scale after releasing the slider', () => {
    const { onCourtChange } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    const slider = screen.getByRole('slider', { name: '场地线缩放' }) as HTMLInputElement
    expect(slider.value).toBe('100')
    fireEvent.change(slider, { target: { value: '150' } })
    expect(screen.getByLabelText('当前场地线缩放').textContent).toBe('150%')
    fireEvent.pointerUp(slider)
    expect(onCourtChange).toHaveBeenCalledWith({ transform: { scale: 1.5 } })
  })

  it('changes the selected court line color and thickness', () => {
    const { onCourtChange } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    fireEvent.change(screen.getByLabelText('场地线颜色'), { target: { value: '#ff0000' } })
    expect(onCourtChange).toHaveBeenCalledWith({ lineColor: '#FF0000' })

    const width = screen.getByRole('slider', { name: '场地线粗细' }) as HTMLInputElement
    expect(width.min).toBe('1')
    expect(width.max).toBe('20')
    expect(screen.getByLabelText('当前场地线粗细').textContent).toBe('5cm')
    fireEvent.change(width, { target: { value: '12' } })
    fireEvent.pointerUp(width)
    expect(onCourtChange).toHaveBeenCalledWith({ lineWidthCm: 12 })
  })

  it('centers and resets the selected court through dedicated buttons', () => {
    const { onCourtChange, onResetCourt } = renderPanel({ courts: [courtFixture], selectedCourtId: 'court-1' })
    fireEvent.click(screen.getByRole('button', { name: '居中' }))
    expect(onCourtChange).toHaveBeenCalledWith({ transform: { centerXM: 6, centerYM: 4 } })
    fireEvent.click(screen.getByRole('button', { name: '复位' }))
    expect(onResetCourt).toHaveBeenCalledTimes(1)
  })

  it('duplicates and locks the selected court through dedicated buttons', () => {
    const { onDuplicateCourt, onToggleLockCourt } = renderPanel({
      courts: [courtFixture],
      selectedCourtId: 'court-1',
    })
    fireEvent.click(screen.getByRole('button', { name: '复制' }))
    expect(onDuplicateCourt).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '锁定' }))
    expect(onToggleLockCourt).toHaveBeenCalledTimes(1)
  })

  it('disables geometry controls for a locked court but keeps color and delete', () => {
    const locked: CourtOverlay = { ...courtFixture, locked: true }
    renderPanel({ courts: [locked], selectedCourtId: 'court-1' })

    expect((screen.getByRole('button', { name: /右转 90°/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('slider', { name: '场地线缩放' }) as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('场地线角度') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: '居中' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: '解锁' })).toBeTruthy()
    expect(screen.getByText(/已锁定/)).toBeTruthy()
    expect((screen.getByLabelText('场地线颜色') as HTMLInputElement).disabled).toBe(false)
    expect(screen.getByLabelText('删除选中场地图形')).toBeTruthy()
  })
})
