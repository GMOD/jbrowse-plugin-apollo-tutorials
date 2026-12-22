import type { CreatedRecords } from './integrations'

// localStorage can be missing or throw (private windows, blocked site data),
// so every access is guarded and falls back to "not dismissed"

export function isDismissed(storageKey: string): boolean {
  try {
    return globalThis.localStorage.getItem(storageKey) === 'true'
  } catch {
    return false
  }
}

export function setDismissed(storageKey: string, dismissed: boolean) {
  try {
    if (dismissed) {
      globalThis.localStorage.setItem(storageKey, 'true')
    } else {
      globalThis.localStorage.removeItem(storageKey)
    }
  } catch {
    // Nothing to do, the tutorial will just show again next visit
  }
}

/** IDs of the tutorials the user has finished */
export function getCompletedTutorials(storageKey: string): string[] {
  try {
    const value: unknown = JSON.parse(
      globalThis.localStorage.getItem(storageKey) ?? '[]',
    )
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === 'string')
      : []
  } catch {
    return []
  }
}

export function setCompletedTutorials(storageKey: string, ids: string[]) {
  try {
    globalThis.localStorage.setItem(storageKey, JSON.stringify(ids))
  } catch {
    // Nothing to do, the tutorial list just won't show it as finished
  }
}

function readJson(storageKey: string): unknown {
  try {
    return JSON.parse(globalThis.localStorage.getItem(storageKey) ?? 'null')
  } catch {
    return null
  }
}

function writeJson(storageKey: string, value: unknown) {
  try {
    globalThis.localStorage.setItem(storageKey, JSON.stringify(value))
  } catch {
    // Nothing to do, restarting a tutorial just won't know about it
  }
}

/** IDs of the tutorials the user has started at least once */
export function getStartedTutorials(storageKey: string): string[] {
  const value = readJson(storageKey)
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : []
}

export function setStartedTutorials(storageKey: string, ids: string[]) {
  writeJson(storageKey, ids)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * What each tutorial created, by tutorial ID and then integration source. Only
 * the shape is checked here. Each integration checks its own records when it
 * cleans them up.
 */
export function getCreatedRecords(
  storageKey: string,
): Record<string, CreatedRecords> {
  const value = readJson(storageKey)
  if (!isPlainObject(value)) {
    return {}
  }
  const result: Record<string, CreatedRecords> = {}
  for (const [tutorialId, bySource] of Object.entries(value)) {
    if (!isPlainObject(bySource)) {
      continue
    }
    const records: CreatedRecords = {}
    for (const [source, list] of Object.entries(bySource)) {
      if (Array.isArray(list) && list.length > 0) {
        records[source] = list
      }
    }
    result[tutorialId] = records
  }
  return result
}

export function setCreatedRecords(
  storageKey: string,
  created: Record<string, CreatedRecords>,
) {
  writeJson(storageKey, created)
}
