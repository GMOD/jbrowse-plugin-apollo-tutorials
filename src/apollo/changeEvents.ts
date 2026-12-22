/**
 * The parts of an Apollo change the tutorial looks at. Apollo's change classes
 * have a `typeName`, and feature add/delete changes keep a list of `changes`
 * that each may have a `parentFeatureId`.
 */
export interface ChangeLike {
  typeName: string
  /** The assembly the change was made in */
  assembly?: string
  changes?: {
    parentFeatureId?: string
    /** Set on AddFeatureChange */
    addedFeature?: { _id?: unknown; refSeq?: unknown }
    /** Set on LocationStartChange, 0-based */
    newStart?: unknown
  }[]
}

/** A top-level feature (such as a gene) that a change added */
export interface CreatedFeature {
  assembly: string
  refSeq: string
  featureId: string
}

/** Whether a stored record is a CreatedFeature */
export function isCreatedFeature(value: unknown): value is CreatedFeature {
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

export type ChangeKind = 'change' | 'undo' | 'redo'

export interface ChangeEvent {
  kind: ChangeKind
  typeName: string
  /** True if every feature in the change is added to or removed from a parent */
  isChildFeature: boolean
  /**
   * Top-level features the change added. Empty for an undo, since undoing an
   * add removes the feature again.
   */
  createdFeatures: CreatedFeature[]
  /**
   * For a LocationStartChange, the 0-based starts it sets. For an undo, the
   * starts it moves away from.
   */
  newStarts: number[]
}

/** The top-level features an AddFeatureChange adds */
export function getCreatedFeatures(change: ChangeLike): CreatedFeature[] {
  const { assembly } = change
  if (change.typeName !== 'AddFeatureChange' || !assembly) {
    return []
  }
  const created: CreatedFeature[] = []
  for (const { parentFeatureId, addedFeature } of change.changes ?? []) {
    const featureId = addedFeature?._id
    const refSeq = addedFeature?.refSeq
    if (
      parentFeatureId === undefined &&
      typeof featureId === 'string' &&
      typeof refSeq === 'string'
    ) {
      created.push({ assembly, refSeq, featureId })
    }
  }
  return created
}

export interface ChangeHistorySnapshot {
  recent: number
  undone: number
  /** The change a redo would re-apply */
  undoneTop: ChangeLike | undefined
}

export function snapshotHistory(
  recentChanges: readonly ChangeLike[],
  undoneChanges: readonly ChangeLike[],
): ChangeHistorySnapshot {
  return {
    recent: recentChanges.length,
    undone: undoneChanges.length,
    undoneTop: undoneChanges.at(-1),
  }
}

/**
 * Apollo's ChangeManager keeps `recentChanges` and `undoneChanges` stacks.
 * After a new change, `recentChanges` grows and `undoneChanges` is cleared.
 * Undo moves the last change from `recentChanges` to `undoneChanges`, and redo
 * moves it back. Comparing the stacks before and after a change tells us which
 * of these happened. A redo and a new change made right after one undo leave
 * the stacks the same length, so the redone change is matched by identity.
 */
export function classifyChange(
  before: ChangeHistorySnapshot,
  recentChanges: readonly ChangeLike[],
  undoneChanges: readonly ChangeLike[],
): ChangeEvent | undefined {
  let kind: ChangeKind
  let change: ChangeLike | undefined
  if (undoneChanges.length > before.undone) {
    kind = 'undo'
    change = undoneChanges.at(-1)
  } else if (recentChanges.length > before.recent) {
    change = recentChanges.at(-1)
    kind =
      before.undoneTop !== undefined && change === before.undoneTop
        ? 'redo'
        : 'change'
  } else {
    return undefined
  }
  if (!change) {
    return undefined
  }
  const subChanges = change.changes ?? []
  return {
    kind,
    typeName: change.typeName,
    isChildFeature:
      subChanges.length > 0 &&
      subChanges.every((c) => c.parentFeatureId !== undefined),
    createdFeatures: kind === 'undo' ? [] : getCreatedFeatures(change),
    newStarts: subChanges
      .map((c) => c.newStart)
      .filter((start): start is number => typeof start === 'number'),
  }
}
