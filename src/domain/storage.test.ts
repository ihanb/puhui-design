import { createDefaultProject } from '../types'
import {
  bootstrapStorage,
  clearSnapshot,
  preloadedSnapshot,
  readSnapshot,
  writeSnapshot,
} from './storage'

describe('project storage', () => {
  beforeEach(async () => {
    await clearSnapshot()
    await bootstrapStorage()
  })

  it('round-trips a snapshot through IndexedDB', async () => {
    const project = createDefaultProject('磁盘方案')
    await writeSnapshot({
      activeId: project.id,
      projects: [project],
      savedAt: new Date().toISOString(),
    })

    const snapshot = await readSnapshot()
    expect(snapshot?.activeId).toBe(project.id)
    expect(snapshot?.projects[0].name).toBe('磁盘方案')
  })

  it('preloads the saved snapshot before the app mounts', async () => {
    const project = createDefaultProject('预读方案')
    await writeSnapshot({
      activeId: project.id,
      projects: [project],
      savedAt: new Date().toISOString(),
    })

    await bootstrapStorage()
    expect(preloadedSnapshot()?.projects[0].name).toBe('预读方案')
  })

  it('clears the snapshot so the next boot starts empty', async () => {
    const project = createDefaultProject()
    await writeSnapshot({
      activeId: project.id,
      projects: [project],
      savedAt: new Date().toISOString(),
    })

    await clearSnapshot()
    expect(await readSnapshot()).toBeNull()
  })
})
