import { Box } from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'
import { observer } from 'mobx-react'
import { useEffect, useState } from 'react'

import type { TutorialController } from '../TutorialController'
import {
  type TutorialSession,
  isPopupOpen,
  resolveSpotlightRect,
} from '../sessionState'
import {
  type Rect,
  type SpotlightTarget,
  inflateRect,
  rectsEqual,
} from '../spotlight'

/** Below the card (1250), above the JBrowse drawer (1200) and app bar */
const SPOTLIGHT_Z_INDEX = 1240
const PADDING_PX = 4

const pulse = keyframes`
  0% { opacity: 1; transform: scale(1); }
  70% { opacity: 0; transform: scale(1.06); }
  100% { opacity: 0; transform: scale(1.06); }
`

/**
 * Dims the page except the current step's target, with a pulsing outline
 * around it. It never blocks clicks (pointer-events: none), and it hides while
 * a menu or dialog is open so it doesn't cover them.
 */
export const Spotlight = observer(function Spotlight({
  session,
  controller,
}: {
  session: TutorialSession
  controller: TutorialController
}) {
  const { open, minimized, spotlightEnabled, stepComplete, settings } =
    controller
  const target =
    open && !minimized && spotlightEnabled && !stepComplete
      ? controller.currentStep?.spotlight?.(settings)
      : undefined
  // Steps build a new target object on each render, so the effect depends on
  // its contents instead
  const targetKey = target ? JSON.stringify(target) : undefined
  const [rect, setRect] = useState<Rect | undefined>()

  // Layout isn't observable (scrolling, zooming, resizing, tracks loading),
  // so follow the target every animation frame while there is one
  useEffect(() => {
    if (!targetKey) {
      return
    }
    const currentTarget = JSON.parse(targetKey) as SpotlightTarget
    let frame = 0
    let last: Rect | undefined
    const update = () => {
      const next = isPopupOpen()
        ? undefined
        : resolveSpotlightRect(session, currentTarget)
      if (!rectsEqual(last, next)) {
        last = next
        setRect(next)
      }
      frame = requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      setRect(undefined)
    }
  }, [session, targetKey])

  if (!targetKey || !rect) {
    return null
  }
  const { left, top, width, height } = inflateRect(rect, PADDING_PX)
  return (
    <Box
      aria-hidden
      data-testid="apollo-tutorial-spotlight"
      sx={(theme) => ({
        position: 'fixed',
        left,
        top,
        width,
        height,
        zIndex: SPOTLIGHT_Z_INDEX,
        pointerEvents: 'none',
        borderRadius: 1,
        boxShadow: `0 0 0 9999px ${alpha(theme.palette.common.black, 0.45)}`,
        outline: `2px solid ${theme.palette.secondary.main}`,
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: -4,
          borderRadius: 1,
          border: `3px solid ${theme.palette.secondary.main}`,
          animation: `${pulse} 1.8s ease-out infinite`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        },
      })}
    />
  )
})
