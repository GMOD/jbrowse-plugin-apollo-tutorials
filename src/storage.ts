import type { CreatedFeature } from './changeEvents'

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

function isCreatedFeature(value: unknown): value is CreatedFeature {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { assembly, refSeq, featureId } = value as Record<string, unknown>
  return (
    typeof assembly === 'string' &&
    typeof refSeq === 'string' &&
    typeof featureId === 'string'
  )
}

/** The top-level features each tutorial created, by tutorial ID */
export function getCreatedFeatures(
  storageKey: string,
): Record<string, CreatedFeature[]> {
  const value = readJson(storageKey)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }
  const result: Record<string, CreatedFeature[]> = {}
  for (const [tutorialId, features] of Object.entries(value)) {
    if (Array.isArray(features)) {
      result[tutorialId] = features.filter((f) => isCreatedFeature(f))
    }
  }
  return result
}

export function setCreatedFeatures(
  storageKey: string,
  createdFeatures: Record<string, CreatedFeature[]>,
) {
  writeJson(storageKey, createdFeatures)
}
