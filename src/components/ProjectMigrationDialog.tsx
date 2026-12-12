import { useState } from 'react'
import { TILE_SIZE_OPTIONS, type TileSizeCm } from '../types'

type ProjectMigrationDialogProps = {
  projectName: string
  onConfirm: (tileSizeCm: TileSizeCm) => void
  onCancel?: () => void
}

/**
 * v1 旧项目迁移窗口：必须由用户显式选择地板规格并确认，才会转换并清空旧图案。
 * 本地残留的旧项目不提供取消（避免一直无法进入设计），导入的旧项目可以取消。
 */
export default function ProjectMigrationDialog({
  projectName,
  onConfirm,
  onCancel,
}: ProjectMigrationDialogProps) {
  const [tileSizeCm, setTileSizeCm] = useState<TileSizeCm>(25)
  return (
    <div className="dialog-backdrop">
      <div className="import-dialog migration-dialog" role="dialog" aria-modal="true" aria-labelledby="migration-title">
        <div className="dialog-header">
          <div>
            <h2 id="migration-title">迁移旧项目</h2>
            <p>{projectName} 使用旧版混铺格式，需要选择统一的地板规格。</p>
          </div>
        </div>
        <div className="dialog-body">
          <label className="field-label">
            <span>迁移地板规格</span>
            <select
              aria-label="迁移地板规格"
              value={tileSizeCm}
              onChange={(event) => setTileSizeCm(Number(event.target.value) as TileSizeCm)}
            >
              {TILE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size} × {size} cm</option>)}
            </select>
          </label>
          <div className="import-note">项目名称、色卡和报价参数会保留；旧图案会清空，场地按新规格向下取整。</div>
          <div className="dialog-footer">
            <span>迁移后生成 v2 项目文件。</span>
            <div className="migration-actions">
              {onCancel && <button type="button" className="secondary-button" onClick={onCancel}>取消</button>}
              <button type="button" className="primary-button" onClick={() => onConfirm(tileSizeCm)}>迁移并打开</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
