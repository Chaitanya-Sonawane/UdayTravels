import { initializeApp, getApps, getApp, App, cert } from 'firebase-admin/app'
import { getAuth, Auth } from 'firebase-admin/auth'
import { getFirestore, Firestore } from 'firebase-admin/firestore'
import { getDatabase, Database } from 'firebase-admin/database'
import { getAppCheck, AppCheck } from 'firebase-admin/app-check'

import fs from 'node:fs'
import path from 'node:path'
import dns from 'node:dns'
import { DEFAULT_BUSES } from '../data/buses.constants'

let adminApp: App

const DEFAULT_FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  'udaytravels-ad458'

function getEnvOrLocalServiceAccount(): Record<string, any> | null {
  if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_PRIVATE_KEY &&
    process.env.FIREBASE_CLIENT_EMAIL
  ) {
    return {
      type: 'service_account',
      project_id: process.env.FIREBASE_PROJECT_ID,
      private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
      private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
    }
  }

  try {
    const localKeyPath = path.join(process.cwd(), 'serviceAccountKey.json')
    if (fs.existsSync(localKeyPath)) {
      return JSON.parse(fs.readFileSync(localKeyPath, 'utf-8'))
    }
  } catch {
    // Proceed cleanly to project ID fallback init
  }

  return null
}

function getDevStoragePaths(): string[] {
  const list: string[] = []
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || fs.existsSync('/tmp')) {
    list.push(path.join('/tmp', '.dev-firestore-store.json'))
  }
  list.push(path.join(process.cwd(), '.dev-firestore-store.json'))
  return list
}

const isVitest = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test')

function loadDevStore(): Map<string, any> {
  const store = new Map<string, any>()
  if (isVitest) {
    return store
  }
  for (const p of getDevStoragePaths()) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf-8')
        const parsed = JSON.parse(content)
        for (const [k, v] of Object.entries(parsed)) {
          store.set(k, v)
        }
        if (store.size > 0) break
      }
    } catch {
      // try next path
    }
  }

  // Pre-seed default fleet buses if missing
  try {
    const hasBuses = Array.from(store.keys()).some((k) => k.startsWith('buses/'))
    if (!hasBuses && Array.isArray(DEFAULT_BUSES)) {
      DEFAULT_BUSES.forEach((bus) => {
        store.set(`buses/${bus.id}`, bus)
      })
    }
  } catch {
    // Ignore seed failure
  }

  return store
}

let pendingDevSaveTimer: ReturnType<typeof setTimeout> | null = null
let pendingDevSavePayload: string | null = null

function flushDevStoreSync() {
  if (isVitest || !pendingDevSavePayload) return
  const payload = pendingDevSavePayload
  pendingDevSavePayload = null
  if (pendingDevSaveTimer) {
    clearTimeout(pendingDevSaveTimer)
    pendingDevSaveTimer = null
  }
  for (const p of getDevStoragePaths()) {
    try {
      fs.writeFileSync(p, payload, 'utf-8')
    } catch {
      // try next path if readonly
    }
  }
}

if (!isVitest && typeof process !== 'undefined' && typeof process.once === 'function') {
  process.once('beforeExit', flushDevStoreSync)
}

function saveDevStore(store: Map<string, any>) {
  if (isVitest) {
    return
  }
  const obj: Record<string, any> = {}
  for (const [k, v] of store.entries()) {
    obj[k] = v
  }
  pendingDevSavePayload = JSON.stringify(obj)
  if (pendingDevSaveTimer) return
  pendingDevSaveTimer = setTimeout(() => {
    pendingDevSaveTimer = null
    const payload = pendingDevSavePayload
    pendingDevSavePayload = null
    if (!payload) return
    for (const p of getDevStoragePaths()) {
      void fs.promises.writeFile(p, payload, 'utf-8').catch(() => {})
    }
  }, 40)
  if (typeof (pendingDevSaveTimer as any).unref === 'function') {
    ;(pendingDevSaveTimer as any).unref()
  }
}

const globalForDev = globalThis as unknown as {
  __devMemoryStore?: Map<string, any>
}

export function clearDevMemoryStore() {
  if (globalForDev.__devMemoryStore) {
    globalForDev.__devMemoryStore.clear()
  }
}

const devMemoryStore = isVitest
  ? new Map<string, any>()
  : (globalForDev.__devMemoryStore ?? loadDevStore())
if (!isVitest) {
  globalForDev.__devMemoryStore = devMemoryStore
}

function applyNestedUpdate(target: any, updateObj: any) {
  for (const [key, value] of Object.entries(updateObj)) {
    if (key.includes('.')) {
      const parts = key.split('.')
      let curr = target
      for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i] as string
        if (!curr[p] || typeof curr[p] !== 'object') {
          curr[p] = {}
        }
        curr = curr[p]
      }
      const last = parts[parts.length - 1] as string
      curr[last] = value
    } else {
      target[key] = value
    }
  }
}

class DevDocRef {
  constructor(public colName: string, public docId: string) {}

  get id() {
    return this.docId
  }

  get path() {
    return `${this.colName}/${this.docId}`
  }

  private get key() {
    return `${this.colName}/${this.docId}`
  }

  collection(subColName: string) {
    return new DevCollectionRef(`${this.colName}/${this.docId}/${subColName}`)
  }

  async get() {
    let data = devMemoryStore.get(this.key)
    if (!data && !isVitest) {
      const fresh = loadDevStore()
      data = fresh.get(this.key)
      if (data) {
        devMemoryStore.set(this.key, data)
      }
    }
    return {
      id: this.docId,
      path: this.path,
      exists: Boolean(data),
      data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
    }
  }

  async set(data: any, options?: { merge?: boolean }) {
    if (options?.merge) {
      const existing = devMemoryStore.get(this.key) || {}
      const merged = JSON.parse(JSON.stringify(existing))
      applyNestedUpdate(merged, data)
      devMemoryStore.set(this.key, merged)
    } else {
      devMemoryStore.set(this.key, JSON.parse(JSON.stringify(data)))
    }
    saveDevStore(devMemoryStore)
    return { writeTime: new Date().toISOString() }
  }

  async update(data: any) {
    const existing = devMemoryStore.get(this.key) || {}
    const updated = JSON.parse(JSON.stringify(existing))
    applyNestedUpdate(updated, data)
    devMemoryStore.set(this.key, updated)
    saveDevStore(devMemoryStore)
    return { writeTime: new Date().toISOString() }
  }

  async create(data: any) {
    if (devMemoryStore.has(this.key)) {
      const err: any = new Error('ALREADY_EXISTS: Document already exists')
      err.code = 6
      throw err
    }
    devMemoryStore.set(this.key, JSON.parse(JSON.stringify(data)))
    saveDevStore(devMemoryStore)
    return { writeTime: new Date().toISOString() }
  }

  async delete() {
    devMemoryStore.delete(this.key)
    saveDevStore(devMemoryStore)
    return { writeTime: new Date().toISOString() }
  }
}

function readNestedField(obj: any, fieldPath: string): any {
  if (!obj || !fieldPath) return undefined
  if (!fieldPath.includes('.')) return obj[fieldPath]
  return fieldPath.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), obj)
}

class DevCollectionRef {
  constructor(
    public colName: string,
    private filters: Array<{ field: string; op: string; value: any }> = [],
    private orders: Array<{ field: string; direction: 'asc' | 'desc' }> = [],
    private limitCount?: number,
    private cursorAfter?: any
  ) {}

  doc(docId?: string) {
    const id = docId || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
    return new DevDocRef(this.colName, id)
  }

  async add(data: any) {
    const docRef = this.doc()
    await docRef.set(data)
    return docRef
  }

  where(field: string, op: string, value: any) {
    return new DevCollectionRef(
      this.colName,
      [...this.filters, { field, op, value }],
      this.orders,
      this.limitCount,
      this.cursorAfter
    )
  }

  orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
    return new DevCollectionRef(
      this.colName,
      this.filters,
      [...this.orders, { field, direction }],
      this.limitCount,
      this.cursorAfter
    )
  }

  startAfter(cursor: any) {
    return new DevCollectionRef(this.colName, this.filters, this.orders, this.limitCount, cursor)
  }

  limit(limitCount: number) {
    return new DevCollectionRef(this.colName, this.filters, this.orders, limitCount, this.cursorAfter)
  }

  count() {
    const self = this
    return {
      async get() {
        const snap = await self.get()
        return { data: () => ({ count: snap.size }) }
      },
    }
  }

  async get() {
    const prefix = `${this.colName}/`
    let docs = Array.from(devMemoryStore.entries())
      .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
      .map(([k, v]) => ({
        id: k.slice(prefix.length),
        path: k,
        ref: new DevDocRef(this.colName, k.slice(prefix.length)),
        data: () => JSON.parse(JSON.stringify(v)),
        exists: true,
      }))

    if (this.filters.length > 0) {
      docs = docs.filter((d) => {
        const data = d.data() || {}
        return this.filters.every((f) => {
          const val = readNestedField(data, f.field)
          if (f.op === '==') return val === f.value
          if (f.op === '!=') return val !== f.value
          if (f.op === '>=') return val !== undefined && val >= f.value
          if (f.op === '<=') return val !== undefined && val <= f.value
          if (f.op === '>') return val !== undefined && val > f.value
          if (f.op === '<') return val !== undefined && val < f.value
          if (f.op === 'in') return Array.isArray(f.value) && f.value.includes(val)
          return true
        })
      })
    }

    if (this.orders.length > 0) {
      docs.sort((a, b) => {
        const da = a.data() || {}
        const db = b.data() || {}
        for (const o of this.orders) {
          const va = o.field === '__name__' ? a.id : readNestedField(da, o.field)
          const vb = o.field === '__name__' ? b.id : readNestedField(db, o.field)
          if (va === vb) continue
          const cmp = String(va ?? '').localeCompare(String(vb ?? ''))
          return o.direction === 'desc' ? -cmp : cmp
        }
        return 0
      })
    }

    if (this.cursorAfter !== undefined && this.cursorAfter !== null) {
      const cursorId = typeof this.cursorAfter === 'string' ? this.cursorAfter : this.cursorAfter?.id
      if (cursorId) {
        const idx = docs.findIndex((d) => d.id === cursorId)
        if (idx >= 0) {
          docs = docs.slice(idx + 1)
        }
      }
    }

    if (typeof this.limitCount === 'number' && this.limitCount >= 0) {
      docs = docs.slice(0, this.limitCount)
    }

    return {
      docs,
      empty: docs.length === 0,
      size: docs.length,
      forEach: (cb: (doc: any) => void) => docs.forEach(cb),
    }
  }
}

class DevTransaction {
  private hasWritten = false

  async get(docRef: DevDocRef) {
    if (this.hasWritten) {
      throw new Error('Firestore transactions require all reads to be executed before all writes.')
    }
    return docRef.get()
  }

  set(docRef: DevDocRef, data: any, options?: { merge?: boolean }) {
    this.hasWritten = true
    docRef.set(data, options)
    return this
  }

  update(docRef: DevDocRef, data: any) {
    this.hasWritten = true
    docRef.update(data)
    return this
  }

  create(docRef: DevDocRef, data: any) {
    this.hasWritten = true
    docRef.create(data)
    return this
  }

  delete(docRef: DevDocRef) {
    this.hasWritten = true
    docRef.delete()
    return this
  }
}

class DevFirestoreProxy {
  private transactionQueue: Promise<unknown> = Promise.resolve()

  collection(colName: string) {
    return new DevCollectionRef(colName)
  }

  doc(pathStr: string) {
    const parts = pathStr.split('/')
    if (parts.length >= 2) {
      const col = parts.slice(0, parts.length - 1).join('/')
      const id = parts[parts.length - 1]!
      return new DevDocRef(col, id)
    }
    return new DevDocRef(pathStr, 'default')
  }

  async getAll(...docRefs: DevDocRef[]) {
    return Promise.all(docRefs.map((ref) => ref.get()))
  }

  batch() {
    const createChecks: DevDocRef[] = []
    const operations: Array<() => Promise<any>> = []
    return {
      set(docRef: DevDocRef, data: any, options?: { merge?: boolean }) {
        operations.push(() => docRef.set(data, options))
        return this
      },
      update(docRef: DevDocRef, data: any) {
        operations.push(() => docRef.update(data))
        return this
      },
      create(docRef: DevDocRef, data: any) {
        createChecks.push(docRef)
        operations.push(() => docRef.create(data))
        return this
      },
      delete(docRef: DevDocRef) {
        operations.push(() => docRef.delete())
        return this
      },
      async commit() {
        for (const ref of createChecks) {
          if (devMemoryStore.has(ref.path)) {
            const err: any = new Error('ALREADY_EXISTS: Document already exists')
            err.code = 6
            throw err
          }
        }
        for (const op of operations) {
          await op()
        }
      },
    }
  }

  async runTransaction<T>(
    updateFunction: (transaction: DevTransaction) => Promise<T>
  ): Promise<T> {
    const result = this.transactionQueue.then(() => updateFunction(new DevTransaction()))
    this.transactionQueue = result.catch(() => undefined)
    return result
  }
}

const devFirestoreInstance = new DevFirestoreProxy()

let isLiveFirestoreUnavailable = Boolean(
  process.env.FIREBASE_OFFLINE === 'true' ||
  process.env.USE_DEV_DB === 'true' ||
  isVitest
)

export function isUsingLocalFirestore(): boolean {
  return isLiveFirestoreUnavailable
}

let hasCheckedDns = false

function checkDnsConnectivity() {
  if (hasCheckedDns || isLiveFirestoreUnavailable || typeof window !== 'undefined') return
  hasCheckedDns = true
  try {
    dns.lookup('firestore.googleapis.com', (err) => {
      if (err) {
        isLiveFirestoreUnavailable = true
      }
    })
  } catch {
    isLiveFirestoreUnavailable = true
  }
}

// Check DNS at startup
checkDnsConnectivity()

function isNetworkUnavailableError(err: any): boolean {
  if (!err) return false
  const msg = (
    (err.message || '') +
    ' ' +
    (err.details || '') +
    ' ' +
    String(err)
  ).toLowerCase()
  return (
    msg.includes('14 unavailable') ||
    msg.includes('unavailable') ||
    msg.includes('name resolution failed') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('getaddrinfo') ||
    msg.includes('enotfound') ||
    msg.includes('eai_again') ||
    msg.includes('timeout') ||
    msg.includes('deadline_exceeded') ||
    msg.includes('permission_denied') ||
    msg.includes('permission-denied') ||
    msg.includes('permission denied') ||
    msg.includes('has not been used in project') ||
    msg.includes('not been used in project') ||
    msg.includes('is disabled') ||
    msg.includes('disabled') ||
    msg.includes('consumer-invalid') ||
    msg.includes('unauthenticated') ||
    msg.includes('invalid_grant') ||
    msg.includes('invalid-credential') ||
    msg.includes('credentials') ||
    msg.includes('unauthorized') ||
    err.code === 14 ||
    err.code === 7 ||
    err.code === 16 ||
    err.code === 'UNAVAILABLE' ||
    err.code === 'PERMISSION_DENIED' ||
    err.code === 'UNAUTHENTICATED'
  )
}

function triggerOfflineFallback(err?: any) {
  if (!isLiveFirestoreUnavailable) {
    isLiveFirestoreUnavailable = true
  }
}

const RAW_FIRESTORE_REF = Symbol('rawFirestoreRef')
const DEV_DOC_PATH = Symbol('devDocPath')

function unwrapFirestoreRef(ref: any) {
  return ref?.[RAW_FIRESTORE_REF] || ref
}

function createResilientDocRef(origDoc: any, docPath: string): any {
  return new Proxy(origDoc, {
    get(target, prop, receiver) {
      if (prop === RAW_FIRESTORE_REF) return target
      if (prop === DEV_DOC_PATH) return docPath
      const orig = Reflect.get(target, prop, receiver)
      if (typeof orig !== 'function') return orig

      if (['get', 'set', 'update', 'delete', 'create'].includes(prop as string)) {
        return async (...args: any[]) => {
          if (isLiveFirestoreUnavailable) {
            const devDoc = devFirestoreInstance.doc(docPath)
            return (devDoc as any)[prop](...args)
          }
          try {
            return await Promise.race([
              orig.apply(target, args),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Firestore operation timed out (14 UNAVAILABLE)')), 2000)
              ),
            ])
          } catch (err: any) {
            if (isNetworkUnavailableError(err)) {
              triggerOfflineFallback(err)
              const devDoc = devFirestoreInstance.doc(docPath)
              return (devDoc as any)[prop](...args)
            }
            throw err
          }
        }
      }

      return orig.bind(target)
    },
  })
}

function createResilientCollectionRef(
  origQuery: any,
  colName: string,
  devQuery?: DevCollectionRef
): any {
  const currentDevQuery = devQuery || devFirestoreInstance.collection(colName)
  return new Proxy(origQuery, {
    get(target, prop, receiver) {
      const orig = Reflect.get(target, prop, receiver)
      if (typeof orig !== 'function') return orig

      if (prop === 'doc') {
        return (docId?: string) => {
          if (isLiveFirestoreUnavailable) {
            return devFirestoreInstance.collection(colName).doc(docId)
          }
          const origDoc = orig.call(target, docId)
          const fullPath = docId ? `${colName}/${docId}` : colName
          return createResilientDocRef(origDoc, fullPath)
        }
      }

      if (prop === 'count') {
        return () => ({
          async get() {
            if (isLiveFirestoreUnavailable) {
              return currentDevQuery.count().get()
            }
            try {
              const agg = orig.call(target)
              return await Promise.race([
                agg.get(),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('Firestore count timed out (14 UNAVAILABLE)')), 2000)
                ),
              ])
            } catch (err: any) {
              if (isNetworkUnavailableError(err)) {
                triggerOfflineFallback(err)
                return currentDevQuery.count().get()
              }
              throw err
            }
          },
        })
      }

      if (prop === 'get') {
        return async () => {
          if (isLiveFirestoreUnavailable) {
            return currentDevQuery.get()
          }
          try {
            return await Promise.race([
              orig.call(target),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Firestore query timed out (14 UNAVAILABLE)')), 2000)
              ),
            ])
          } catch (err: any) {
            if (isNetworkUnavailableError(err)) {
              triggerOfflineFallback(err)
              return currentDevQuery.get()
            }
            throw err
          }
        }
      }

      if (['where', 'orderBy', 'limit', 'startAfter'].includes(prop as string)) {
        return (...args: any[]) => {
          const nextDev = (currentDevQuery as any)[prop](...args)
          if (isLiveFirestoreUnavailable) {
            return nextDev
          }
          try {
            const unwrappedArgs =
              prop === 'startAfter' ? args.map((a) => unwrapFirestoreRef(a)) : args
            const nextQuery = orig.apply(target, unwrappedArgs)
            return createResilientCollectionRef(nextQuery, colName, nextDev)
          } catch {
            return nextDev
          }
        }
      }

      return orig.bind(target)
    },
  })
}

function resolveDatabaseUrl(projectId: string): string {
  return (
    process.env.FIREBASE_DATABASE_URL ||
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    `https://${projectId}-default-rtdb.firebaseio.com`
  )
}

export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp()
  }

  const b64ServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_B64

  if (b64ServiceAccount) {
    try {
      const decodedJson = Buffer.from(b64ServiceAccount, 'base64').toString('utf-8')
      const credentials = JSON.parse(decodedJson)
      const projectId = credentials.project_id || DEFAULT_FIREBASE_PROJECT_ID
      adminApp = initializeApp({
        credential: cert(credentials),
        projectId,
        databaseURL: resolveDatabaseUrl(projectId),
      })
      return adminApp
    } catch {
      // Malformed FIREBASE_SERVICE_ACCOUNT_B64; fall through cleanly to projectId fallback
    }
  }

  const serviceAccount = getEnvOrLocalServiceAccount()
  if (serviceAccount) {
    try {
      const projectId = serviceAccount.project_id || DEFAULT_FIREBASE_PROJECT_ID
      adminApp = initializeApp({
        credential: cert(serviceAccount as any),
        projectId,
        databaseURL: resolveDatabaseUrl(projectId),
      })
      return adminApp
    } catch {
      // Proceed cleanly to projectId fallback init
    }
  }

  // Fallback for emulator suite and dev environments
  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    DEFAULT_FIREBASE_PROJECT_ID

  adminApp = initializeApp({
    projectId,
    databaseURL: resolveDatabaseUrl(projectId),
  })

  return adminApp
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp())
}

let initializedRealDb: Firestore | null = null

function getConfiguredRealFirestore(): Firestore {
  if (initializedRealDb) return initializedRealDb
  const db = getFirestore(getAdminApp())
  try {
    db.settings({ ignoreUndefinedProperties: true })
  } catch {
    // Firestore settings already locked in earlier module lifecycle
  }
  initializedRealDb = db
  return initializedRealDb
}

export function getAdminDb(): Firestore {
  if (isVitest || isLiveFirestoreUnavailable) {
    return devFirestoreInstance as unknown as Firestore
  }

  try {
    const realDb = getConfiguredRealFirestore()

    // Return a Proxy around the real Firestore that intercepts network crashes and falls back seamlessly
    return new Proxy(realDb, {
      get(target, prop, receiver) {
        if (isLiveFirestoreUnavailable) {
          return Reflect.get(devFirestoreInstance, prop)
        }

        const origMethod = Reflect.get(target, prop, receiver)
        if (typeof origMethod !== 'function') {
          return origMethod
        }

        if (prop === 'collection') {
          return (colName: string) => {
            if (isLiveFirestoreUnavailable) {
              return devFirestoreInstance.collection(colName)
            }
            const origCol = origMethod.call(target, colName)
            return createResilientCollectionRef(origCol, colName)
          }
        }

        if (prop === 'doc') {
          return (docPath: string) => {
            if (isLiveFirestoreUnavailable) {
              return devFirestoreInstance.doc(docPath)
            }
            const origDoc = origMethod.call(target, docPath)
            return createResilientDocRef(origDoc, docPath)
          }
        }

        if (prop === 'getAll') {
          return async (...docRefs: any[]) => {
            if (isLiveFirestoreUnavailable) {
              return devFirestoreInstance.getAll(...docRefs)
            }
            try {
              const rawRefs = docRefs.map((r) => unwrapFirestoreRef(r))
              return await Promise.race([
                origMethod.apply(target, rawRefs),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('Firestore getAll timed out (14 UNAVAILABLE)')), 2000)
                ),
              ])
            } catch (err: any) {
              if (isNetworkUnavailableError(err)) {
                triggerOfflineFallback(err)
                return devFirestoreInstance.getAll(
                  ...docRefs.map((r) =>
                    r?.[DEV_DOC_PATH] ? devFirestoreInstance.doc(r[DEV_DOC_PATH]) : r
                  )
                )
              }
              throw err
            }
          }
        }

        if (prop === 'batch') {
          return () => {
            if (isLiveFirestoreUnavailable) {
              return devFirestoreInstance.batch()
            }
            try {
              const origBatch = origMethod.call(target)
              const fallbackBatch = devFirestoreInstance.batch()
              return {
                set(docRef: any, data: any, options?: any) {
                  origBatch.set(unwrapFirestoreRef(docRef), data, options)
                  const devRef = docRef?.[DEV_DOC_PATH] ? devFirestoreInstance.doc(docRef[DEV_DOC_PATH]) : docRef
                  fallbackBatch.set(devRef, data, options)
                  return this
                },
                update(docRef: any, data: any) {
                  origBatch.update(unwrapFirestoreRef(docRef), data)
                  const devRef = docRef?.[DEV_DOC_PATH] ? devFirestoreInstance.doc(docRef[DEV_DOC_PATH]) : docRef
                  fallbackBatch.update(devRef, data)
                  return this
                },
                create(docRef: any, data: any) {
                  origBatch.create(unwrapFirestoreRef(docRef), data)
                  const devRef = docRef?.[DEV_DOC_PATH] ? devFirestoreInstance.doc(docRef[DEV_DOC_PATH]) : docRef
                  fallbackBatch.create(devRef, data)
                  return this
                },
                delete(docRef: any) {
                  origBatch.delete(unwrapFirestoreRef(docRef))
                  const devRef = docRef?.[DEV_DOC_PATH] ? devFirestoreInstance.doc(docRef[DEV_DOC_PATH]) : docRef
                  fallbackBatch.delete(devRef)
                  return this
                },
                async commit() {
                  if (isLiveFirestoreUnavailable) {
                    return fallbackBatch.commit()
                  }
                  try {
                    return await origBatch.commit()
                  } catch (err: any) {
                    if (isNetworkUnavailableError(err)) {
                      triggerOfflineFallback(err)
                      return fallbackBatch.commit()
                    }
                    throw err
                  }
                },
              }
            } catch {
              return devFirestoreInstance.batch()
            }
          }
        }

        if (prop === 'runTransaction') {
          return async <T>(updateFunction: any, transactionOptions?: { maxAttempts?: number }): Promise<T> => {
            if (isLiveFirestoreUnavailable) {
              return devFirestoreInstance.runTransaction(updateFunction)
            }
            try {
              const runner = async (realTx: any) => {
                const txProxy = {
                  get: (docRef: any) => realTx.get(unwrapFirestoreRef(docRef)),
                  set: (docRef: any, data: any, options?: any) => {
                    realTx.set(unwrapFirestoreRef(docRef), data, options)
                    return txProxy
                  },
                  update: (docRef: any, data: any) => {
                    realTx.update(unwrapFirestoreRef(docRef), data)
                    return txProxy
                  },
                  create: (docRef: any, data: any) => {
                    realTx.create(unwrapFirestoreRef(docRef), data)
                    return txProxy
                  },
                  delete: (docRef: any) => {
                    realTx.delete(unwrapFirestoreRef(docRef))
                    return txProxy
                  },
                }
                return updateFunction(txProxy)
              }
              return transactionOptions
                ? await origMethod.call(target, runner, transactionOptions)
                : await origMethod.call(target, runner)
            } catch (err: any) {
              if (isNetworkUnavailableError(err)) {
                triggerOfflineFallback(err)
                return devFirestoreInstance.runTransaction(updateFunction)
              }
              throw err
            }
          }
        }

        return origMethod.bind(target)
      },
    })
  } catch (err) {
    triggerOfflineFallback(err)
    return devFirestoreInstance as unknown as Firestore
  }
}

export function getAdminRtdb(): Database {
  return getDatabase(getAdminApp())
}

export function getAdminAppCheck(): AppCheck {
  return getAppCheck(getAdminApp())
}

export const adminDb = isVitest ? (devFirestoreInstance as unknown as Firestore) : getAdminDb()
export default { getAdminApp, getAdminAuth, getAdminDb, getAdminRtdb, adminDb }
