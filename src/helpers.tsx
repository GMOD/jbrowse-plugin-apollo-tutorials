// Building blocks for writing tutorials

import { Typography } from '@mui/material'
import type React from 'react'

import type { ChangeEvent } from './changeEvents'
import { apolloTrackId } from './sessionState'
import type { SpotlightTarget } from './spotlight'

/** The menu button of the Apollo track for this assembly */
export function apolloTrackMenu(assemblyName: string): SpotlightTarget {
  return { type: 'trackMenu', trackId: apolloTrackId(assemblyName) }
}

/** Whether the event is a new (not undone or redone) change of these types */
export function isChange(event: ChangeEvent, ...typeNames: string[]) {
  return event.kind === 'change' && typeNames.includes(event.typeName)
}

export function Paragraph({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="body2" sx={{ mb: 1 }}>
      {children}
    </Typography>
  )
}

/** A UI label the user should look for, such as a menu item */
export function Label({ children }: { children: React.ReactNode }) {
  return <strong>&ldquo;{children}&rdquo;</strong>
}
