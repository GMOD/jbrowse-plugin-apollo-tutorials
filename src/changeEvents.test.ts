import { describe, expect, it } from '@jest/globals'

import {
  type ChangeLike,
  classifyChange,
  getCreatedFeatures,
  snapshotHistory,
} from './changeEvents'

const addGene: ChangeLike = {
  typeName: 'AddFeatureChange',
  assembly: 'asm1',
  changes: [{ addedFeature: { _id: 'gene1', refSeq: 'chr1' } }],
}
const addExon: ChangeLike = {
  typeName: 'AddFeatureChange',
  changes: [{ parentFeatureId: 'gene1' }],
}
const moveEnd: ChangeLike = { typeName: 'LocationEndChange' }

describe('classifyChange', () => {
  it('detects a new top-level change', () => {
    const before = snapshotHistory([], [])
    expect(classifyChange(before, [addGene], [])).toEqual({
      kind: 'change',
      typeName: 'AddFeatureChange',
      isChildFeature: false,
      createdFeatures: [
        { assembly: 'asm1', refSeq: 'chr1', featureId: 'gene1' },
      ],
      newStarts: [],
    })
  })

  it('reports the starts a location change sets', () => {
    const moveStart: ChangeLike = {
      typeName: 'LocationStartChange',
      changes: [{ newStart: 99 }],
    }
    const before = snapshotHistory([addGene], [])
    expect(classifyChange(before, [addGene, moveStart], [])).toMatchObject({
      kind: 'change',
      typeName: 'LocationStartChange',
      newStarts: [99],
    })
  })

  it('reports no created features when an add is undone', () => {
    const before = snapshotHistory([addGene], [])
    expect(classifyChange(before, [], [addGene])).toMatchObject({
      kind: 'undo',
      createdFeatures: [],
    })
  })

  it('detects a child feature being added', () => {
    const before = snapshotHistory([addGene], [])
    expect(classifyChange(before, [addGene, addExon], [])).toMatchObject({
      kind: 'change',
      isChildFeature: true,
    })
  })

  it('detects an undo', () => {
    const before = snapshotHistory([addGene, moveEnd], [])
    expect(classifyChange(before, [addGene], [moveEnd])).toMatchObject({
      kind: 'undo',
      typeName: 'LocationEndChange',
    })
  })

  it('detects a redo even when it empties the undo stack', () => {
    const before = snapshotHistory([addGene], [moveEnd])
    expect(classifyChange(before, [addGene, moveEnd], [])).toMatchObject({
      kind: 'redo',
      typeName: 'LocationEndChange',
    })
  })

  it('treats a new change made after an undo as a change, not a redo', () => {
    const before = snapshotHistory([addGene], [moveEnd])
    const newMove: ChangeLike = { typeName: 'LocationEndChange' }
    expect(classifyChange(before, [addGene, newMove], [])).toMatchObject({
      kind: 'change',
    })
  })

  it('ignores changes that are not added to the history', () => {
    const before = snapshotHistory([addGene], [])
    expect(classifyChange(before, [addGene], [])).toBeUndefined()
  })
})

describe('getCreatedFeatures', () => {
  it('lists only top-level features from AddFeatureChange', () => {
    const addTwo: ChangeLike = {
      typeName: 'AddFeatureChange',
      assembly: 'asm1',
      changes: [
        { addedFeature: { _id: 'gene1', refSeq: 'chr1' } },
        {
          parentFeatureId: 'gene1',
          addedFeature: { _id: 'mrna1', refSeq: 'chr1' },
        },
        { addedFeature: { _id: 'gene2', refSeq: 'chr2' } },
      ],
    }
    expect(getCreatedFeatures(addTwo).map((f) => f.featureId)).toEqual([
      'gene1',
      'gene2',
    ])
  })

  it('ignores other change types and changes without an assembly', () => {
    expect(getCreatedFeatures(moveEnd)).toEqual([])
    expect(getCreatedFeatures({ ...addGene, assembly: undefined })).toEqual([])
    expect(
      getCreatedFeatures({ ...addGene, typeName: 'DeleteFeatureChange' }),
    ).toEqual([])
  })
})
