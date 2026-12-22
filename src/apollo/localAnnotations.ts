/**
 * Deletes annotations a tutorial created. Like apollo/sessionState.ts, this depends
 * on Apollo's internals: how its LocalDriver saves annotations in the browser.
 * If Apollo changes that, update this file.
 *
 * Apollo keeps one IndexedDB database per assembly, named
 * `Apollo-<assembly>`. Top-level features are stored in `features-<refSeq>`,
 * keyed by feature ID, and their check results in `checkresults-<refSeq>`,
 * which has a `featureId` index. Deleting a feature here does what Apollo's
 * LocalDriver does for a DeleteFeatureChange, without adding to the change log
 * or the undo history. Apollo doesn't make its change classes available to
 * other plugins, so submitting a DeleteFeatureChange isn't possible.
 */
import type { TutorialSession } from '../sessionState'

import type { CreatedFeature } from './changeEvents'
import { getApolloDataStore } from './sessionState'

function promisifyRequest<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.addEventListener('success', () => {
      resolve(request.result)
    })
    request.addEventListener('error', () => {
      reject(request.error ?? new Error('IndexedDB request failed'))
    })
  })
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.addEventListener('complete', () => {
      resolve()
    })
    transaction.addEventListener('error', () => {
      reject(transaction.error ?? new Error('IndexedDB transaction failed'))
    })
    transaction.addEventListener('abort', () => {
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
    })
  })
}

/**
 * Open a database only if it already exists. Opening without a version never
 * blocks Apollo's own open connections.
 */
function openExistingDatabase(name: string) {
  return new Promise<{ db?: IDBDatabase }>((resolve, reject) => {
    const request = indexedDB.open(name)
    let created = false
    request.addEventListener('upgradeneeded', () => {
      // The database didn't exist. Abort so it isn't created empty.
      created = true
      request.transaction?.abort()
    })
    request.addEventListener('success', () => {
      resolve({ db: request.result })
    })
    request.addEventListener('error', () => {
      if (created) {
        resolve({})
      } else {
        reject(request.error ?? new Error(`Could not open ${name}`))
      }
    })
  })
}

async function deleteFromDatabase(
  assembly: string,
  features: readonly CreatedFeature[],
) {
  const { db } = await openExistingDatabase(`Apollo-${assembly}`)
  if (!db) {
    return
  }
  try {
    const storeNames = new Set(db.objectStoreNames)
    const stores = [
      ...new Set(
        features.flatMap(({ refSeq }) => [
          `features-${refSeq}`,
          `checkresults-${refSeq}`,
        ]),
      ),
    ].filter((storeName) => storeNames.has(storeName))
    if (stores.length === 0) {
      return
    }
    const transaction = db.transaction(stores, 'readwrite')
    const done = transactionDone(transaction)
    const deletions: Promise<unknown>[] = []
    for (const { refSeq, featureId } of features) {
      if (storeNames.has(`features-${refSeq}`)) {
        deletions.push(
          promisifyRequest(
            transaction.objectStore(`features-${refSeq}`).delete(featureId),
          ),
        )
      }
      const checkStoreName = `checkresults-${refSeq}`
      if (storeNames.has(checkStoreName)) {
        const index = transaction.objectStore(checkStoreName).index('featureId')
        deletions.push(
          promisifyRequest(index.getAllKeys(IDBKeyRange.only(featureId))).then(
            (keys) =>
              Promise.all(
                keys.map((key) =>
                  promisifyRequest(
                    transaction.objectStore(checkStoreName).delete(key),
                  ),
                ),
              ),
          ),
        )
      }
    }
    await Promise.all(deletions)
    await done
  } finally {
    db.close()
  }
}

/**
 * Delete these top-level features (and everything in them) from the browser's
 * saved annotations and from what Apollo has loaded. Features that no longer
 * exist are skipped. Assemblies on a collaboration server are never touched.
 */
export async function deleteLocalFeatures(
  session: TutorialSession,
  features: readonly CreatedFeature[],
) {
  const dataStore = getApolloDataStore(session)
  if (!dataStore || features.length === 0) {
    return
  }
  const byAssembly = new Map<string, CreatedFeature[]>()
  for (const feature of features) {
    const list = byAssembly.get(feature.assembly) ?? []
    list.push(feature)
    byAssembly.set(feature.assembly, list)
  }
  for (const [assembly, assemblyFeatures] of byAssembly) {
    const { localDriver } = dataStore
    const driver = dataStore.getBackendDriver?.(assembly)
    if (!localDriver || driver !== localDriver) {
      continue
    }
    await deleteFromDatabase(assembly, assemblyFeatures)
    for (const { featureId } of assemblyFeatures) {
      if (dataStore.getFeature?.(featureId)) {
        dataStore.deleteFeature?.(featureId)
      }
    }
  }
  dataStore.incrementChangeCount?.()
}
