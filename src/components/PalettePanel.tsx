import { Image, LayoutTemplate, Trash2 } from 'lucide-react'
import type { DesignProject, FloorColor } from '../types'

type PalettePanelProps = {
  project: DesignProject
  selectedColorId: string
  onColorChange: (id: string) => void
  onColorUpdate: (id: string, patch: Partial<FloorColor>) => void
  onOpenImport: () => void
  onClear: () => void
}

export default function PalettePanel({
  project,
  selectedColorId,
  onColorChange,
  onColorUpdate,
  onOpenImport,
  onClear,
}: PalettePanelProps) {
  const selectedColor = project.colors.find((color) => color.id === selectedColorId) ?? project.colors[0]

  return (
    <section className="panel-section palette-section">
      <div className="section-heading">
        <h2>地板色卡</h2>
        <span>{project.colors.length} 种颜色</span>
      </div>
      <div className="color-grid">
        {project.colors.map((color) => (
          <button
            type="button"
            key={color.id}
            className={`color-button ${selectedColorId === color.id ? 'active' : ''}`}
            onClick={() => onColorChange(color.id)}
            aria-pressed={selectedColorId === color.id}
          >
            <span className="color-swatch" style={{ backgroundColor: color.hex }} />
            <span>{color.name}</span>
          </button>
        ))}
      </div>
      <div className="color-editor">
        <div className="color-editor-heading">
          <span>编辑当前颜色</span>
          <span
            className="color-editor-preview"
            role="img"
            aria-label="颜色预览"
            style={{ backgroundColor: selectedColor.hex }}
          />
        </div>
        <label className="field-label">
          <span>颜色名称</span>
          <input
            className="color-name-input"
            type="text"
            maxLength={30}
            value={selectedColor.name}
            onChange={(event) => onColorUpdate(selectedColor.id, { name: event.target.value })}
            onBlur={(event) => {
              const name = event.target.value.trim() || '自定义颜色'
              if (name !== selectedColor.name) onColorUpdate(selectedColor.id, { name })
            }}
          />
        </label>
        <div className="color-picker-row">
          <label className="field-label">
            <span>选择颜色</span>
            <input
              className="color-picker-input"
              aria-label="选择颜色"
              type="color"
              title="点击打开色板"
              value={selectedColor.hex}
              onChange={(event) => onColorUpdate(selectedColor.id, { hex: event.target.value.toUpperCase() })}
            />
          </label>
          <output aria-label="当前颜色 HEX">{selectedColor.hex}</output>
        </div>
        <label className="field-label price-field">
          <span>当前颜色单价</span>
          <div className="input-with-suffix">
            <span>¥</span>
            <input
              type="number"
              min="0"
              step="1"
              value={selectedColor.pricePerSqm}
              onChange={(event) => onColorUpdate(selectedColor.id, { pricePerSqm: Math.max(0, Number(event.target.value)) })}
            />
            <span>/ ㎡</span>
          </div>
        </label>
      </div>

      <div className="quick-actions">
        <button type="button" className="secondary-button" onClick={onOpenImport}>
          <Image size={16} />
          图片像素化
        </button>
        <button type="button" className="secondary-button" onClick={onOpenImport}>
          <LayoutTemplate size={16} />
          图案模板
        </button>
      </div>
      <button type="button" className="text-button danger" onClick={onClear}>
        <Trash2 size={15} />
        清空当前图案
      </button>
    </section>
  )
}
