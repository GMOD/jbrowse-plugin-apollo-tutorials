import { describe, expect, it } from '@jest/globals'

import {
  blocksShowLocation,
  computeRegionRect,
  inflateRect,
  parseLocation,
  rectsEqual,
  rectsOverlap,
} from './spotlight'

describe('parseLocation', () => {
  it('parses ".." and "-" separated locations with commas', () => {
    expect(parseLocation('ctgA:1050..9000')).toEqual({
      refName: 'ctgA',
      start: 1050,
      end: 9000,
    })
    expect(parseLocation('TTRE_chr2:19,010,000-19,012,000')).toEqual({
      refName: 'TTRE_chr2',
      start: 19_010_000,
      end: 19_012_000,
    })
  })

  it('keeps colons in the reference name', () => {
    expect(parseLocation('chr1:alt:5..10')).toMatchObject({
      refName: 'chr1:alt',
    })
  })

  it('rejects empty, malformed, and reversed locations', () => {
    expect(parseLocation('')).toBeUndefined()
    expect(parseLocation('ctgA')).toBeUndefined()
    expect(parseLocation('ctgA:9000..1050')).toBeUndefined()
  })
})

describe('computeRegionRect', () => {
  const track = { left: 100, top: 50, width: 800, height: 200 }

  it('places the region relative to the scrolled view', () => {
    expect(computeRegionRect(track, 300, 500, 200)).toEqual({
      left: 200,
      top: 50,
      width: 200,
      height: 200,
    })
  })

  it('clips the region to the track', () => {
    expect(computeRegionRect(track, 0, 2000, 0)).toEqual(track)
  })

  it('handles reversed (flipped) pixel coordinates', () => {
    expect(computeRegionRect(track, 500, 300, 200)).toMatchObject({
      left: 200,
      width: 200,
    })
  })

  it('returns undefined when the region is scrolled out of view', () => {
    expect(computeRegionRect(track, 0, 100, 500)).toBeUndefined()
  })
})

describe('rect helpers', () => {
  it('inflates on every side', () => {
    expect(inflateRect({ left: 10, top: 10, width: 5, height: 5 }, 2)).toEqual({
      left: 8,
      top: 8,
      width: 9,
      height: 9,
    })
  })

  it('checks whether rects share any area', () => {
    const track = { left: 0, top: 100, width: 800, height: 60 }
    // A control drawn over the track's bottom right corner
    expect(
      rectsOverlap(track, { left: 700, top: 140, width: 90, height: 20 }),
    ).toBe(true)
    // The same control on the next track down
    expect(
      rectsOverlap(track, { left: 700, top: 170, width: 90, height: 20 }),
    ).toBe(false)
    // Edges that only touch don't overlap
    expect(
      rectsOverlap(track, { left: 800, top: 100, width: 10, height: 10 }),
    ).toBe(false)
  })

  it('compares rects to the nearest pixel', () => {
    const rect = { left: 1, top: 2, width: 3, height: 4 }
    expect(rectsEqual(rect, { ...rect, left: 1.2 })).toBe(true)
    expect(rectsEqual(rect, { ...rect, left: 2 })).toBe(false)
    expect(rectsEqual(rect)).toBe(false)
    expect(rectsEqual()).toBe(true)
  })
})

describe('blocksShowLocation', () => {
  const blocks = [{ refName: 'chr2', start: 99, end: 200 }]

  it('checks for overlap using 1-based inclusive locations', () => {
    const location = { refName: 'chr2', start: 200, end: 300 }
    expect(blocksShowLocation(blocks, location, 'overlaps')).toBe(true)
    const after = { refName: 'chr2', start: 201, end: 300 }
    expect(blocksShowLocation(blocks, after, 'overlaps')).toBe(false)
  })

  it('checks that the whole location is shown', () => {
    const inside = { refName: 'chr2', start: 100, end: 200 }
    expect(blocksShowLocation(blocks, inside, 'contains')).toBe(true)
    const partly = { refName: 'chr2', start: 99, end: 200 }
    expect(blocksShowLocation(blocks, partly, 'contains')).toBe(false)
  })

  it('ignores blocks on other reference sequences', () => {
    const location = { refName: 'chr1', start: 100, end: 150 }
    expect(blocksShowLocation(blocks, location, 'overlaps')).toBe(false)
    expect(blocksShowLocation([], location, 'contains')).toBe(false)
  })
})
