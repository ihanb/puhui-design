import { createDefaultProject, type MaterialRow } from '../types'
import { isInside } from './tiles'
import { getVenueLayout } from './venue'
import { calculateStats } from './stats'
import {
  buildQuoteHtml,
  LegacyProjectError,
  parseProjectCollectionJson,
  parseProjectJson,
  projectCollectionToJson,
  projectToJson,
  renderProjectPng,
  toMaterialCsv,
} from './export'

describe('project exports', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('round-trips a v2 editable project', () => {
    const project = createDefaultProject('测试方案')
    expect(parseProjectJson(projectToJson(project)).name).toBe('测试方案')
  })

  it('uses the custom project title in quote exports', () => {
    const project = createDefaultProject('阳光幼儿园 <A> 区')
    const html = buildQuoteHtml(project)
    expect(html).toContain('<title>阳光幼儿园 &lt;A&gt; 区 · 报价单</title>')
    expect(html).toContain('<h1>阳光幼儿园 &lt;A&gt; 区</h1>')
    expect(html).toContain('25 × 25 cm 地板')
    expect(html).not.toContain('<th>尺寸</th>')
    expect(html).toContain('采购数量已按颜色计入')
  })

  it('rejects unsupported project versions', () => {
    expect(() => parseProjectJson(JSON.stringify({ version: 3 }))).toThrow('不支持的项目文件版本')
  })

  it('returns a typed migration request for v1 projects', () => {
    const project = createDefaultProject('旧方案')
    const legacy = {
      ...project,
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
    expect(() => parseProjectJson(JSON.stringify(legacy))).toThrow(LegacyProjectError)
  })

  it('rejects duplicate tile coordinates', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'a', col: 0, row: 0, colorId: 'green' },
      { id: 'b', col: 0, row: 0, colorId: 'blue' },
    ]
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目地板坐标无效')
  })

  it('rejects venue dimensions that are not aligned to the selected tile size', () => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    project.settings.widthM = 12.1
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目场地参数未按地板规格取整')
  })

  it('accepts tiles inside the canonical venue', () => {
    const project = createDefaultProject()
    project.tiles = [{ id: 'last', col: 47, row: 31, colorId: 'green' }]
    const layout = getVenueLayout(project.settings)
    expect(isInside(project.tiles[0], layout)).toBe(true)
    expect(parseProjectJson(projectToJson(project)).tiles).toHaveLength(1)
  })

  it('escapes commas, quotes and newlines in material CSV cells', () => {
    const row: MaterialRow = {
      colorId: 'green',
      colorName: '草绿, "春季"',
      hex: '#34D399',
      count: 2,
      purchaseCount: 3,
      areaSqm: 0.125,
      unitPrice: 14.5,
      subtotal: 43.5,
    }
    expect(toMaterialCsv([row])).toContain('"草绿, ""春季"""')
  })

  it('includes the project title and one unified tile size in material CSV metadata', () => {
    const project = createDefaultProject('阳光幼儿园')
    const stats = calculateStats(project)
    const csv = toMaterialCsv(stats.rows, project.name, stats.tileSizeCm)
    expect(csv).toContain('阳光幼儿园')
    expect(csv).toContain('地板规格,25 × 25 cm')
    expect(csv).not.toContain('颜色,色值,地板尺寸')
  })

  it('numbers every tile in a construction PNG', () => {
    const project = createDefaultProject()
    project.tiles = [
      { id: 'a', col: 0, row: 0, colorId: 'green' },
      { id: 'b', col: 1, row: 0, colorId: 'blue' },
    ]
    const context = {
      fillRect: vi.fn(), fillText: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
      clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    renderProjectPng(project, 'construction')
    expect(context.fillText).toHaveBeenCalledWith('1', expect.any(Number), expect.any(Number))
    expect(context.fillText).toHaveBeenCalledWith('2', expect.any(Number), expect.any(Number))
  })

  it('accepts projects without court overlays and defaults the switch on', () => {
    const project = createDefaultProject()
    const raw = JSON.parse(projectToJson(project))
    delete raw.courts
    delete raw.court
    delete raw.settings.showCourtLines

    const parsed = parseProjectJson(JSON.stringify(raw))
    expect(parsed.courts).toEqual([])
    expect(parsed.settings.showCourtLines).toBe(true)
  })

  it('migrates the legacy single court field into a court list', () => {
    const project = createDefaultProject()
    const raw = JSON.parse(projectToJson(project))
    delete raw.courts
    raw.court = { id: 'basketball', widthM: 28, lengthM: 15, lineColorId: 'red' }

    const parsed = parseProjectJson(JSON.stringify(raw))
    expect(parsed.courts).toHaveLength(1)
    expect(parsed.courts[0]).toMatchObject({
      sportId: 'basketball',
      lineColor: '#F87171',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    })
    expect(parsed.courts[0].id).toMatch(/^court-/)
  })

  it('rejects an invalid court entry', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'soccer',
      widthM: 10,
      lengthM: 10,
      lineColor: '#FFFFFF',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }]
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目场地线参数无效')
  })

  it('keeps several courts with distinct ids', () => {
    const project = createDefaultProject()
    project.courts = [
      {
        id: 'court-a',
        sportId: 'basketball',
        widthM: 28,
        lengthM: 15,
        lineColor: '#FFFFFF',
        lineWidthCm: 5, locked: false,
        transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
      },
      {
        id: 'court-b',
        sportId: 'tennis',
        widthM: 23.77,
        lengthM: 10.97,
        lineColor: '#FF0000',
        lineWidthCm: 8,
        locked: true,
        transform: { centerXM: 8, centerYM: 5, scale: 0.8, rotationDeg: 30 },
      },
    ]
    const parsed = parseProjectJson(projectToJson(project))
    expect(parsed.courts.map((court) => court.id)).toEqual(['court-a', 'court-b'])
    expect(parsed.courts[1]).toMatchObject({ lineColor: '#FF0000', lineWidthCm: 8, locked: true })
  })

  it('rejects duplicate court instance ids', () => {
    const project = createDefaultProject()
    const base = {
      id: 'court-a',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 0 },
    }
    project.courts = [base, { ...base }]
    expect(() => parseProjectJson(projectToJson(project))).toThrow('项目场地线参数无效')
  })

  it('normalizes an out-of-range court rotation', () => {
    const project = createDefaultProject()
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 6, centerYM: 4, scale: 1, rotationDeg: 450 },
    }]
    expect(parseProjectJson(projectToJson(project)).courts[0].transform.rotationDeg).toBe(90)
  })

  it('paints court lines onto the exported PNG', () => {
    const project = createDefaultProject()
    project.settings.widthM = 28
    project.settings.lengthM = 15
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0 },
    }]
    const context = {
      fillRect: vi.fn(), fillText: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
      clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(), arc: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    renderProjectPng(project, 'effect')
    // 篮球场有中圈、两个罚球圈和两条三分弧
    expect(context.arc).toHaveBeenCalledTimes(5)
  })

  it('draws every court into one exported PNG', () => {
    const project = createDefaultProject()
    project.settings.widthM = 28
    project.settings.lengthM = 15
    project.courts = [
      {
        id: 'court-a',
        sportId: 'basketball',
        widthM: 28,
        lengthM: 15,
        lineColor: '#FFFFFF',
        lineWidthCm: 5, locked: false,
        transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0 },
      },
      {
        id: 'court-b',
        sportId: 'tennis',
        widthM: 23.77,
        lengthM: 10.97,
        lineColor: '#FF0000',
        lineWidthCm: 5, locked: false,
        transform: { centerXM: 20, centerYM: 10, scale: 0.6, rotationDeg: 0 },
      },
    ]
    const context = {
      fillRect: vi.fn(), fillText: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
      clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(), arc: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    renderProjectPng(project, 'effect')
    // 只有篮球场有圆弧（5 个），网球场全是直线
    expect(context.arc).toHaveBeenCalledTimes(5)
  })

  it('skips court lines in the PNG when they are hidden', () => {
    const project = createDefaultProject()
    project.settings.widthM = 28
    project.settings.lengthM = 15
    project.settings.showCourtLines = false
    project.courts = [{
      id: 'court-1',
      sportId: 'basketball',
      widthM: 28,
      lengthM: 15,
      lineColor: '#FFFFFF',
      lineWidthCm: 5, locked: false,
      transform: { centerXM: 14, centerYM: 7.5, scale: 1, rotationDeg: 0 },
    }]
    const context = {
      fillRect: vi.fn(), fillText: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
      clip: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(), arc: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    renderProjectPng(project, 'effect')
    expect(context.arc).not.toHaveBeenCalled()
  })

  it('round-trips every project in a suite file', () => {
    const first = createDefaultProject('方案一')
    first.tiles = [{ id: 'a', col: 0, row: 0, colorId: 'green' }]
    const second = createDefaultProject('方案二')

    const parsed = parseProjectCollectionJson(projectCollectionToJson([first, second]))
    expect(parsed.map((project) => project.name)).toEqual(['方案一', '方案二'])
    expect(parsed[0].tiles).toHaveLength(1)
  })

  it('rejects files that are not project suites', () => {
    expect(() => parseProjectCollectionJson(projectToJson(createDefaultProject()))).toThrow(
      '不是铺绘方案集文件',
    )
    expect(() => parseProjectCollectionJson('{')).toThrow('方案集不是有效的 JSON')
  })

  it('skips legacy and broken entries inside a suite', () => {
    const project = createDefaultProject('正常方案')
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
    const suite = {
      kind: 'floor-canvas-suite',
      version: 1,
      projects: [legacy, { version: 3 }, project],
    }

    const parsed = parseProjectCollectionJson(JSON.stringify(suite))
    expect(parsed.map((item) => item.name)).toEqual(['正常方案'])
  })

  it('throws when a suite has no importable project', () => {
    const suite = { kind: 'floor-canvas-suite', version: 1, projects: [{ version: 3 }] }
    expect(() => parseProjectCollectionJson(JSON.stringify(suite))).toThrow(
      '方案集里没有可导入的方案',
    )
  })
})
