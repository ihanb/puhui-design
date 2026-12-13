import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, MousePointer2, X } from 'lucide-react'
import CanvasBoard from './components/CanvasBoard'
import Header from './components/Header'
import ImportDialog from './components/ImportDialog'
import PalettePanel from './components/PalettePanel'
import ProjectMigrationDialog from './components/ProjectMigrationDialog'
import SettingsPanel from './components/SettingsPanel'
import StatsPanel from './components/StatsPanel'
import ToolRail from './components/ToolRail'
import { calculateStats } from './domain/stats'
import {
  exportMaterialCsv,
  exportPng,
  exportProjectCollectionJson,
  exportProjectJson,
  exportQuoteHtml,
  LegacyProjectError,
  parseProjectCollectionJson,
  parseProjectJson,
} from './domain/export'
import { migrateLegacyProject, type LegacyProject } from './domain/migration'
import { useProject } from './hooks/useProject'
import { createId } from './types'
import type { CourtOverlay, CourtTransform, DesignProject, TileSizeCm, Tool } from './types'
import { getVenueLayout } from './domain/venue'

const toolLabels: Record<Tool, string> = {
  brush: '画笔铺装',
  rect: '矩形铺装',
  eraser: '擦除地板',
  select: '框选编辑',
  fill: '填充空白',
  court: '调整场地线',
  pan: '平移画布',
}

/** 上一次导出方案集的时间，用于提醒定期备份 */
const EXPORT_MARK_KEY = 'puhui-design:last-export'
const EXPORT_REMIND_DAYS = 7

export default function App() {
  const {
    project,
    projects,
    activeId,
    legacyProject,
    saveState,
    storageWarning,
    canUndo,
    canRedo,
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
  } = useProject()
  const [tool, setTool] = useState<Tool>('brush')
  const [selectedColorId, setSelectedColorId] = useState(project.colors[0].id)
  const [importOpen, setImportOpen] = useState(false)
  /** 当前选中的场地图形，画布点选与右侧列表共用 */
  const [selectedCourtId, setSelectedCourtId] = useState<string | null>(null)
  const [pendingLegacyProject, setPendingLegacyProject] = useState<LegacyProject | null>(null)
  const [toast, setToast] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)
  /** 方案集（全部方案）导入用的隐藏文件输入 */
  const suiteInputRef = useRef<HTMLInputElement>(null)
  const stats = useMemo(() => calculateStats(project), [project])

  const notify = useCallback((message: string) => setToast(message), [])

  // 旧项目未迁移前禁止导出和快捷键操作，避免把空图案写回文件。
  const migrationPending = Boolean(legacyProject || pendingLegacyProject)
  const canExport = useCallback(() => {
    if (migrationPending) {
      notify('请先完成旧项目迁移')
      return false
    }
    return true
  }, [migrationPending, notify])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  // 存储接近配额上限时提醒导出，每个会话只提示一次
  const warnedRef = useRef(false)
  useEffect(() => {
    if (!storageWarning || warnedRef.current) return
    warnedRef.current = true
    notify('本地存储接近上限，建议「导出全部」备份方案')
  }, [storageWarning, notify])

  // 距离上次导出备份超过 7 天时提醒一次
  useEffect(() => {
    const mark = localStorage.getItem(EXPORT_MARK_KEY)
    if (!mark) return
    const days = (Date.now() - new Date(mark).getTime()) / 86_400_000
    if (Number.isFinite(days) && days >= EXPORT_REMIND_DAYS) {
      notify(`已 ${Math.floor(days)} 天没有导出备份，建议「导出全部」保存到本地`)
    }
  }, [notify])

  useEffect(() => {
    if (!project.colors.some((color) => color.id === selectedColorId)) {
      setSelectedColorId(project.colors[0].id)
    }
  }, [project.colors, selectedColorId])

  // 场地图形被删除或项目被替换后，清理失效的选中项
  useEffect(() => {
    if (selectedCourtId && !project.courts.some((court) => court.id === selectedCourtId)) {
      setSelectedCourtId(null)
    }
  }, [project.courts, selectedCourtId])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return
      if (migrationPending) {
        notify('请先完成旧项目迁移')
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        exportProjectJson(project)
        notify('项目文件已导出')
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'b') setTool('brush')
      if (key === 'r') setTool('rect')
      if (key === 'e') setTool('eraser')
      if (key === 'v') setTool('select')
      if (key === 'f') setTool('fill')
      if (key === 't') setTool('court')
      if (key === 'h') setTool('pan')
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [migrationPending, notify, project, redo, undo])

  const handleTileSizeChange = (tileSizeCm: TileSizeCm) => {
    if (tileSizeCm === project.settings.tileSizeCm) return
    if (
      project.tiles.length > 0 &&
      !window.confirm(`切换为 ${tileSizeCm}cm 地板会清空当前 ${project.tiles.length} 块图案，并重新计算场地。确定继续吗？`)
    ) {
      return
    }
    updateSettings({ tileSizeCm })
    notify(`已切换为 ${tileSizeCm}cm 地板`)
  }

  // 运动场地图形只插入覆盖层：不改场地尺寸，也不动地板；支持同时存在多个不同场地
  const handleApplyCourt = (court: CourtOverlay) => {
    // 插入后强制打开场地线显示，避免用户之前关掉开关导致「插入后什么都看不到」
    replaceProject({
      ...project,
      courts: [...project.courts, court],
      settings: { ...project.settings, showCourtLines: true },
    })
    setSelectedCourtId(court.id)
    // 插入后自动切到「场地线」工具，像 Excel 图形一样可以立刻拖动
    setTool('court')
    notify('场地线已插入（按真实标准尺寸显示），可直接拖动')
  }

  const handleCommitCourts = (courts: CourtOverlay[]) => {
    replaceProject({ ...project, courts })
  }

  const handleCourtChange = (patch: {
    transform?: Partial<CourtTransform>
    lineColor?: string
    lineWidthCm?: number
  }) => {
    if (!selectedCourtId) return
    replaceProject({
      ...project,
      courts: project.courts.map((court) =>
        court.id === selectedCourtId
          ? {
              ...court,
              ...(patch.lineColor ? { lineColor: patch.lineColor } : {}),
              ...(patch.lineWidthCm !== undefined ? { lineWidthCm: patch.lineWidthCm } : {}),
              transform: { ...court.transform, ...(patch.transform ?? {}) },
            }
          : court,
      ),
    })
  }

  const handleResetCourt = () => {
    if (!selectedCourtId) return
    const layout = getVenueLayout(project.settings)
    replaceProject({
      ...project,
      courts: project.courts.map((court) =>
        court.id === selectedCourtId
          ? {
              ...court,
              transform: {
                centerXM: layout.widthM / 2,
                centerYM: layout.lengthM / 2,
                scale: 1,
                rotationDeg: 0,
              },
            }
          : court,
      ),
    })
    notify('场地线已复位到场地中心')
  }

  const handleDuplicateCourt = () => {
    if (!selectedCourtId) return
    const source = project.courts.find((court) => court.id === selectedCourtId)
    if (!source) return
    if (project.courts.length >= 6) {
      notify('一个项目最多 6 个场地图形')
      return
    }
    const layout = getVenueLayout(project.settings)
    // 复制保留类型、颜色、粗细、旋转与缩放，位置偏移 1m 便于区分
    const copy: CourtOverlay = {
      ...source,
      id: createId('court'),
      transform: {
        ...source.transform,
        centerXM: Math.min(layout.widthM, source.transform.centerXM + 1),
        centerYM: Math.min(layout.lengthM, source.transform.centerYM + 1),
      },
    }
    replaceProject({ ...project, courts: [...project.courts, copy] })
    setSelectedCourtId(copy.id)
    notify('已复制场地图形')
  }

  const handleToggleLockCourt = () => {
    if (!selectedCourtId) return
    const source = project.courts.find((court) => court.id === selectedCourtId)
    if (!source) return
    replaceProject({
      ...project,
      courts: project.courts.map((court) =>
        court.id === selectedCourtId ? { ...court, locked: !court.locked } : court,
      ),
    })
    notify(source.locked ? '场地图形已解锁' : '场地图形已锁定，不能拖动或旋转')
  }

  const handleRemoveCourt = () => {
    if (!selectedCourtId) return
    handleRemoveCourtById(selectedCourtId)
  }

  const handleRemoveCourtById = (courtId: string) => {
    const target = project.courts.find((court) => court.id === courtId)
    if (!target) return
    replaceProject({
      ...project,
      courts: project.courts.filter((court) => court.id !== courtId),
    })
    if (selectedCourtId === courtId) setSelectedCourtId(null)
    notify('场地图形已删除，地板保留')
  }

  // 点色卡：常规情况下切换画笔颜色；
  // 当选中了场地图形且当前是「场地线」工具时，直接把该颜色应用到场地线
  const handleColorPick = (colorId: string) => {
    setSelectedColorId(colorId)
    if (tool !== 'court' || !selectedCourtId) return
    const color = project.colors.find((item) => item.id === colorId)
    if (!color) return
    handleCourtChange({ lineColor: color.hex.toUpperCase() })
    notify(`场地线颜色已改为 ${color.name}`)
  }

  const handleClear = () => {
    if (project.tiles.length === 0) return
    if (window.confirm('确定清空当前图案吗？此操作可以撤销。')) {
      setTiles([])
      notify('图案已清空')
    }
  }

  const handleReset = () => {
    if (window.confirm('确定恢复默认方案吗？当前场地、图案和报价参数会被重置。')) {
      resetProject()
      notify('已恢复默认方案')
    }
  }

  const handleProjectImport = async (file: File | undefined) => {
    if (!file) return
    try {
      const imported = parseProjectJson(await file.text())
      replaceProject(imported)
      notify('项目导入成功')
    } catch (reason) {
      // 导入 v1 项目时不直接写入，先弹窗让用户选择迁移后的地板规格。
      if (reason instanceof LegacyProjectError) {
        setPendingLegacyProject(reason.project)
      } else {
        notify(reason instanceof Error ? reason.message : '项目导入失败')
      }
    } finally {
      if (importInputRef.current) importInputRef.current.value = ''
    }
  }

  const handleExportSuite = () => {
    if (!canExport()) return
    exportProjectCollectionJson(projects)
    localStorage.setItem(EXPORT_MARK_KEY, new Date().toISOString())
    notify(`已导出 ${projects.length} 个方案`)
  }

  const handleSuiteImport = async (file: File | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      let imported: DesignProject[]
      try {
        imported = parseProjectCollectionJson(text)
      } catch {
        // 也允许直接选单个方案文件，导入后追加到列表
        imported = [parseProjectJson(text)]
      }
      importProjects(imported)
      notify(`已导入 ${imported.length} 个方案`)
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : '方案导入失败')
    } finally {
      if (suiteInputRef.current) suiteInputRef.current.value = ''
    }
  }

  const handleExportPng = async (mode: 'effect' | 'construction') => {    if (!canExport()) return
    try {
      await exportPng(project, mode)
      notify(mode === 'effect' ? '效果图已导出' : '施工图已导出')
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : '图片导出失败')
    }
  }

  return (
    <div className="app-shell">
      <Header
        projectName={project.name}
        projects={projects.map((item) => ({ id: item.id, name: item.name }))}
        activeProjectId={activeId}
        saveState={saveState}
        canUndo={canUndo}
        canRedo={canRedo}
        onRename={renameProject}
        onSwitchProject={switchProject}
        onCreateProject={createProject}
        onDuplicateProject={duplicateProject}
        onExportSuite={handleExportSuite}
        onImportSuite={() => suiteInputRef.current?.click()}
        onUndo={undo}
        onRedo={redo}
        onImport={() => importInputRef.current?.click()}
        onExportProject={() => {
          if (!canExport()) return
          exportProjectJson(project)
          notify('项目文件已导出')
        }}
        onExportCsv={() => {
          if (!canExport()) return
          exportMaterialCsv(project)
          notify('用料表已导出')
        }}
        onExportQuote={() => {
          if (!canExport()) return
          exportQuoteHtml(project)
          notify('报价单已导出')
        }}
        onExportEffect={() => void handleExportPng('effect')}
        onExportConstruction={() => void handleExportPng('construction')}
      />

      <div className="workspace">
        <aside className="left-panel">
          <ToolRail tool={tool} onToolChange={setTool} />
          <PalettePanel
            project={project}
            selectedColorId={selectedColorId}
            onColorChange={handleColorPick}
            onColorUpdate={updateColor}
            onOpenImport={() => setImportOpen(true)}
            onClear={handleClear}
          />
        </aside>

        <main className="canvas-area">
          <CanvasBoard
            project={project}
            tool={tool}
            colorId={selectedColorId}
            onTilesCommit={setTiles}
            onCourtsCommit={handleCommitCourts}
            selectedCourtId={selectedCourtId}
            onSelectCourt={setSelectedCourtId}
          />
          <div className="canvas-statusbar">
            <span><MousePointer2 size={14} />{toolLabels[tool]}</span>
            <span>已铺 {stats.coveredAreaSqm.toFixed(2)} ㎡</span>
            <span>{stats.totalTiles} 块地板</span>
            <span className="statusbar-tip">快捷键 B / R / E / V / F / H</span>
          </div>
        </main>

        <aside className="right-panel">
          <SettingsPanel
            settings={project.settings}
            tileCount={project.tiles.length}
            courts={project.courts}
            selectedCourtId={selectedCourtId}
            onSelectCourt={setSelectedCourtId}
            onChange={updateSettings}
            onTileSizeChange={handleTileSizeChange}
            onCourtChange={handleCourtChange}
            onResetCourt={handleResetCourt}
            onRemoveCourt={handleRemoveCourt}
            onRemoveCourtById={handleRemoveCourtById}
            onDuplicateCourt={handleDuplicateCourt}
            onToggleLockCourt={handleToggleLockCourt}
            onReset={handleReset}
          />
          <StatsPanel stats={stats} />
        </aside>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,.floor.json,application/json"
        hidden
        onChange={(event) => void handleProjectImport(event.target.files?.[0])}
      />

      <input
        ref={suiteInputRef}
        type="file"
        accept=".json,.suite.json,application/json"
        hidden
        onChange={(event) => void handleSuiteImport(event.target.files?.[0])}
      />

      {importOpen && (
        <ImportDialog
          project={project}
          onClose={() => setImportOpen(false)}
          onApplyTiles={setTiles}
          onApplyCourt={handleApplyCourt}
        />
      )}

      {legacyProject && (
        <ProjectMigrationDialog
          projectName={legacyProject.name}
          onConfirm={(size) => {
            migrateProject(size)
            notify('旧项目迁移成功')
          }}
        />
      )}

      {pendingLegacyProject && (
        <ProjectMigrationDialog
          projectName={pendingLegacyProject.name}
          onCancel={() => setPendingLegacyProject(null)}
          onConfirm={(size) => {
            replaceProject(migrateLegacyProject(pendingLegacyProject, size))
            setPendingLegacyProject(null)
            notify('旧项目迁移成功')
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} aria-label="关闭提示"><X size={15} /></button>
        </div>
      )}
    </div>
  )
}
