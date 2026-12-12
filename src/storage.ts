import { analyze, refreshUnits, type Session, type Summary } from './data'
let pending: Promise<IDBDatabase> | undefined
function database() {
  if (!pending)
    pending = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('TruckMatch', 1)
      request.onupgradeneeded = () => {
        for (const store of ['reports', 'summaries'])
          request.result.createObjectStore(store, { keyPath: 'id' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  return pending
}
export async function listReports(): Promise<Summary[]> {
  const db = await database()
  const list = await new Promise<Summary[]>((resolve, reject) => {
    const req = db.transaction('summaries').objectStore('summaries').getAll()
    req.onsuccess = () => resolve(req.result.sort((a, b) => b.created - a.created))
    req.onerror = () => reject(req.error)
  })
  // Rebuild older summaries in memory from the stored source rows. Keep manual matches intact.
  for (const [i, item] of list.entries()) if (!item.mix) list[i] = analyze(await getReport(item.id)).summary
  return list
}
export async function getReport(id: string): Promise<Session> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const req = db.transaction('reports').objectStore('reports').get(id)
    req.onsuccess = () => (req.result ? resolve(refreshUnits(req.result)) : reject(new Error('missing')))
    req.onerror = () => reject(req.error)
  })
}
export async function storeReport(id: string, session?: Session, summary?: Summary) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['reports', 'summaries'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    const reports = tx.objectStore('reports'),
      summaries = tx.objectStore('summaries')
    if (session && summary) {
      reports.put(session)
      summaries.put(summary)
    } else {
      reports.delete(id)
      summaries.delete(id)
    }
  })
}
