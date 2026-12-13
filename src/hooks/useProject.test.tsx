import { act, renderHook, waitFor } from '@testing-library/react'
import { bootstrapStorage, clearSnapshot, readSnapshot, writeSnapshot } from '../domain/storage'
import { createDefaultProject, type Tile } from '../types'
import { useProject } from './useProject'

const storageKey = 'floor-canvas-projects-v1'
const legacyStorageKey = 'floor-canvas-project-v1'
const sampleTile: Tile = { id: 'tile-1', col: 0, row: 0, colorId: 'green' }

describe('useProject', () => {
  beforeEach(async () => {
    localStorage.clear()
    await clearSnapshot()
    // 清掉预读缓存，避免上一个用例的磁盘数据影响下一个
    await bootstrapStorage()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('supports undo and redo for tile changes', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    expect(result.current.project.tiles).toHaveLength(1)
    act(() => result.current.undo())
    expect(result.current.project.tiles).toHaveLength(0)
    act(() => result.current.redo())
    expect(result.current.project.tiles).toHaveLength(1)
  })

  it('updates color metadata and supports undo', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.updateColor('green', { name: '森林绿', hex: '#123456' }))
    expect(result.current.project.colors[0]).toMatchObject({ name: '森林绿', hex: '#123456' })
    act(() => result.current.undo())
    expect(result.current.project.colors[0]).toMatchObject({ name: '草绿', hex: '#34D399' })
  })

  it('persists projects into IndexedDB after a short debounce', async () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    expect(result.current.saveState).toBe('saving')

    await waitFor(() => expect(result.current.saveState).toBe('saved'))
    const snapshot = await readSnapshot()
    expect(snapshot?.projects[0].tiles.map((tile) => tile.id)).toEqual(['tile-1'])
    expect(localStorage.getItem(storageKey)).toBeNull()
  })

  it('restores projects saved in IndexedDB on first render', async () => {
    const saved = createDefaultProject('磁盘方案')
    await writeSnapshot({
      activeId: saved.id,
      projects: [saved],
      savedAt: new Date().toISOString(),
    })
    await bootstrapStorage()

    const { result } = renderHook(() => useProject())
    expect(result.current.project.name).toBe('磁盘方案')
  })

  it('restores every saved project and the active one on first render', () => {
    const first = createDefaultProject('已保存方案')
    const second = createDefaultProject('第二个方案')
    localStorage.setItem(
      storageKey,
      JSON.stringify({ activeId: second.id, projects: [first, second] }),
    )
    const { result } = renderHook(() => useProject())
    expect(result.current.projects).toHaveLength(2)
    expect(result.current.project.name).toBe('第二个方案')
  })

  it('merges the previous single project key into the project list', () => {
    localStorage.setItem('floor-canvas-project-v2', JSON.stringify(createDefaultProject('旧单项目')))
    const { result } = renderHook(() => useProject())
    expect(result.current.projects).toHaveLength(1)
    expect(result.current.project.name).toBe('旧单项目')
  })

  it('creates, duplicates and switches between projects independently', () => {
    const { result } = renderHook(() => useProject())

    act(() => result.current.setTiles([sampleTile]))
    act(() => result.current.createProject())
    expect(result.current.projects).toHaveLength(2)
    expect(result.current.project.tiles).toHaveLength(0)
    expect(result.current.project.name).toBe('方案 2')

    // 新方案里铺不同的地板，不影响第一个方案
    act(() => result.current.setTiles([{ id: 'tile-2', col: 1, row: 1, colorId: 'blue' }]))
    act(() => result.current.switchProject(result.current.projects[0].id))
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])

    act(() => result.current.duplicateProject())
    expect(result.current.projects).toHaveLength(3)
    expect(result.current.project.name).toBe('幼儿园活动场方案 副本')
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])
  })

  it('clears undo history when switching projects', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    expect(result.current.canUndo).toBe(true)

    act(() => result.current.createProject())
    expect(result.current.canUndo).toBe(false)
  })

  it('appends imported projects and activates the first one', () => {
    const { result } = renderHook(() => useProject())
    const incoming = [createDefaultProject('导入方案一'), createDefaultProject('导入方案二')]

    act(() => result.current.importProjects(incoming))
    expect(result.current.projects.map((project) => project.name)).toEqual([
      '幼儿园活动场方案',
      '导入方案一',
      '导入方案二',
    ])
    expect(result.current.project.name).toBe('导入方案一')
    expect(result.current.canUndo).toBe(false)
  })

  it('regenerates ids that collide with existing projects', () => {
    const { result } = renderHook(() => useProject())
    const existing = result.current.project
    const incoming = { ...createDefaultProject('同名 id 方案'), id: existing.id }

    act(() => result.current.importProjects([incoming]))
    const ids = result.current.projects.map((project) => project.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(result.current.project.name).toBe('同名 id 方案')
    expect(result.current.project.id).not.toBe(existing.id)
  })

  it('aligns resized venues and removes out-of-bounds tiles', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([
      sampleTile,
      { id: 'edge', col: 47, row: 31, colorId: 'blue' },
    ]))
    act(() => result.current.updateSettings({ widthM: 1 }))
    expect(result.current.project.settings.widthM).toBe(1)
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])
  })

  it('keeps existing tiles when the venue is enlarged', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    act(() => result.current.updateSettings({ widthM: 15, lengthM: 10 }))
    expect(result.current.project.tiles.map((tile) => tile.id)).toEqual(['tile-1'])
    expect(result.current.project.settings).toMatchObject({ widthM: 15, lengthM: 10 })
  })

  it('clears tiles when the project tile size changes', () => {
    const { result } = renderHook(() => useProject())
    act(() => result.current.setTiles([sampleTile]))
    act(() => result.current.updateSettings({ tileSizeCm: 50 }))
    expect(result.current.project.settings.tileSizeCm).toBe(50)
    expect(result.current.project.tiles).toEqual([])
  })

  it('pauses autosave for legacy data and migrates only after confirmation', async () => {
    const legacy = {
      ...createDefaultProject('旧方案'),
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
    }
    localStorage.setItem(legacyStorageKey, JSON.stringify(legacy))
    const { result } = renderHook(() => useProject())
    expect(result.current.legacyProject?.name).toBe('旧方案')

    // 等一个防抖周期，确认没有把空方案写进 IndexedDB
    await new Promise((resolve) => window.setTimeout(resolve, 600))
    expect(await readSnapshot()).toBeNull()
    expect(localStorage.getItem(legacyStorageKey)).not.toBeNull()

    act(() => result.current.migrateProject(50))
    await waitFor(async () => expect(await readSnapshot()).not.toBeNull())
    expect(result.current.legacyProject).toBeNull()
    expect(result.current.project.version).toBe(2)
    expect(result.current.project.settings.tileSizeCm).toBe(50)
    expect(localStorage.getItem(legacyStorageKey)).toBeNull()
    const snapshot = await readSnapshot()
    expect(snapshot?.projects[0].settings.tileSizeCm).toBe(50)
  })
})
