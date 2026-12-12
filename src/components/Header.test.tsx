import { fireEvent, render } from '@testing-library/react'
import type { ComponentProps } from 'react'
import Header from './Header'

function renderHeader(projectName = '幼儿园活动场方案') {
  const props: ComponentProps<typeof Header> = {
    projectName,
    projects: [
      { id: 'project-1', name: projectName },
      { id: 'project-2', name: '第二个方案' },
    ],
    activeProjectId: 'project-1',
    saveState: 'saved',
    canUndo: false,
    canRedo: false,
    onRename: vi.fn(),
    onSwitchProject: vi.fn(),
    onCreateProject: vi.fn(),
    onDuplicateProject: vi.fn(),
    onExportSuite: vi.fn(),
    onImportSuite: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onImport: vi.fn(),
    onExportProject: vi.fn(),
    onExportCsv: vi.fn(),
    onExportQuote: vi.fn(),
    onExportEffect: vi.fn(),
    onExportConstruction: vi.fn(),
  }
  return { ...render(<Header {...props} />), props }
}

describe('Header project title', () => {  it('commits a custom project title on blur', () => {
    const { getByLabelText, props } = renderHeader()

    fireEvent.change(getByLabelText('项目名称'), { target: { value: ' 阳光幼儿园 A 区 ' } })
    fireEvent.blur(getByLabelText('项目名称'))

    expect(props.onRename).toHaveBeenCalledWith('阳光幼儿园 A 区')
    expect((getByLabelText('项目名称') as HTMLInputElement).value).toBe('阳光幼儿园 A 区')
  })

  it('uses a fallback title when the input is empty', () => {
    const { getByLabelText, props } = renderHeader()

    fireEvent.change(getByLabelText('项目名称'), { target: { value: '   ' } })
    fireEvent.blur(getByLabelText('项目名称'))

    expect(props.onRename).toHaveBeenCalledWith('未命名方案')
  })
})

describe('Header project switcher', () => {
  it('switches, creates and duplicates projects', () => {
    const { getByText, getByRole, props } = renderHeader()

    expect(getByText('方案 2')).toBeTruthy()
    fireEvent.click(getByText('第二个方案'))
    expect(props.onSwitchProject).toHaveBeenCalledWith('project-2')

    fireEvent.click(getByRole('button', { name: /新建方案/ }))
    expect(props.onCreateProject).toHaveBeenCalledTimes(1)

    fireEvent.click(getByRole('button', { name: /复制当前/ }))
    expect(props.onDuplicateProject).toHaveBeenCalledTimes(1)
  })

  it('exports every project and starts a suite import', () => {
    const { getByRole, props } = renderHeader()

    fireEvent.click(getByRole('button', { name: /导出全部/ }))
    expect(props.onExportSuite).toHaveBeenCalledTimes(1)

    fireEvent.click(getByRole('button', { name: /导入方案集/ }))
    expect(props.onImportSuite).toHaveBeenCalledTimes(1)
  })
})

describe('Header brand', () => {
  it('shows the last commit stamp next to the brand', () => {
    const { getByTitle } = renderHeader()

    expect(getByTitle('当前线上版本对应的推送时间').textContent).toMatch(/^\d{12}$/)
  })
})
