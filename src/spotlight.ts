/**
 * What a step can spotlight. These are resolved to an on-screen rectangle by
 * `resolveSpotlightRect` in sessionState.ts, the only code that knows about
 * JBrowse's DOM.
 */
export type SpotlightTarget =
  /** Part of a track covering a genomic region, e.g. one gene */
  | { type: 'region'; trackId: string; location: GenomeLocation }
  /** The ruler at the top of the linear genome view */
  | { type: 'ruler' }
  /**
   * The part of the ruler over a region, extended down through a track, so it
   * shows where to drag on the ruler and what that covers in the track
   */
  | { type: 'rulerRegion'; trackId: string; location: GenomeLocation }
  /** The "Apollo" menu in the top menu bar */
  | { type: 'apolloMenu' }
  /** The menu button in a track's label */
  | { type: 'trackMenu'; trackId: string }
  /** The assembly box and "Open" button in an empty view */
  | { type: 'assemblySelector' }
  /** The "Open track selector" button in a view with no tracks */
  | { type: 'openTrackSelectorButton' }
  /** A track's row in the track selector */
  | { type: 'trackSelectorEntry'; trackId: string }
  /** The location search box in a view's toolbar */
  | { type: 'locationSearch' }
  /** The ☰ menu button at the top left of a view */
  | { type: 'viewMenu' }
  /** The zoom-out button in a view's toolbar */
  | { type: 'zoomOut' }
  /**
   * A text field showing this value, such as an exon coordinate in Apollo's
   * transcript editor. Once the user changes the value the target is gone.
   */
  | { type: 'fieldWithValue'; value: string }

export interface GenomeLocation {
  refName: string
  /** 1-based, inclusive, as users write locations */
  start: number
  end: number
}

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Parse a location like "ctgA:1050..9000" or "ctgA:1,050-9,000". Returns
 * undefined for an empty or invalid string.
 */
export function parseLocation(location: string): GenomeLocation | undefined {
  const match = /^\s*(.+):([\d,]+)(?:\.\.|-)([\d,]+)\s*$/.exec(location)
  if (!match) {
    return undefined
  }
  const [, refName, startText, endText] = match
  if (!refName || !startText || !endText) {
    return undefined
  }
  const start = Number.parseInt(startText.replaceAll(',', ''), 10)
  const end = Number.parseInt(endText.replaceAll(',', ''), 10)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return undefined
  }
  return { refName, start, end }
}

/**
 * The part of a track's on-screen box that covers a region. `startPx` and
 * `endPx` are the region's pixel offsets in the view (from the view's
 * `bpToPx`), and `viewOffsetPx` is how far the view is scrolled. The result
 * is clipped to the track, and undefined if the region is off screen.
 */
export function computeRegionRect(
  trackRect: Rect,
  startPx: number,
  endPx: number,
  viewOffsetPx: number,
): Rect | undefined {
  const trackRight = trackRect.left + trackRect.width
  const left = Math.max(
    trackRect.left,
    trackRect.left + Math.min(startPx, endPx) - viewOffsetPx,
  )
  const right = Math.min(
    trackRight,
    trackRect.left + Math.max(startPx, endPx) - viewOffsetPx,
  )
  if (right <= left) {
    return undefined
  }
  return {
    left,
    top: trackRect.top,
    width: right - left,
    height: trackRect.height,
  }
}

/** Grow a rectangle on every side, so the outline doesn't hug the target */
export function inflateRect(rect: Rect, by: number): Rect {
  return {
    left: rect.left - by,
    top: rect.top - by,
    width: rect.width + by * 2,
    height: rect.height + by * 2,
  }
}

export function rectsEqual(a?: Rect, b?: Rect) {
  if (!a || !b) {
    return a === b
  }
  return (
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  )
}

/** A stretch of the reference shown in a view, in 0-based half-open coordinates */
export interface VisibleBlock {
  refName: string
  start: number
  end: number
}

/**
 * Whether the blocks a view shows include part of a location (`'overlaps'`) or
 * all of it (`'contains'`). The location is 1-based and inclusive, as users
 * write it.
 */
export function blocksShowLocation(
  blocks: readonly VisibleBlock[],
  location: GenomeLocation,
  mode: 'overlaps' | 'contains',
): boolean {
  const onRef = blocks.filter((block) => block.refName === location.refName)
  if (onRef.length === 0) {
    return false
  }
  const start = location.start - 1
  const { end } = location
  if (mode === 'overlaps') {
    return onRef.some((block) => block.start < end && block.end > start)
  }
  const shownStart = Math.min(...onRef.map((block) => block.start))
  const shownEnd = Math.max(...onRef.map((block) => block.end))
  return shownStart <= start && shownEnd >= end
}
