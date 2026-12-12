import { Brush, Eraser, Frame, Hand, MousePointer2, PaintBucket, Trophy } from 'lucide-react'
import type { Tool } from '../types'

type ToolRailProps = {
  tool: Tool
  onToolChange: (tool: Tool) => void
}

const tools = [
  { id: 'brush' as const, name: '画笔', icon: Brush },
  { id: 'rect' as const, name: '矩形铺装', icon: Frame },
  { id: 'eraser' as const, name: '橡皮', icon: Eraser },
  { id: 'select' as const, name: '选择', icon: MousePointer2 },
  { id: 'fill' as const, name: '填充', icon: PaintBucket },
  { id: 'court' as const, name: '场地线', icon: Trophy },
  { id: 'pan' as const, name: '平移', icon: Hand },
]

export default function ToolRail({ tool, onToolChange }: ToolRailProps) {
  return (
    <section className="panel-section tool-section">
      <div className="section-heading">
        <h2>绘制工具</h2>
        <span>拖动画布即可铺装</span>
      </div>
      <div className="tool-grid">
        {tools.map((item) => {
          const Icon = item.icon
          return (
            <button
              type="button"
              key={item.id}
              className={`tool-button ${tool === item.id ? 'active' : ''}`}
              onClick={() => onToolChange(item.id)}
              aria-pressed={tool === item.id}
            >
              <Icon size={18} />
              <span>{item.name}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
