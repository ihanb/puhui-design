import { useEffect, useRef, useState } from 'react'
import { Image, LayoutTemplate, LoaderCircle, Trophy, Upload, X } from 'lucide-react'
import { getVenueLayout } from '../domain/venue'
import { colorGridToTiles, imageToColorGrid, loadImageFile } from '../domain/image'
import { createCourtOverlay, SPORT_COURTS, type SportCourtId } from '../domain/sportCourts'
import { generateTemplate, TEMPLATE_OPTIONS, type TemplateId } from '../domain/templates'
import type { CourtOverlay, DesignProject, Tile } from '../types'

type ImportDialogProps = {
  project: DesignProject
  onClose: () => void
  onApplyTiles: (tiles: Tile[]) => void
  /** 运动场地图形只插入场地线覆盖层，不改场地尺寸与地板 */
  onApplyCourt: (court: CourtOverlay) => void
}

export default function ImportDialog({
  project,
  onClose,
  onApplyTiles,
  onApplyCourt,
}: ImportDialogProps) {
  const [tab, setTab] = useState<'image' | 'template' | 'court'>('image')
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const applyImage = async () => {
    if (!file) {
      setError('请先选择一张图片')
      return
    }
    setLoading(true)
    setError('')
    try {
      const image = await loadImageFile(file)
      // 一个采样像素对应一块地板，采样尺寸严格等于当前场地的完整行列数。
      const layout = getVenueLayout(project.settings)
      const colorGrid = imageToColorGrid(image, layout.cols, layout.rows, project.colors)
      const tiles = colorGridToTiles(colorGrid, project.colors)
      onApplyTiles(tiles)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '图片转换失败')
    } finally {
      setLoading(false)
    }
  }

  const applyTemplate = (templateId: TemplateId) => {
    if (
      project.tiles.length > 0 &&
      !window.confirm(`套用模板会替换当前 ${project.tiles.length} 块地板，确定继续吗？`)
    ) {
      return
    }
    onApplyTiles(generateTemplate(templateId, project))
    onClose()
  }

  const colorHex = (colorId: string) =>
    project.colors.find((color) => color.id === colorId)?.hex ?? '#94A3B8'

  const applyCourt = (courtId: SportCourtId) => {
    // 只插入场地线图形：不改场地尺寸、不动地板；多个图形自动依次错开
    if (project.courts.length >= 6) {
      window.alert('一个项目最多插入 6 个场地图形')
      return
    }
    onApplyCourt(createCourtOverlay(courtId, project.settings, project.courts.length))
    onClose()
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="import-dialog" role="dialog" aria-modal="true" aria-labelledby="import-dialog-title">
        <div className="dialog-header">
          <div>
            <h2 id="import-dialog-title">添加图案</h2>
            <p>上传图片像素化，或直接套用内置模板。</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>
        <div className="dialog-tabs">
          <button type="button" className={tab === 'image' ? 'active' : ''} onClick={() => setTab('image')}>
            <Image size={17} />图片像素化
          </button>
          <button type="button" className={tab === 'template' ? 'active' : ''} onClick={() => setTab('template')}>
            <LayoutTemplate size={17} />图案模板
          </button>
          <button type="button" className={tab === 'court' ? 'active' : ''} onClick={() => setTab('court')}>
            <Trophy size={17} />运动场地
          </button>
        </div>

        {tab === 'image' ? (
          <div className="dialog-body image-import-body">
            <button type="button" className="upload-zone" onClick={() => inputRef.current?.click()}>
              <span className="upload-icon"><Upload size={24} /></span>
              <strong>{file ? file.name : '点击选择 Logo 或参考图片'}</strong>
              <span>PNG、JPG、WebP · 最大 20MB</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                setError('')
              }}
            />
            <div className="import-note">
              图片会按当前场地 {getVenueLayout(project.settings).cols} × {getVenueLayout(project.settings).rows} 块地板采样，一个像素对应一块地板，并匹配到现有 {project.colors.length} 色色卡。
            </div>
            {error && <div className="form-error">{error}</div>}
            <div className="dialog-footer">
              <span>应用后会替换当前图案，可撤销。</span>
              <button type="button" className="primary-button" onClick={applyImage} disabled={loading}>
                {loading ? <LoaderCircle size={16} className="spin" /> : <Image size={16} />}
                {loading ? '正在转换' : '转换并应用'}
              </button>
            </div>
          </div>
        ) : tab === 'template' ? (
          <div className="dialog-body template-body">
            <div className="template-grid">
              {TEMPLATE_OPTIONS.map((template) => (
                <button type="button" key={template.id} className="template-card" onClick={() => applyTemplate(template.id)}>
                  <span className={`template-preview ${template.id}`} aria-hidden="true">
                    {Array.from({ length: 24 }, (_, index) => <i key={index} />)}
                  </span>
                  <strong>{template.name}</strong>
                  <small>{template.description}</small>
                </button>
              ))}
            </div>
            <div className="import-note">模板会根据当前场地尺寸重新生成，应用后可继续手动修改。</div>
          </div>
        ) : (
          <div className="dialog-body template-body">
            <div className="template-grid">
              {SPORT_COURTS.map((court) => (
                <button
                  type="button"
                  key={court.id}
                  className="template-card court-card"
                  onClick={() => applyCourt(court.id)}
                >
                  <span
                    className="court-preview"
                    aria-hidden="true"
                    style={{ background: colorHex(court.baseColorId) }}
                  />
                  <strong>{court.name}</strong>
                  <small>{court.description}</small>
                  <small className="court-size">
                    真实尺寸 {court.widthM} × {court.lengthM} m · 不随场地放大
                  </small>
                </button>
              ))}
            </div>
            <div className="import-note">
              插入只添加场地线图形：场地尺寸和已有地板都不变，图形按真实标准尺寸居中放置，可用「场地线」工具拖动或旋转缩放。
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
