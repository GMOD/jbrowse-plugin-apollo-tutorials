// Building blocks for writing Apollo tutorials

import type { TutorialEvent } from '../integrations'
import type { Scene } from '../sessionState'
import type { SpotlightTarget } from '../spotlight'
import type { StepCompletion } from '../types'

import { type ApolloChangeEvent, isApolloEvent } from './integration'
import { apolloTrackId } from './sessionState'

/** The menu button of the Apollo track for this assembly */
export function apolloTrackMenu(assemblyName: string): SpotlightTarget {
  return { type: 'trackMenu', trackId: apolloTrackId(assemblyName) }
}

/** The "Apollo" menu in the top menu bar */
export function apolloMenu(): SpotlightTarget {
  return { type: 'menu', name: 'Apollo' }
}

/**
 * Whether the event is a new (not undone or redone) Apollo change of one of
 * these types
 */
export function isApolloChange(
  event: TutorialEvent,
  ...typeNames: string[]
): event is ApolloChangeEvent {
  return (
    isApolloEvent(event) &&
    event.kind === 'change' &&
    typeNames.includes(event.typeName)
  )
}

/**
 * A step completion that is done when an Apollo change, undo or redo matching
 * this is made
 */
export function apolloChange(
  matches: (event: ApolloChangeEvent) => boolean,
): StepCompletion {
  return {
    type: 'event',
    matches: (event) => isApolloEvent(event) && matches(event),
  }
}

/**
 * A scene with the assembly's Apollo track at the top and evidence tracks
 * below it
 */
export function apolloScene({
  assemblyName,
  locus,
  evidenceTrackIds,
  geneTrackHeight = 0,
  openTrackSelector,
}: {
  assemblyName: string
  /** A location string, such as "ctgA:1..12,000" */
  locus: string
  /** Shown below the Apollo track. The first is the gene track. */
  evidenceTrackIds: string[]
  /** Height in pixels for the gene track, or 0 for the default */
  geneTrackHeight?: number
  openTrackSelector?: boolean
}): Scene {
  const [geneTrackId] = evidenceTrackIds
  return {
    assemblyName,
    locus,
    trackIds: [apolloTrackId(assemblyName), ...evidenceTrackIds],
    trackHeights:
      geneTrackId && geneTrackHeight > 0
        ? { [geneTrackId]: geneTrackHeight }
        : {},
    openTrackSelector,
  }
}
