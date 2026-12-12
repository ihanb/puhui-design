import { BarChart3, Coins, Layers, PackageCheck } from 'lucide-react'
import type { ProjectStats } from '../types'

type StatsPanelProps = {
  stats: ProjectStats
}

const currency = (value: number) => `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function StatsPanel({ stats }: StatsPanelProps) {
  return (
    <section className="panel-section stats-section">
      <div className="section-heading">
        <h2><BarChart3 size={16} />实时统计</h2>
        <span>随铺装更新</span>
      </div>
      <div className="stat-cards">
        <div className="stat-card">
          <Layers size={17} />
          <span>地板总数</span>
          <strong>{stats.totalTiles}<small> 块</small></strong>
        </div>
        <div className="stat-card">
          <PackageCheck size={17} />
          <span>采购数量</span>
          <strong>{stats.totalPurchaseTiles}<small> 块</small></strong>
        </div>
        <div className="stat-card">
          <BarChart3 size={17} />
          <span>已铺面积</span>
          <strong>{stats.coveredAreaSqm.toFixed(2)}<small> ㎡</small></strong>
        </div>
        <div className="stat-card total">
          <Coins size={17} />
          <span>报价总额</span>
          <strong>{currency(stats.quoteTotal)}</strong>
        </div>
      </div>

      <div className="coverage-block">
        <div><span>场地覆盖率</span><strong>{stats.coverage.toFixed(1)}%</strong></div>
        <div className="progress-track"><span style={{ width: `${Math.min(100, stats.coverage)}%` }} /></div>
        <small>{stats.coveredAreaSqm.toFixed(2)} / {stats.totalAreaSqm.toFixed(2)} ㎡</small>
      </div>

      <div className="material-heading">
        <h3>分颜色用料</h3>
        <span>{stats.tileSizeCm}cm · {stats.rows.length} 项</span>
      </div>
      {stats.rows.length === 0 ? (
        <div className="empty-state">
          <Layers size={24} />
          <strong>还没有铺装</strong>
          <span>在画布上拖动即可开始设计</span>
        </div>
      ) : (
        <div className="material-table-wrap">
          <table className="material-table">
            <thead>
              <tr><th>颜色</th><th>实际</th><th>采购</th><th>小计</th></tr>
            </thead>
            <tbody>
              {stats.rows.map((row) => (
                <tr key={row.colorId}>
                  <td>
                    <div className="material-name"><span style={{ backgroundColor: row.hex }} />{row.colorName}</div>
                  </td>
                  <td>{row.count}</td>
                  <td>{row.purchaseCount}</td>
                  <td>{currency(row.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="quote-breakdown">
        <div><span>材料合计</span><strong>{currency(stats.materialTotal)}</strong></div>
        <div><span>运费</span><span>{currency(stats.freight)}</span></div>
        <div><span>施工费</span><span>{currency(stats.installation)}</span></div>
      </div>
    </section>
  )
}
