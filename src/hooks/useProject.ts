import { useCallback, useEffect, useRef, useState } from 'react'
import { alignVenue } from '../domain/venue'
import { isInside } from '../domain/tiles'
import { LegacyProjectError, parseProjectJson } from '../domain/export'
import { migrateLegacyProject, type LegacyProject } from '../domain/migration'
import { preloadedSnapshot, storageUsage, writeSnapshot } from '../domain/storage'
import {
  createDefaultProject,
  createId,
  type DesignProject,
  type FloorColor,
  type ProjectSettings,
  type Tile,
  type TileSizeCm,
} from '../types'

/** 早期版本的多项目键：仅用于首次升级时把数据搬进 IndexedDB */
const STORAGE_KEY = 'floor-canvas-projects-v1'
/** 早期的单项目键，首次升级时自动并入项目列表 */
const SINGLE_PROJECT_KEY = 'floor-canvas-project-v2'
const LEGACY_STORAGE_KEY = 'floor-canvas-project-v1'
/** 多标签页同步通道 */
const CHANNEL_NAME = 'puhui-design-projects'
const HISTORY_LIMIT = 80

type ProjectState = {
  projects: DesignProject[]
  activeId: string
  /** 撤销/重做只针对当前激活项目，切换方案时清空 */
  past: DesignProject[]
  future: DesignProject[]
}

type SaveState = 'saved' | 'saving' | 'error'

type LoadResult = {
  state: ProjectState
  legacyProject: LegacyProject | null
}

function activeOf(state: ProjectState): DesignProject {
  return state.projects.find((project) => project.id === state.activeId) ?? state.projects[0]
}

function singleProjectState(project: DesignProject): ProjectState {
  return { projects: [project], activeId: project.id, past: [], future: [] }
}

/** 逐个校验方案，损坏的条目跳过，避免一条坏数据导致整个列表打不开 */
function parseProjectList(raw: string): ProjectState | null {
  try {
    const parsed = JSON.parse(raw) as { activeId?: unknown; projects?: unknown }
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) return null
    const projects: DesignProject[] = []
    for (const item of parsed.projects) {
      try {
        projects.push(parseProjectJson(JSON.stringify(item)))
      } catch {
        // 跳过损坏的方案
      }
    }
    if (projects.length === 0) return null
    const activeId =
      typeof parsed.activeId === 'string' && projects.some((project) => project.id === parsed.activeId)
        ? parsed.activeId
        : projects[0].id
    return { projects, activeId, past: [], future: [] }
  } catch {
    return null
  }
}

function loadProjects(): LoadResult {
  // 1. IndexedDB（主存储，容量远大于 localStorage，由 main.tsx 在挂载前预读）
  const snapshot = preloadedSnapshot()
  if (snapshot) {
    const state = parseProjectList(
      JSON.stringify({ activeId: snapshot.activeId, projects: snapshot.projects }),
    )
    if (state) return { state, legacyProject: null }
  }

  // 2. 早期 localStorage 多项目数据：首次升级时搬进 IndexedDB
  const multiRaw = localStorage.getItem(STORAGE_KEY)
  if (multiRaw) {
    const state = parseProjectList(multiRaw)
    if (state) return { state, legacyProject: null }
  }

  // 3. 旧的单项目数据自动并入列表（成为第一个方案）
  const singleRaw = localStorage.getItem(SINGLE_PROJECT_KEY)
  if (singleRaw) {
    try {
      return { state: singleProjectState(parseProjectJson(singleRaw)), legacyProject: null }
    } catch {
      // 单项目数据损坏时继续尝试更早的 v1 数据
    }
  }

  // 3. 更早的 v1 混铺项目需要用户选择地板规格后再迁移
  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacyRaw) parseProjectJson(legacyRaw)
  } catch (error) {
    if (error instanceof LegacyProjectError) {
      return { state: singleProjectState(createDefaultProject()), legacyProject: error.project }
    }
  }

  return { state: singleProjectState(createDefaultProject()), legacyProject: null }
}

export function useProject() {
  const [initial] = useState(loadProjects)
  const [state, setState] = useState<ProjectState>(initial.state)
  const [legacyProject, setLegacyProject] = useState<LegacyProject | null>(initial.legacyProject)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  /** 本地存储接近配额上限，需要提示用户导出备份 */
  const [storageWarning, setStorageWarning] = useState(false)
  const channelRef = useRef<BroadcastChannel | null>(null)
  /** 数据来自其它标签页时跳过回写，避免两个标签页互相触发 */
  const skipPersistRef = useRef(false)

  const project = activeOf(state)

  const commit = useCallback((updater: (project: DesignProject) => DesignProject) => {
    setState((current) => {
      const present = activeOf(current)
      const next = updater(present)
      if (JSON.stringify(next) === JSON.stringify(present)) return current
      const updated = { ...next, updatedAt: new Date().toISOString() }
      // 导入的项目可能带来重复 id，冲突时重新生成，保证列表内 id 唯一
      const conflict = current.projects.some(
        (item) => item.id !== present.id && item.id === updated.id,
      )
      const finalProject = conflict ? { ...updated, id: createId('project') } : updated
      return {
        ...current,
        projects: current.projects.map((item) => (item.id === present.id ? finalProject : item)),
        activeId: finalProject.id,
        past: [...current.past, present].slice(-HISTORY_LIMIT),
        future: [],
      }
    })
  }, [])

  const setTiles = useCallback((tiles: Tile[]) => {
    commit((current) => ({ ...current, tiles }))
  }, [commit])

  const updateSettings = useCallback((patch: Partial<ProjectSettings>) => {
    commit((current) => {
      const merged = { ...current.settings, ...patch }
      // 场地尺寸始终按当前地板规格向下取整；切换规格时清空已有图案。
      const venue = alignVenue(merged.widthM, merged.lengthM, merged.tileSizeCm)
      const sizeChanged = patch.tileSizeCm !== undefined && patch.tileSizeCm !== current.settings.tileSizeCm
      return {
        ...current,
        settings: { ...merged, widthM: venue.widthM, lengthM: venue.lengthM },
        tiles: sizeChanged ? [] : current.tiles.filter((tile) => isInside(tile, venue)),
      }
    })
  }, [commit])

  const updateColor = useCallback((id: string, patch: Partial<FloorColor>) => {
    commit((current) => ({
      ...current,
      colors: current.colors.map((color) => (color.id === id ? { ...color, ...patch } : color)),
    }))
  }, [commit])

  const renameProject = useCallback((name: string) => {
    commit((current) => ({ ...current, name }))
  }, [commit])

  const replaceProject = useCallback((project: DesignProject) => {
    commit(() => project)
  }, [commit])

  const resetProject = useCallback(() => {
    commit(() => createDefaultProject('未命名方案'))
  }, [commit])

  /** 新建空白方案并切换过去 */
  const createProject = useCallback(() => {
    setState((current) => {
      const next = createDefaultProject(`方案 ${current.projects.length + 1}`)
      return {
        projects: [...current.projects, next],
        activeId: next.id,
        past: [],
        future: [],
      }
    })
  }, [])

  /** 复制当前方案（地板、颜色、场地图形、报价参数全部保留） */
  const duplicateProject = useCallback(() => {
    setState((current) => {
      const present = activeOf(current)
      const copy: DesignProject = {
        ...present,
        id: createId('project'),
        name: `${present.name} 副本`,
        updatedAt: new Date().toISOString(),
        tiles: present.tiles.map((tile) => ({ ...tile })),
        courts: present.courts.map((court) => ({
          ...court,
          id: createId('court'),
          transform: { ...court.transform },
        })),
      }
      return {
        projects: [...current.projects, copy],
        activeId: copy.id,
        past: [],
        future: [],
      }
    })
  }, [])

  /** 切换方案：撤销历史只属于单个方案，切换时清空 */
  const switchProject = useCallback((projectId: string) => {
    setState((current) => {
      if (!current.projects.some((item) => item.id === projectId)) return current
      return { ...current, activeId: projectId, past: [], future: [] }
    })
  }, [])

  /** 导入方案集：追加到列表并切到第一个导入的方案，id 冲突时重新生成 */
  const importProjects = useCallback((incoming: DesignProject[]) => {
    if (incoming.length === 0) return
    setState((current) => {
      const usedIds = new Set(current.projects.map((item) => item.id))
      const added = incoming.map((item) => {
        const next = usedIds.has(item.id) ? { ...item, id: createId('project') } : item
        usedIds.add(next.id)
        return next
      })
      return {
        projects: [...current.projects, ...added],
        activeId: added[0].id,
        past: [],
        future: [],
      }
    })
  }, [])

  const migrateProject = useCallback((tileSizeCm: TileSizeCm) => {
    if (!legacyProject) return
    const migrated = migrateLegacyProject(legacyProject, tileSizeCm)
    setState(singleProjectState(migrated))
    setLegacyProject(null)
  }, [legacyProject])

  const undo = useCallback(() => {
    setState((current) => {
      const previous = current.past.at(-1)
      if (!previous) return current
      return {
        ...current,
        projects: current.projects.map((item) => (item.id === current.activeId ? previous : item)),
        past: current.past.slice(0, -1),
        future: [activeOf(current), ...current.future].slice(0, HISTORY_LIMIT),
      }
    })
  }, [])

  const redo = useCallback(() => {
    setState((current) => {
      const next = current.future[0]
      if (!next) return current
      return {
        ...current,
        projects: current.projects.map((item) => (item.id === current.activeId ? next : item)),
        past: [...current.past, activeOf(current)].slice(-HISTORY_LIMIT),
        future: current.future.slice(1),
      }
    })
  }, [])

  // 多标签页同步：别的标签页保存后，这里直接采用它的版本，避免后写覆盖先写
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(CHANNEL_NAME)
    channelRef.current = channel
    channel.onmessage = (event: MessageEvent<{ activeId: string; projects: DesignProject[] }>) => {
      const incoming = event.data
      if (!incoming || !Array.isArray(incoming.projects) || incoming.projects.length === 0) return
      skipPersistRef.current = true
      setState({
        projects: incoming.projects,
        activeId: incoming.activeId,
        past: [],
        future: [],
      })
    }
    return () => {
      channel.close()
      channelRef.current = null
    }
  }, [])

  useEffect(() => {
    // 旧项目未确认迁移前不写盘，避免覆盖用户原有数据。
    if (legacyProject) return
    // 刚同步过来的数据不必再写回，否则两个标签页会来回触发
    if (skipPersistRef.current) {
      skipPersistRef.current = false
      return
    }
    setSaveState('saving')
    const timer = window.setTimeout(() => {
      writeSnapshot({
        activeId: state.activeId,
        projects: state.projects,
        savedAt: new Date().toISOString(),
      })
        .then(async () => {
          // 数据已经进 IndexedDB，清掉旧的 localStorage 键，避免下次又被当成新数据
          localStorage.removeItem(SINGLE_PROJECT_KEY)
          localStorage.removeItem(LEGACY_STORAGE_KEY)
          setSaveState('saved')
          channelRef.current?.postMessage({ activeId: state.activeId, projects: state.projects })
          const usage = await storageUsage()
          if (usage && usage.usage / usage.quota > 0.8) setStorageWarning(true)
        })
        .catch(() => setSaveState('error'))
    }, 400)
    return () => window.clearTimeout(timer)
  }, [state.projects, state.activeId, legacyProject])

  return {
    project,
    projects: state.projects,
    activeId: state.activeId,
    legacyProject,
    saveState,
    storageWarning,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    setTiles,
    updateSettings,
    updateColor,
    renameProject,
    replaceProject,
    resetProject,
    migrateProject,
    createProject,
    duplicateProject,
    switchProject,
    importProjects,
    undo,
    redo,
  }
}
