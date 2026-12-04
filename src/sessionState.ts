/**
 * Everything the tutorial knows about Apollo's and JBrowse's internal state is
 * in this file. The tutorial doesn't import jbrowse-plugin-apollo, so these
 * are duck-typed and every accessor tolerates missing properties. If Apollo's
 * internals change, this is the file to update.
 */
import {
  type AnyConfigurationModel,
  readConfObject,
} from '@jbrowse/core/configuration'
import type { AbstractSessionModel } from '@jbrowse/core/util'
import type { Theme } from '@mui/material'
import { when } from 'mobx'

import type { ChangeLike } from './changeEvents'
import {
  type GenomeLocation,
  type Rect,
  type SpotlightTarget,
  type VisibleBlock,
  blocksShowLocation,
  computeRegionRect,
} from './spotlight'

/** Track type added by jbrowse-plugin-apollo */
export const APOLLO_TRACK_TYPE = 'ApolloTrack'
export const APOLLO_SIX_FRAME_DISPLAY_TYPE = 'LinearApolloSixFrameDisplay'
/** Drawer widgets Apollo opens when a feature is clicked */
export const APOLLO_DETAILS_WIDGET_TYPES = new Set([
  'ApolloFeatureDetailsWidget',
  'ApolloTranscriptDetails',
])

/** Drawer widget the "Open track selector" button opens */
export const TRACK_SELECTOR_WIDGET_TYPE = 'HierarchicalTrackSelectorWidget'

/** Apollo makes a local track for each assembly with this ID */
export function apolloTrackId(assemblyName: string) {
  return `apollo_track_${assemblyName}`
}

interface ChangeManagerLike {
  recentChanges: ChangeLike[]
  undoneChanges: ChangeLike[]
}

interface ApolloDataStoreLike {
  /** Observable. Incremented after each change is applied. */
  changeCount: number
  changeManager: ChangeManagerLike
  /** Saves annotations in the browser. Assemblies without a server use it. */
  localDriver?: unknown
  /** The driver that saves this assembly's annotations */
  getBackendDriver?(assemblyName: string): unknown
  getFeature?(featureId: string): unknown
  deleteFeature?(featureId: string): void
  incrementChangeCount?(): void
}

interface TrackLike {
  type: string
  configuration: AnyConfigurationModel
  displays: {
    type: string
    /** Set on the six-frame display by "Show start codons" */
    showStartCodons?: boolean
    height?: number
    setHeight?: (height: number) => void
  }[]
}

export interface LinearGenomeViewLike {
  id: string
  type: string
  initialized?: boolean
  tracks: TrackLike[]
  showTrack(
    trackId: string,
    initialSnapshot?: Record<string, unknown>,
    displayInitialSnapshot?: Record<string, unknown>,
  ): unknown
  navToLocString(input: string, assemblyName?: string): Promise<void>
  setInit?(init: { assembly: string; loc?: string; tracks?: string[] }): void
  /** Opens the track selector in the drawer */
  activateTrackSelector?(): unknown
  /** The view's width in pixels */
  width?: number
  /** How far the view is scrolled, in pixels */
  offsetPx?: number
  bpToPx?(location: {
    refName: string
    coord: number
  }): { offsetPx: number } | undefined
  assemblyNames?: string[]
  /** Base pairs per pixel, smaller when zoomed in */
  bpPerPx?: number
  /** "Horizontally flip" sets `reversed` on every displayed region */
  displayedRegions?: { reversed?: boolean }[]
  /** The parts of the reference on screen now */
  dynamicBlocks?: { contentBlocks?: VisibleBlock[] }
}

interface WidgetLike {
  type: string
}

export type TutorialSession = AbstractSessionModel & {
  apolloDataStore?: ApolloDataStoreLike
  apolloSelectedFeature?: unknown
  activeWidgets?: Map<string, WidgetLike>
  theme?: Theme
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function getApolloDataStore(
  session: TutorialSession,
): ApolloDataStoreLike | undefined {
  const { apolloDataStore } = session
  if (
    isObject(apolloDataStore) &&
    typeof apolloDataStore.changeCount === 'number' &&
    isObject(apolloDataStore.changeManager)
  ) {
    return apolloDataStore
  }
  return undefined
}

export function getChangeStacks(session: TutorialSession) {
  const changeManager = getApolloDataStore(session)?.changeManager
  return {
    recentChanges: Array.isArray(changeManager?.recentChanges)
      ? changeManager.recentChanges
      : [],
    undoneChanges: Array.isArray(changeManager?.undoneChanges)
      ? changeManager.undoneChanges
      : [],
  }
}

export function getLinearGenomeViews(
  session: TutorialSession,
): LinearGenomeViewLike[] {
  return (session.views as unknown[]).filter(
    (view): view is LinearGenomeViewLike =>
      isObject(view) && view.type === 'LinearGenomeView',
  )
}

function getTrackId(track: TrackLike): string | undefined {
  try {
    return readConfObject(track.configuration, 'trackId') as string
  } catch {
    return undefined
  }
}

function getApolloTracks(session: TutorialSession) {
  return getLinearGenomeViews(session).flatMap((view) =>
    view.tracks.filter((track) => track.type === APOLLO_TRACK_TYPE),
  )
}

export function isApolloTrackShown(session: TutorialSession) {
  return getApolloTracks(session).length > 0
}

export function isSixFrameDisplayShown(session: TutorialSession) {
  return getApolloTracks(session).some((track) =>
    track.displays.some(
      (display) => display.type === APOLLO_SIX_FRAME_DISPLAY_TYPE,
    ),
  )
}

/** Whether a six-frame display of an Apollo track shows start codons */
export function isStartCodonsShown(session: TutorialSession) {
  return getApolloTracks(session).some((track) =>
    track.displays.some(
      (display) =>
        display.type === APOLLO_SIX_FRAME_DISPLAY_TYPE &&
        display.showStartCodons === true,
    ),
  )
}

export function isFeatureDetailsOpen(session: TutorialSession) {
  if (!session.apolloSelectedFeature) {
    return false
  }
  const widgets = session.activeWidgets
  if (!widgets) {
    return false
  }
  for (const widget of widgets.values()) {
    if (APOLLO_DETAILS_WIDGET_TYPES.has(widget.type)) {
      return true
    }
  }
  return false
}

function isWidgetOpen(session: TutorialSession, widgetType: string) {
  const widgets = session.activeWidgets
  if (!widgets) {
    return false
  }
  for (const widget of widgets.values()) {
    if (widget.type === widgetType) {
      return true
    }
  }
  return false
}

export function isTrackSelectorOpen(session: TutorialSession) {
  return isWidgetOpen(session, TRACK_SELECTOR_WIDGET_TYPE)
}

/** Whether a linear genome view has finished opening this assembly */
export function isAssemblyOpen(session: TutorialSession, assemblyName: string) {
  return getLinearGenomeViews(session).some(
    (view) =>
      view.initialized === true &&
      Array.isArray(view.assemblyNames) &&
      view.assemblyNames.includes(assemblyName),
  )
}

export function isTrackShown(session: TutorialSession, trackId: string) {
  return getLinearGenomeViews(session).some((view) =>
    view.tracks.some((track) => getTrackId(track) === trackId),
  )
}

/** Whether a view has been flipped with "Horizontally flip" */
export function isViewReversed(session: TutorialSession) {
  return getLinearGenomeViews(session).some(
    (view) =>
      Array.isArray(view.displayedRegions) &&
      view.displayedRegions.length > 0 &&
      view.displayedRegions.every((region) => region.reversed === true),
  )
}

/**
 * Whether a view shows a location, zoomed in to at most `maxBpPerPx` base
 * pairs per pixel. With `mode: 'contains'` all of the location must be on
 * screen, otherwise any part of it.
 */
export function isLocationShown(
  session: TutorialSession,
  location: GenomeLocation,
  {
    mode = 'overlaps',
    maxBpPerPx = Number.POSITIVE_INFINITY,
  }: { mode?: 'overlaps' | 'contains'; maxBpPerPx?: number } = {},
) {
  return getLinearGenomeViews(session).some((view) => {
    const blocks = view.dynamicBlocks?.contentBlocks
    return (
      typeof view.bpPerPx === 'number' &&
      view.bpPerPx <= maxBpPerPx &&
      Array.isArray(blocks) &&
      blocksShowLocation(blocks, location, mode)
    )
  })
}

/**
 * Close every view and drawer widget. JBrowse's view header reads the session
 * while it renders, so replacing the session while a view is still on screen
 * crashes JBrowse ("no session model found"). Closing the views first avoids
 * that.
 */
export function closeAllViews(session: TutorialSession) {
  const { views } = session as unknown as { views: unknown[] }
  // Copy first, since removing a view changes the array
  const toClose = [...views]
  for (const view of toClose) {
    session.removeView(view as Parameters<typeof session.removeView>[0])
  }
  ;(session as { hideAllWidgets?: () => void }).hideAllWidgets?.()
}

/** How long to wait for a new view to load its assembly */
const VIEW_INIT_TIMEOUT_MS = 30_000
/** How long to wait for the view to narrow after the drawer opens */
const VIEW_RESIZE_TIMEOUT_MS = 2000

/**
 * Navigate to the tutorial locus and show the Apollo track and evidence
 * tracks, reusing the first linear genome view if there is one. The first
 * evidence track (the genes) is made taller so the example gene is visible
 * without scrolling inside the track.
 */
export interface Scene {
  assemblyName: string
  /** A location string, such as "ctgA:1..12,000" */
  locus: string
  /** Shown below the Apollo track. The first is the gene track. */
  evidenceTrackIds: string[]
  /** Height in pixels for the gene track, or 0 for the default */
  geneTrackHeight: number
  /**
   * Open the track selector before showing the locus. Opening the drawer
   * narrows the view, so opening it later would cover part of the locus.
   */
  openTrackSelector?: boolean
}

export async function setUpScene(
  session: TutorialSession,
  {
    assemblyName,
    locus,
    evidenceTrackIds,
    geneTrackHeight,
    openTrackSelector = false,
  }: Scene,
) {
  const [geneTrackId] = evidenceTrackIds
  const trackIds = [apolloTrackId(assemblyName), ...evidenceTrackIds]
  const existingTrackIds = new Set(
    session.tracks.map((conf) => readConfObject(conf, 'trackId') as string),
  )
  const availableTrackIds = trackIds.filter((id) => existingTrackIds.has(id))

  let [view] = getLinearGenomeViews(session)
  view ??= session.addView(
    'LinearGenomeView',
    {},
  ) as unknown as LinearGenomeViewLike
  if (openTrackSelector && !isTrackSelectorOpen(session)) {
    const widthBefore = view.width
    view.activateTrackSelector?.()
    if (view.initialized) {
      // The view measures its new width after the drawer renders. Navigating
      // before then would fit the locus to the old, wider view. A floating
      // drawer doesn't change the width, so don't wait forever.
      const resizingView = view
      await when(() => resizingView.width !== widthBefore, {
        timeout: VIEW_RESIZE_TIMEOUT_MS,
      }).catch(() => {
        // Navigate anyway
      })
    }
  }
  if (!view.initialized && view.setInit) {
    // An empty view needs its assembly loaded before tracks can be shown
    view.setInit({ assembly: assemblyName, loc: locus })
    const initializedView = view
    await when(() => Boolean(initializedView.initialized), {
      timeout: VIEW_INIT_TIMEOUT_MS,
    })
  } else {
    await view.navToLocString(locus, assemblyName)
  }
  for (const trackId of availableTrackIds) {
    const isGeneTrack = trackId === geneTrackId && geneTrackHeight > 0
    const track = view.tracks.find((t) => getTrackId(t) === trackId)
    if (!track) {
      view.showTrack(
        trackId,
        {},
        isGeneTrack ? { heightPreConfig: geneTrackHeight } : {},
      )
      continue
    }
    const [display] = track.displays
    if (
      isGeneTrack &&
      display?.setHeight &&
      (display.height ?? 0) < geneTrackHeight
    ) {
      display.setHeight(geneTrackHeight)
    }
  }
}

// Spotlight targets. These read JBrowse's DOM, using the data-testid
// attributes JBrowse's own tests rely on where possible.

function toRect(element: Element | null | undefined): Rect | undefined {
  if (!element) {
    return undefined
  }
  const { left, top, width, height } = element.getBoundingClientRect()
  if (width === 0 || height === 0) {
    return undefined
  }
  return { left, top, width, height }
}

function byTestId(testId: string) {
  return `[data-testid="${CSS.escape(testId)}"]`
}

function regionRect(
  session: TutorialSession,
  trackId: string,
  location: GenomeLocation,
) {
  for (const view of getLinearGenomeViews(session)) {
    if (!view.bpToPx || view.offsetPx === undefined) {
      continue
    }
    const trackRect = toRect(
      document.querySelector(
        byTestId(`trackRenderingContainer-${view.id}-${trackId}`),
      ),
    )
    if (!trackRect) {
      continue
    }
    // bpToPx takes 0-based coordinates
    const start = view.bpToPx({
      refName: location.refName,
      coord: location.start - 1,
    })
    const end = view.bpToPx({ refName: location.refName, coord: location.end })
    if (!start || !end) {
      continue
    }
    const rect = computeRegionRect(
      trackRect,
      start.offsetPx,
      end.offsetPx,
      view.offsetPx,
    )
    if (rect) {
      return rect
    }
  }
  return
}

function rulerRect() {
  // The overview bar at the top of the view has its own rubberband_controls,
  // so look for the ruler inside the tracks container
  for (const tracksContainer of document.querySelectorAll(
    byTestId('tracksContainer'),
  )) {
    const rect = toRect(
      tracksContainer.querySelector(byTestId('rubberband_controls')),
    )
    if (rect) {
      return rect
    }
  }
  return
}

function apolloMenuRect() {
  const button = [...document.querySelectorAll('header button')].find(
    (element) => element.textContent.trim().toLowerCase() === 'apollo',
  )
  return toRect(button)
}

function trackMenuRect(session: TutorialSession, trackId: string) {
  for (const view of getLinearGenomeViews(session)) {
    // The menu button sits next to the track label's drag handle
    const dragHandle = document.querySelector(
      byTestId(`dragHandle-${view.id}-${trackId}`),
    )
    const rect = toRect(
      dragHandle?.parentElement?.querySelector(byTestId('track_menu_icon')),
    )
    if (rect) {
      return rect
    }
  }
  return
}

/** The first matching element that is on screen */
function firstVisibleRect(selector: string, within: ParentNode = document) {
  for (const element of within.querySelectorAll(selector)) {
    const rect = toRect(element)
    if (rect) {
      return rect
    }
  }
  return
}

function buttonWithText(within: ParentNode, text: string) {
  return [...within.querySelectorAll('button')].find(
    (button) => button.textContent.trim().toLowerCase() === text,
  )
}

/** The smallest rectangle that covers both */
function unionRect(a: Rect, b: Rect): Rect {
  const left = Math.min(a.left, b.left)
  const top = Math.min(a.top, b.top)
  const right = Math.max(a.left + a.width, b.left + b.width)
  const bottom = Math.max(a.top + a.height, b.top + b.height)
  return { left, top, width: right - left, height: bottom - top }
}

function assemblySelectorRect() {
  // Cover the assembly box and the "Open" button in the same form, which also
  // has the location box between them
  for (const field of document.querySelectorAll(
    byTestId('assembly-selector-textfield'),
  )) {
    const fieldRect = toRect(field)
    if (!fieldRect) {
      continue
    }
    let container = field.parentElement
    let openButton: HTMLButtonElement | undefined
    while (container && !openButton) {
      openButton = buttonWithText(container, 'open')
      container = container.parentElement
    }
    const buttonRect = toRect(openButton)
    return buttonRect ? unionRect(fieldRect, buttonRect) : fieldRect
  }
  return
}

function openTrackSelectorButtonRect() {
  for (const tracksContainer of document.querySelectorAll(
    byTestId('tracksContainer'),
  )) {
    const rect = toRect(buttonWithText(tracksContainer, 'open track selector'))
    if (rect) {
      return rect
    }
  }
  return
}

function trackSelectorEntryRect(trackId: string) {
  // The checkbox's test ID is "htsTrackEntry-<categories>,<trackId>"
  for (const checkbox of document.querySelectorAll(
    `[data-testid^="htsTrackEntry-"][data-testid$="${CSS.escape(`,${trackId}`)}"]`,
  )) {
    const rect = toRect(checkbox.closest('label') ?? checkbox.parentElement)
    if (rect) {
      return rect
    }
  }
  return
}

function fieldWithValueRect(value: string) {
  for (const input of document.querySelectorAll('input')) {
    if (input.value === value) {
      const rect = toRect(input.closest('.MuiFormControl-root') ?? input)
      if (rect) {
        return rect
      }
    }
  }
  return
}

/**
 * A column from the top of the ruler to the bottom of a track, over a region.
 * Falls back to the whole ruler if the region is off screen.
 */
function rulerRegionRect(
  session: TutorialSession,
  trackId: string,
  location: GenomeLocation,
) {
  const ruler = rulerRect()
  const trackRegion = regionRect(session, trackId, location)
  if (!ruler || !trackRegion) {
    return ruler
  }
  const top = Math.min(ruler.top, trackRegion.top)
  const bottom = Math.max(
    ruler.top + ruler.height,
    trackRegion.top + trackRegion.height,
  )
  return {
    left: trackRegion.left,
    top,
    width: trackRegion.width,
    height: bottom - top,
  }
}

/** Where a spotlight target is on screen now, if it is visible */
export function resolveSpotlightRect(
  session: TutorialSession,
  target: SpotlightTarget,
): Rect | undefined {
  switch (target.type) {
    case 'region': {
      return regionRect(session, target.trackId, target.location)
    }
    case 'ruler': {
      return rulerRect()
    }
    case 'rulerRegion': {
      return rulerRegionRect(session, target.trackId, target.location)
    }
    case 'apolloMenu': {
      return apolloMenuRect()
    }
    case 'trackMenu': {
      return trackMenuRect(session, target.trackId)
    }
    case 'assemblySelector': {
      return assemblySelectorRect()
    }
    case 'openTrackSelectorButton': {
      return openTrackSelectorButtonRect()
    }
    case 'trackSelectorEntry': {
      return trackSelectorEntryRect(target.trackId)
    }
    case 'locationSearch': {
      return firstVisibleRect(byTestId('autocomplete'))
    }
    case 'viewMenu': {
      return firstVisibleRect(byTestId('view_menu_icon'))
    }
    case 'zoomOut': {
      return firstVisibleRect(byTestId('zoom_out'))
    }
    case 'fieldWithValue': {
      return fieldWithValueRect(target.value)
    }
  }
}

/**
 * Whether a collapsible section with this title is open, such as
 * "Translation" in Apollo's transcript editor. Apollo keeps whether it's open
 * in React state, not in the session, so this reads the page.
 */
export function isSectionExpanded(title: string) {
  for (const element of document.querySelectorAll('[aria-expanded="true"]')) {
    if (element.textContent.trim() === title) {
      return true
    }
  }
  return false
}

/** Whether a menu, popover, or dialog is open over the page */
export function isPopupOpen() {
  return document.querySelector('.MuiModal-root:not(.MuiModal-hidden)') !== null
}
