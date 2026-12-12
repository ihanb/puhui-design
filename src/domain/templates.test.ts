import { createDefaultProject } from '../types'
import { getVenueLayout } from './venue'
import { isInside } from './tiles'
import { generateTemplate, TEMPLATE_OPTIONS } from './templates'

describe('pattern templates', () => {
  it.each(TEMPLATE_OPTIONS)('fills every venue coordinate with $name', (template) => {
    const project = createDefaultProject()
    project.settings.tileSizeCm = 50
    const layout = getVenueLayout(project.settings)
    const tiles = generateTemplate(template.id, project)

    expect(tiles).toHaveLength(layout.cols * layout.rows)
    expect(tiles.every((tile) => isInside(tile, layout))).toBe(true)
    expect(new Set(tiles.map((tile) => `${tile.col}:${tile.row}`)).size).toBe(tiles.length)
  })

  it('uses more than one color for the checkerboard template', () => {
    const tiles = generateTemplate('checkerboard', createDefaultProject())

    expect(new Set(tiles.map((tile) => tile.colorId)).size).toBeGreaterThan(1)
  })
})
