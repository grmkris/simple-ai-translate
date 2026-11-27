import { Context, Effect, Layer, Option, Schema } from 'effect'
import { PersistedSession } from '../AppModel.ts'

const DB_NAME = 'pocket-translate'
const DB_VERSION = 1
const STORE_NAME = 'session'
const SESSION_KEY = 'current'

const decodeSession = Schema.decodeUnknownOption(PersistedSession)
const encodeSession = Schema.encodeSync(PersistedSession)

const openSessionDb = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.addEventListener(
        'upgradeneeded',
        () => {
          const db = request.result
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME)
          }
        },
        { once: true },
      )
      request.addEventListener('success', () => resolve(request.result), { once: true })
      request.addEventListener('error', () => resolve(null), { once: true })
    } catch {
      resolve(null)
    }
  })

const readSessionFromDb = async (): Promise<PersistedSession | null> => {
  const db = await openSessionDb()
  if (db === null) return null
  const closeDb = () => db.close()
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(SESSION_KEY)
      req.addEventListener(
        'success',
        () => {
          const decoded = decodeSession(req.result)
          resolve(Option.isSome(decoded) ? decoded.value : null)
        },
        { once: true },
      )
      req.addEventListener('error', () => resolve(null), { once: true })
      tx.addEventListener('complete', closeDb, { once: true })
      tx.addEventListener('error', closeDb, { once: true })
      tx.addEventListener('abort', closeDb, { once: true })
    } catch {
      db.close()
      resolve(null)
    }
  })
}

const writeSessionToDb = async (session: PersistedSession): Promise<void> => {
  const db = await openSessionDb()
  if (db === null) return
  const payload = encodeSession(session)
  return new Promise((resolve) => {
    const finish = () => {
      db.close()
      resolve()
    }
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(payload, SESSION_KEY)
      tx.addEventListener('complete', finish, { once: true })
      tx.addEventListener('error', finish, { once: true })
      tx.addEventListener('abort', finish, { once: true })
    } catch {
      finish()
    }
  })
}

export interface HistoryStoreService {
  readonly load: () => Effect.Effect<PersistedSession | null>
  readonly save: (session: PersistedSession) => Effect.Effect<void>
}

export class HistoryStore extends Context.Service<HistoryStore, HistoryStoreService>()(
  '@simple-ai-translate/HistoryStore',
) {
  static readonly layerBrowser = Layer.succeed(HistoryStore, {
    load: () => Effect.promise(readSessionFromDb),
    save: (session) => Effect.promise(() => writeSessionToDb(session)),
  })

  static readonly layerTest = (initial: PersistedSession | null = null) => {
    let current: PersistedSession | null = initial
    return Layer.succeed(HistoryStore, {
      load: () => Effect.sync(() => current),
      save: (session) =>
        Effect.sync(() => {
          current = session
        }),
    })
  }
}
