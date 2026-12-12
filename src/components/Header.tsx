import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image,
  Layers,
  LoaderCircle,
  Plus,
  Redo2,
  Undo2,
  Upload,
} from 'lucide-react'
import { buildStamp } from '../buildStamp'

type HeaderProps = {
  projectName: string
  projects: { id: string; name: string }[]
  activeProjectId: string
  saveState: 'saved' | 'saving' | 'error'
  canUndo: boolean
  canRedo: boolean
  onRename: (name: string) => void
  onSwitchProject: (projectId: string) => void
  onCreateProject: () => void
  onDuplicateProject: () => void
  onExportSuite: () => void
  onImportSuite: () => void
  onUndo: () => void
  onRedo: () => void
  onImport: () => void
  onExportProject: () => void
  onExportCsv: () => void
  onExportQuote: () => void
  onExportEffect: () => void
  onExportConstruction: () => void
}

export default function Header({
  projectName,
  projects,
  activeProjectId,
  saveState,
  canUndo,
  canRedo,
  onRename,
  onSwitchProject,
  onCreateProject,
  onDuplicateProject,
  onExportSuite,
  onImportSuite,
  onUndo,
  onRedo,
  onImport,
  onExportProject,
  onExportCsv,
  onExportQuote,
  onExportEffect,
  onExportConstruction,
}: HeaderProps) {
  const [draftName, setDraftName] = useState(projectName)

  useEffect(() => setDraftName(projectName), [projectName])

  const commitName = () => {
    const name = draftName.trim() || '未命名方案'
    setDraftName(name)
    if (name !== projectName) onRename(name)
  }

  const runExport = (action: () => void) => {
    action()
    const menu = document.querySelector<HTMLDetailsElement>('.export-menu')
    if (menu) menu.open = false
  }

  const closeSwitcher = () => {
    const menu = document.querySelector<HTMLDetailsElement>('.project-switcher')
    if (menu) menu.open = false
  }

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="brand-copy">
          <strong>铺绘</strong>
          <small title="当前线上版本对应的推送时间">{buildStamp()}</small>
        </div>
      </div>

      <div className="project-title">
        <input
          aria-label="项目名称"
          value={draftName}
          maxLength={60}
          onChange={(event) => setDraftName(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
        />
        <span className={`save-status ${saveState}`}>
          {saveState === 'saved' && <Check size={13} />}
          {saveState === 'saving' && <LoaderCircle size={13} className="spin" />}
          {saveState === 'error' && <AlertCircle size={13} />}
          {saveState === 'saved' ? '已自动保存' : saveState === 'saving' ? '保存中' : '保存失败，请导出'}
        </span>
      </div>

      <div className="header-actions">
        <details className="project-switcher">
          <summary className="secondary-button" aria-label="切换方案">
            <Layers size={16} />
            方案 {projects.length}
            <ChevronDown size={14} />
          </summary>
          <div className="project-popover">
            <div className="project-list">
              {projects.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={item.id === activeProjectId ? 'active' : ''}
                  aria-pressed={item.id === activeProjectId}
                  onClick={() => {
                    onSwitchProject(item.id)
                    closeSwitcher()
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
            <div className="project-actions">
              <button
                type="button"
                onClick={() => {
                  onCreateProject()
                  closeSwitcher()
                }}
              >
                <Plus size={15} />新建方案
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicateProject()
                  closeSwitcher()
                }}
              >
                <Copy size={15} />复制当前
              </button>
            </div>
            <div className="project-actions">
              <button
                type="button"
                onClick={() => {
                  onExportSuite()
                  closeSwitcher()
                }}
              >
                <Download size={15} />导出全部
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportSuite()
                  closeSwitcher()
                }}
              >
                <Upload size={15} />导入方案集
              </button>
            </div>
          </div>
        </details>
        <div className="history-actions">
          <button type="button" className="icon-button" onClick={onUndo} disabled={!canUndo} title="撤销 Ctrl+Z">
            <Undo2 size={18} />
          </button>
          <button type="button" className="icon-button" onClick={onRedo} disabled={!canRedo} title="重做 Ctrl+Shift+Z">
            <Redo2 size={18} />
          </button>
        </div>
        <button type="button" className="secondary-button import-button" onClick={onImport}>
          <Upload size={16} />
          导入
        </button>
        <details className="export-menu">
          <summary className="primary-button">
            <Download size={16} />
            导出方案
            <ChevronDown size={14} />
          </summary>
          <div className="export-popover">
            <button type="button" onClick={() => runExport(onExportProject)}>
              <FileJson size={17} />
              <span><strong>项目文件</strong><small>可继续编辑 · JSON</small></span>
            </button>
            <button type="button" onClick={() => runExport(onExportCsv)}>
              <FileSpreadsheet size={17} />
              <span><strong>用料表</strong><small>分颜色 · CSV</small></span>
            </button>
            <button type="button" onClick={() => runExport(onExportQuote)}>
              <FileText size={17} />
              <span><strong>报价单</strong><small>可打印 · HTML</small></span>
            </button>
            <button type="button" onClick={() => runExport(onExportEffect)}>
              <Image size={17} />
              <span><strong>效果图</strong><small>客户预览 · PNG</small></span>
            </button>
            <button type="button" onClick={() => runExport(onExportConstruction)}>
              <Layers size={17} />
              <span><strong>施工图</strong><small>编号排版 · PNG</small></span>
            </button>
          </div>
        </details>
      </div>
    </header>
  )
}
