import { fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { createDefaultProject, type FloorColor } from '../types'
import PalettePanel from './PalettePanel'

function ColorHarness() {
  const [project, setProject] = useState(createDefaultProject())
  const [selectedColorId, setSelectedColorId] = useState('green')
  const updateColor = (id: string, patch: Partial<FloorColor>) => {
    setProject((current) => ({
      ...current,
      colors: current.colors.map((color) => (color.id === id ? { ...color, ...patch } : color)),
    }))
  }

  return (
    <PalettePanel
      project={project}
      selectedColorId={selectedColorId}
      onColorChange={setSelectedColorId}
      onColorUpdate={updateColor}
      onOpenImport={() => {}}
      onClear={() => {}}
    />
  )
}

const inputValue = (input: HTMLElement) => (input as HTMLInputElement).value

describe('PalettePanel color editing', () => {
  it('shows the selected color name, picker value, HEX, price, and preview', () => {
    const { getByLabelText, getByRole } = render(<ColorHarness />)

    expect(inputValue(getByLabelText('颜色名称'))).toBe('草绿')
    expect(inputValue(getByLabelText('选择颜色'))).toBe('#34d399')
    expect(getByLabelText('当前颜色 HEX').textContent).toBe('#34D399')
    expect(inputValue(getByRole('spinbutton', { name: /当前颜色单价/ }))).toBe('58')
    expect((getByRole('img', { name: '颜色预览' }) as HTMLElement).style.backgroundColor).toBe(
      'rgb(52, 211, 153)',
    )
  })

  it('updates HEX and the preview when a color is picked', () => {
    const { getByLabelText, getByRole } = render(<ColorHarness />)

    fireEvent.change(getByLabelText('选择颜色'), { target: { value: '#123456' } })

    expect(getByLabelText('当前颜色 HEX').textContent).toBe('#123456')
    expect((getByRole('img', { name: '颜色预览' }) as HTMLElement).style.backgroundColor).toBe(
      'rgb(18, 52, 86)',
    )
    expect(getByRole('button', { name: '草绿' })).toBeTruthy()
  })

  it('does not require manual RGB input', () => {
    const { queryByLabelText } = render(<ColorHarness />)

    expect(queryByLabelText('R')).toBeNull()
    expect(queryByLabelText('G')).toBeNull()
    expect(queryByLabelText('B')).toBeNull()
  })

  it('edits the selected color name and price', () => {
    const { getByLabelText, getByRole } = render(<ColorHarness />)

    fireEvent.change(getByLabelText('颜色名称'), { target: { value: '森林绿' } })
    fireEvent.change(getByRole('spinbutton', { name: /当前颜色单价/ }), { target: { value: '72' } })

    expect(getByRole('button', { name: '森林绿' })).toBeTruthy()
    expect(inputValue(getByRole('spinbutton', { name: /当前颜色单价/ }))).toBe('72')
  })

  it('loads the picker and HEX when another color is selected', () => {
    const { getByLabelText, getByRole } = render(<ColorHarness />)

    fireEvent.click(getByRole('button', { name: '天空蓝' }))

    expect(inputValue(getByLabelText('颜色名称'))).toBe('天空蓝')
    expect(inputValue(getByLabelText('选择颜色'))).toBe('#60a5fa')
    expect(getByLabelText('当前颜色 HEX').textContent).toBe('#60A5FA')
  })

  it('does not show a second tile size selector', () => {
    const { queryByText } = render(<ColorHarness />)
    expect(queryByText('地板尺寸')).toBeNull()
    expect(queryByText(/× .* 格/)).toBeNull()
  })
})
