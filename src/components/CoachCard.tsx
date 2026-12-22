import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CloseIcon from '@mui/icons-material/Close'
import HighlightIcon from '@mui/icons-material/Highlight'
import ListIcon from '@mui/icons-material/List'
import MinimizeIcon from '@mui/icons-material/Minimize'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import SchoolIcon from '@mui/icons-material/School'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'
import {
  Box,
  Button,
  Checkbox,
  Fab,
  FormControlLabel,
  IconButton,
  LinearProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Tooltip,
  Typography,
} from '@mui/material'
import { observer } from 'mobx-react'
import { useState } from 'react'

import type { TutorialController } from '../TutorialController'
import type { TutorialStep } from '../types'

/**
 * Above the JBrowse drawer (1200) but below MUI modals and menus (1300), so
 * dialogs and context menus open on top of the card
 */
const CARD_Z_INDEX = 1250
const TITLE_ID = 'tutorial-title'

type Side = 'left' | 'right'

export const CoachCard = observer(function CoachCard({
  controller,
}: {
  controller: TutorialController
}) {
  const [side, setSide] = useState<Side>('left')
  if (!controller.open) {
    return null
  }
  const {
    tutorial,
    currentStep: step,
    stepIndex,
    steps,
    dontShowAgain,
  } = controller
  const position = { position: 'fixed', bottom: 16, [side]: 16 } as const

  if (controller.minimized) {
    return (
      <Fab
        variant="extended"
        color="primary"
        size="medium"
        sx={{ ...position, zIndex: CARD_Z_INDEX }}
        onClick={() => {
          controller.setMinimized(false)
        }}
      >
        <SchoolIcon sx={{ mr: 1 }} />
        {step ? `Tutorial ${stepIndex + 1}/${steps.length}` : 'Tutorials'}
      </Fab>
    )
  }

  return (
    <Paper
      elevation={8}
      role="dialog"
      aria-modal="false"
      aria-labelledby={TITLE_ID}
      data-testid="tutorial-card"
      sx={{
        ...position,
        zIndex: CARD_Z_INDEX,
        width: 360,
        maxWidth: 'calc(100vw - 32px)',
        overflow: 'hidden',
      }}
    >
      {step ? (
        <LinearProgress
          variant="determinate"
          value={((stepIndex + 1) / steps.length) * 100}
        />
      ) : null}
      <Box sx={{ display: 'flex', alignItems: 'center', px: 2, pt: 1 }}>
        <Typography variant="overline" noWrap sx={{ flexGrow: 1 }}>
          {tutorial && step
            ? `${tutorial.title} · ${stepIndex + 1} of ${steps.length}`
            : 'Tutorials'}
        </Typography>
        {step?.spotlight?.(controller.settings) ? (
          <Tooltip
            title={
              controller.spotlightEnabled ? 'Hide highlight' : 'Show highlight'
            }
          >
            <IconButton
              size="small"
              aria-label={
                controller.spotlightEnabled
                  ? 'Hide highlight'
                  : 'Show highlight'
              }
              aria-pressed={controller.spotlightEnabled}
              color={controller.spotlightEnabled ? 'secondary' : 'default'}
              onClick={() => {
                controller.setSpotlightEnabled(!controller.spotlightEnabled)
              }}
            >
              <HighlightIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : null}
        {step && tutorial ? (
          <Tooltip
            title={
              controller.hasCreatedRecords(tutorial.id)
                ? 'Start over (deletes what you made in this tutorial)'
                : 'Start over'
            }
          >
            <span>
              <IconButton
                size="small"
                aria-label="Start this tutorial over"
                disabled={controller.restarting}
                onClick={() => {
                  controller.restart(tutorial.id)
                }}
              >
                <RestartAltIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        ) : null}
        {step && controller.hasTutorialList ? (
          <Tooltip title="All tutorials">
            <IconButton
              size="small"
              aria-label="Show all tutorials"
              onClick={() => {
                controller.showList()
              }}
            >
              <ListIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : null}
        <Tooltip title="Move to other side">
          <IconButton
            size="small"
            aria-label="Move tutorial to other side"
            onClick={() => {
              setSide(side === 'left' ? 'right' : 'left')
            }}
          >
            <SwapHorizIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Minimize">
          <IconButton
            size="small"
            aria-label="Minimize tutorial"
            onClick={() => {
              controller.setMinimized(true)
            }}
          >
            <MinimizeIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Close">
          <IconButton
            size="small"
            aria-label="Close tutorial"
            onClick={() => {
              controller.close()
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      <CardBody controller={controller} step={step} />
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          px: 2,
          pb: 1,
          gap: 1,
        }}
      >
        <FormControlLabel
          sx={{ flexGrow: 1 }}
          control={
            <Checkbox
              size="small"
              checked={dontShowAgain}
              onChange={(event) => {
                controller.setDontShowAgain(event.target.checked)
              }}
            />
          }
          label={<Typography variant="body2">Don&apos;t show again</Typography>}
        />
        {step && !controller.restarting ? (
          <StepButtons controller={controller} step={step} />
        ) : null}
      </Box>
    </Paper>
  )
})

const CardBody = observer(function CardBody({
  controller,
  step,
}: {
  controller: TutorialController
  step: TutorialStep | undefined
}) {
  if (controller.restarting) {
    return (
      <Box sx={{ px: 2, pb: 1 }} role="status">
        <Typography id={TITLE_ID} variant="h6" sx={{ mb: 1 }}>
          Starting over
        </Typography>
        <Typography variant="body2" sx={{ mb: 1 }}>
          {controller.tutorialId &&
          controller.hasCreatedRecords(controller.tutorialId)
            ? 'Deleting what you made in this tutorial and opening a fresh session…'
            : 'Opening a fresh session…'}
        </Typography>
        <LinearProgress />
      </Box>
    )
  }
  if (step) {
    return <StepContent controller={controller} step={step} />
  }
  return <TutorialList controller={controller} />
})

const StepContent = observer(function StepContent({
  controller,
  step,
}: {
  controller: TutorialController
  step: TutorialStep
}) {
  const { Body } = step
  return (
    <Box sx={{ px: 2, pb: 1 }}>
      <Typography id={TITLE_ID} variant="h6" sx={{ mb: 1 }}>
        {step.title}
      </Typography>
      <Body
        settings={controller.settings}
        setUpScene={() => {
          controller.setUpScene()
        }}
        close={() => {
          controller.close()
        }}
      />
      {controller.stepComplete ? (
        <Box
          role="status"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            mt: 1,
            color: 'success.main',
          }}
        >
          <CheckCircleIcon fontSize="small" />
          <Typography variant="body2">Done!</Typography>
        </Box>
      ) : null}
    </Box>
  )
})

const StepButtons = observer(function StepButtons({
  controller,
  step,
}: {
  controller: TutorialController
  step: TutorialStep
}) {
  const { completion } = step
  const { stepComplete } = controller
  const nextLabel =
    step.nextLabel ??
    (completion.type === 'manual' || stepComplete ? 'Next' : 'Skip')
  return (
    <>
      <Button
        size="small"
        disabled={controller.stepIndex === 0}
        onClick={() => {
          controller.back()
        }}
      >
        Back
      </Button>
      <Button
        size="small"
        variant={
          completion.type === 'manual' || stepComplete ? 'contained' : 'text'
        }
        onClick={() => {
          controller.next()
        }}
      >
        {nextLabel}
      </Button>
    </>
  )
})

const TutorialList = observer(function TutorialList({
  controller,
}: {
  controller: TutorialController
}) {
  return (
    <Box sx={{ px: 2, pb: 1 }}>
      <Typography id={TITLE_ID} variant="h6" sx={{ mb: 1 }}>
        Choose a tutorial
      </Typography>
      {controller.tutorials.length === 0 ? (
        <Typography variant="body2">No tutorials are available.</Typography>
      ) : (
        <List
          dense
          disablePadding
          sx={{ maxHeight: '50vh', overflowY: 'auto' }}
        >
          {controller.tutorials.map((tutorial) => {
            const completed = controller.isCompleted(tutorial.id)
            return (
              <ListItemButton
                key={tutorial.id}
                data-testid={`tutorial-choice-${tutorial.id}`}
                onClick={() => {
                  controller.start(tutorial.id)
                }}
                sx={{ borderRadius: 1, alignItems: 'flex-start' }}
              >
                <ListItemIcon sx={{ minWidth: 32, mt: 1 }}>
                  {completed ? (
                    <CheckCircleIcon
                      fontSize="small"
                      color="success"
                      titleAccess="Finished"
                    />
                  ) : (
                    <SchoolIcon fontSize="small" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={tutorial.title}
                  secondary={`${tutorial.description} ${tutorial.steps.length} steps.${
                    controller.hasCreatedRecords(tutorial.id)
                      ? ' Starting it again deletes what you made in it.'
                      : ''
                  }`}
                />
              </ListItemButton>
            )
          })}
        </List>
      )}
    </Box>
  )
})
