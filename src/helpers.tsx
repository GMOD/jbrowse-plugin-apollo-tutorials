// Building blocks for writing tutorials

import { Typography } from '@mui/material'
import type React from 'react'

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
