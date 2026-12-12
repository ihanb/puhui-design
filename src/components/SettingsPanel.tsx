import { useEffect, useState } from 'react'
import { Copy, Grid3X3, Lock, RotateCcw, RotateCw, Ruler, Trash2, Trophy, Unlock, X } from 'lucide-react'
import { getSportCourt } from '../domain/sportCourts'
import { getVenueLayout } from '../domain/venue'
import {
  TILE_SIZE_OPTIONS,
  type CourtOverlay,
  type CourtTransform,
  type ProjectSettings,
  type TileSizeCm,
} from '../types'

type SettingsPanelProps = {
  settings: ProjectSettings
  tileCount: number
  /** 项目里的全部场地图形，可以同时存在多个不同项目 */
  courts: CourtOverlay[]
  selectedCourtId: string | null
  onSelectCourt: (courtId: string) => void
  onChange: (patch: Partial<ProjectSettings>) => void
  onTileSizeChange: (size: TileSizeCm) => void
  /** 修改选中场地图形的样式与变换 */
  onCourtChange: (patch: {
    transform?: Partial<CourtTransform>
    lineColor?: string
    lineWidthCm?: number
  }) => void
  onResetCourt: () => void
  onRemoveCourt: () => void
  /** 按 id 删除指定图形，列表里每项都有删除按钮 */
  onRemoveCourtById: (courtId: string) => void
  /** 复制选中图形 */
  onDuplicateCourt: () => void
  /** 锁定/解锁选中图形 */
  onToggleLockCourt: () => void
  onReset: () => void
}

const presets = [
  { name: '12 × 8', widthM: 12, lengthM: 8 },
  { name: '20 × 10', widthM: 20, lengthM: 10 },
  { name: '28 × 15', widthM: 28, lengthM: 15 },
]

const normalizeAngle = (value: number) => ((value % 360) + 360) % 360

export default function SettingsPanel({
  settings,
  tileCount,
  courts,
  selectedCourtId,
  onSelectCourt,
  onChange,
  onTileSizeChange,
  onCourtChange,
  onResetCourt,
  onRemoveCourt,
  onRemoveCourtById,
  onDuplicateCourt,
  onToggleLockCourt,
  onReset,
}: SettingsPanelProps) {
  const layout = getVenueLayout(settings)
  const selectedCourt = courts.find((court) => court.id === selectedCourtId) ?? null
  const [angleDraft, setAngleDraft] = useState(() => Math.round(selectedCourt?.transform.rotationDeg ?? 0))
  const [scaleDraft, setScaleDraft] = useState(() => Math.round((selectedCourt?.transform.scale ?? 1) * 100))
  const [widthDraft, setWidthDraft] = useState(() => selectedCourt?.lineWidthCm ?? 5)

  // 画布拖动、切换选中或复位后同步面板上的角度、缩放与线宽显示
  useEffect(() => {
    if (!selectedCourt) return
    setAngleDraft(Math.round(selectedCourt.transform.rotationDeg))
    setScaleDraft(Math.round(selectedCourt.transform.scale * 100))
    setWidthDraft(selectedCourt.lineWidthCm)
  }, [
    selectedCourt?.id,
    selectedCourt?.transform.rotationDeg,
    selectedCourt?.transform.scale,
    selectedCourt?.lineWidthCm,
  ])

  // 尺寸输入只在失焦或回车时提交，交给上层按地板规格向下取整。
  const commitDimension = (key: 'widthM' | 'lengthM', value: string) => {
    const next = Number(value)
    if (Number.isFinite(next)) onChange({ [key]: next })
  }

  const rotateBy = (delta: number) => {
    if (!selectedCourt) return
    onCourtChange({
      transform: { rotationDeg: normalizeAngle(selectedCourt.transform.rotationDeg + delta) },
    })
  }

  const commitAngle = (value: string) => {
    const next = Number(value)
    if (!Number.isFinite(next) || !selectedCourt) return
    onCourtChange({ transform: { rotationDeg: normalizeAngle(next) } })
  }

  const commitScale = (value: number) => {
    if (!selectedCourt) return
    onCourtChange({ transform: { scale: Math.min(4, Math.max(0.25, value / 100)) } })
  }

  const commitWidth = (value: number) => {
    if (!selectedCourt) return
    onCourtChange({ lineWidthCm: Math.min(20, Math.max(1, value)) })
  }

  return (
    <section className="panel-section settings-section">
      <div className="section-heading">
        <h2><Ruler size={16} />场地设置</h2>
        <span>矩形场地</span>
      </div>
      <div className="preset-row">
        {presets.map((preset) => (
          <button
            type="button"
            key={preset.name}
            className={settings.widthM === preset.widthM && settings.lengthM === preset.lengthM ? 'active' : ''}
            onClick={() => onChange({ widthM: preset.widthM, lengthM: preset.lengthM })}
          >
            {preset.name} m
          </button>
        ))}
      </div>
      <div className="field-row">
        <label className="field-label">
          <span>场地宽度</span>
          <div className="input-with-suffix">
            <input
              key={`width-${settings.widthM}-${settings.tileSizeCm}`}
              type="number"
              min="1"
              max="100"
              step="0.25"
              defaultValue={settings.widthM}
              onBlur={(event) => commitDimension('widthM', event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <span>m</span>
          </div>
        </label>
        <label className="field-label">
          <span>场地长度</span>
          <div className="input-with-suffix">
            <input
              key={`length-${settings.lengthM}-${settings.tileSizeCm}`}
              type="number"
              min="1"
              max="100"
              step="0.25"
              defaultValue={settings.lengthM}
              onBlur={(event) => commitDimension('lengthM', event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <span>m</span>
          </div>
        </label>
      </div>
      <label className="field-label">
        <span>地板规格</span>
        <select
          aria-label="地板规格"
          value={settings.tileSizeCm}
          onChange={(event) => onTileSizeChange(Number(event.target.value) as TileSizeCm)}
        >
          {TILE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size} × {size} cm</option>)}
        </select>
      </label>
      <div className="venue-summary" role="status">
        已按 {settings.tileSizeCm}cm 地板取整为 {layout.widthM} × {layout.lengthM} m · {layout.cols} 列 × {layout.rows} 行，共 {layout.cols * layout.rows} 块
      </div>

      <div className="section-heading tile-line-heading">
        <h2><Grid3X3 size={16} />地板分隔线</h2>
      </div>
      <div className="toggle-row">
        <span>显示地板分隔线</span>
        <button
          type="button"
          role="switch"
          aria-label="显示地板分隔线"
          aria-checked={settings.showTileLines}
          className={`toggle ${settings.showTileLines ? 'active' : ''}`}
          onClick={() => onChange({ showTileLines: !settings.showTileLines })}
        >
          <span />
        </button>
      </div>
      <div className="tile-line-width-control">
        <input
          type="range"
          aria-label="地板线宽"
          min="0.1"
          max="2"
          step="0.1"
          value={settings.tileLineWidth}
          onChange={(event) => onChange({ tileLineWidth: Number(event.target.value) })}
          disabled={!settings.showTileLines}
        />
        <output aria-label="当前地板线宽">{settings.tileLineWidth.toFixed(1)}px</output>
      </div>

      {courts.length > 0 && (
        <>
          <div className="section-heading tile-line-heading">
            <h2><Trophy size={16} />场地线</h2>
            <span>{courts.length} 个图形</span>
          </div>
          <div className="toggle-row">
            <span>显示场地线</span>
            <button
              type="button"
              role="switch"
              aria-label="显示场地线"
              aria-checked={settings.showCourtLines}
              className={`toggle ${settings.showCourtLines ? 'active' : ''}`}
              onClick={() => onChange({ showCourtLines: !settings.showCourtLines })}
            >
              <span />
            </button>
          </div>

          <div className="court-list" aria-label="场地图形列表">
            {courts.map((court, index) => {
              const name = getSportCourt(court.sportId)?.name ?? '场地图形'
              return (
                <div
                  key={court.id}
                  className={`court-list-item ${court.id === selectedCourtId ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="court-list-select"
                    onClick={() => onSelectCourt(court.id)}
                    aria-pressed={court.id === selectedCourtId}
                  >
                    <span className="court-dot" style={{ backgroundColor: court.lineColor }} />
                    <span>{name}</span>
                    <small>{court.locked ? `#${index + 1} · 已锁定` : `#${index + 1}`}</small>
                  </button>
                  <button
                    type="button"
                    className="court-list-delete"
                    aria-label={`删除${name}${index + 1}`}
                    title="删除该场地图形"
                    onClick={() => onRemoveCourtById(court.id)}
                  >
                    <X size={13} />
                  </button>
                </div>
              )
            })}
          </div>

          {selectedCourt ? (
            <>
              <div className="field-row court-control-row">
                <button type="button" className="secondary-button" onClick={onDuplicateCourt}>
                  <Copy size={15} />复制
                </button>
                <button type="button" className="secondary-button" onClick={onToggleLockCourt}>
                  {selectedCourt.locked ? <Unlock size={15} /> : <Lock size={15} />}
                  {selectedCourt.locked ? '解锁' : '锁定'}
                </button>
                <button
                  type="button"
                  className="secondary-button danger"
                  onClick={onRemoveCourt}
                  aria-label="删除选中场地图形"
                >
                  <Trash2 size={15} />删除
                </button>
              </div>

              <div className="field-row court-control-row">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => rotateBy(-90)}
                  disabled={selectedCourt.locked}
                >
                  <RotateCcw size={15} />左转 90°
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => rotateBy(90)}
                  disabled={selectedCourt.locked}
                >
                  <RotateCw size={15} />右转 90°
                </button>
              </div>

              <div className="color-picker-row">
                <label className="field-label">
                  <span>场地线颜色</span>
                  <input
                    className="color-picker-input"
                    aria-label="场地线颜色"
                    type="color"
                    value={selectedCourt.lineColor}
                    onChange={(event) => onCourtChange({ lineColor: event.target.value.toUpperCase() })}
                  />
                </label>
                <output aria-label="当前场地线颜色">{selectedCourt.lineColor}</output>
              </div>

              <div className="tile-line-width-control">
                <input
                  type="range"
                  aria-label="场地线粗细"
                  min="1"
                  max="20"
                  step="0.5"
                  value={widthDraft}
                  onChange={(event) => setWidthDraft(Number(event.target.value))}
                  onPointerUp={() => commitWidth(widthDraft)}
                  onKeyUp={() => commitWidth(widthDraft)}
                  onBlur={() => commitWidth(widthDraft)}
                />
                <output aria-label="当前场地线粗细">{widthDraft}cm</output>
              </div>

              <label className="field-label">
                <span>旋转角度</span>
                <div className="input-with-suffix">
                  <input
                    aria-label="场地线角度"
                    type="number"
                    min="0"
                    max="360"
                    step="15"
                    value={angleDraft}
                    onChange={(event) => setAngleDraft(Number(event.target.value))}
                    onBlur={(event) => commitAngle(event.currentTarget.value)}
                    disabled={selectedCourt.locked}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur()
                    }}
                  />
                  <span>°</span>
                </div>
              </label>

              <div className="tile-line-width-control">
                <input
                  type="range"
                  aria-label="场地线缩放"
                  min="25"
                  max="400"
                  step="5"
                  value={scaleDraft}
                  onChange={(event) => setScaleDraft(Number(event.target.value))}
                  onPointerUp={() => commitScale(scaleDraft)}
                  onKeyUp={() => commitScale(scaleDraft)}
                  onBlur={() => commitScale(scaleDraft)}
                  disabled={selectedCourt.locked}
                />
                <output aria-label="当前场地线缩放">{scaleDraft}%</output>
              </div>
              <div className="field-row court-control-row">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    onCourtChange({
                      transform: { centerXM: layout.widthM / 2, centerYM: layout.lengthM / 2 },
                    })
                  }
                  disabled={selectedCourt.locked}
                >
                  居中
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => onCourtChange({ transform: { scale: 1 } })}
                  disabled={selectedCourt.locked}
                >
                  原始尺寸
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={onResetCourt}
                  disabled={selectedCourt.locked}
                >
                  复位
                </button>
              </div>
            </>
          ) : (
            <p className="venue-summary">在画布上点一下某个场地图形，或从上面的列表选择后再调整。</p>
          )}
        </>
      )}

      <div className="section-heading quote-heading">
        <h2>报价参数</h2>
      </div>
      <div className="field-row">
        <label className="field-label">
          <span>损耗率</span>
          <div className="input-with-suffix">
            <input
              type="number"
              min="0"
              max="50"
              step="1"
              value={settings.lossRate}
              onChange={(event) => onChange({ lossRate: Math.min(50, Math.max(0, Number(event.target.value))) })}
            />
            <span>%</span>
          </div>
        </label>
        <label className="field-label">
          <span>运费</span>
          <div className="input-with-suffix">
            <span>¥</span>
            <input
              type="number"
              min="0"
              step="100"
              value={settings.freight}
              onChange={(event) => onChange({ freight: Math.max(0, Number(event.target.value)) })}
            />
          </div>
        </label>
      </div>
      <label className="field-label">
        <span>施工费</span>
        <div className="input-with-suffix">
          <span>¥</span>
          <input
            type="number"
            min="0"
            step="100"
            value={settings.installation}
            onChange={(event) => onChange({ installation: Math.max(0, Number(event.target.value)) })}
          />
        </div>
      </label>
      <button type="button" className="text-button reset-button" onClick={onReset} disabled={tileCount === 0}>
        <RotateCcw size={15} />
        恢复默认方案
      </button>
    </section>
  )
}
