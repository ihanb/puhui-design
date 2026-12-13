import type { DesignProject } from '../types'

const DB_NAME = 'puhui-design'
const DB_VERSION = 1
const STORE = 'state'
const SNAPSHOT_KEY = 'projects'

export type ProjectSnapshot = {
  activeId: string
  projects: DesignProject[]
  savedAt: string
}

let dbPromise: Promise<IDBDatabase> | null = null
/** main.tsx 在渲染前把 IndexedDB 里的数据预读到内存，组件里就能同步取用 */
let preloaded: ProjectSnapshot | null = null

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'))
    })
  }
  return dbPromise
}

export async function readSnapshot(): Promise<ProjectSnapshot | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(SNAPSHOT_KEY)
    request.onsuccess = () => resolve((request.result as ProjectSnapshot | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('读取本地数据库失败'))
  })
}

export async function writeSnapshot(snapshot: ProjectSnapshot): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(snapshot, SNAPSHOT_KEY)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('写入本地数据库失败'))
    tx.onerror = () => reject(tx.error ?? new Error('写入本地数据库失败'))
  })
}

export async function clearSnapshot(): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(SNAPSHOT_KEY)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('清理本地数据库失败'))
    tx.onerror = () => reject(tx.error ?? new Error('清理本地数据库失败'))
  })
}

/** 页面挂载前调用一次：读取磁盘数据供组件同步使用 */
export async function bootstrapStorage(): Promise<void> {
  try {
    preloaded = await readSnapshot()
  } catch {
    preloaded = null
  }
}

export function preloadedSnapshot(): ProjectSnapshot | null {
  return preloaded
}

/** 浏览器分配的存储配额；不支持或被禁用时返回 null */
export async function storageUsage(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (!navigator.storage?.estimate) return null
    const { usage = 0, quota = 0 } = await navigator.storage.estimate()
    return quota > 0 ? { usage, quota } : null
  } catch {
    return null
  }
}
