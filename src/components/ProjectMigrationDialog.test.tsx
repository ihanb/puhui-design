import { fireEvent, render, screen } from '@testing-library/react'
import ProjectMigrationDialog from './ProjectMigrationDialog'

describe('ProjectMigrationDialog', () => {
  it('requires an explicit tile size and confirmation', () => {
    const onConfirm = vi.fn()
    render(<ProjectMigrationDialog projectName="旧方案" onConfirm={onConfirm} />)
    fireEvent.change(screen.getByLabelText('迁移地板规格'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: '迁移并打开' }))
    expect(onConfirm).toHaveBeenCalledWith(50)
    expect(screen.getByText(/旧图案会清空/)).toBeTruthy()
  })

  it('allows cancelling an imported legacy project', () => {
    const onCancel = vi.fn()
    render(<ProjectMigrationDialog projectName="旧方案" onConfirm={vi.fn()} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
