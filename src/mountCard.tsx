import { createJBrowseTheme } from '@jbrowse/core/ui/theme'
import { ThemeProvider } from '@mui/material/styles'
import { observer } from 'mobx-react'
import { createRoot } from 'react-dom/client'

import type { TutorialController } from './TutorialController'
import { CoachCard } from './components/CoachCard'
import { Spotlight } from './components/Spotlight'
import type { TutorialSession } from './sessionState'

const ThemedCard = observer(function ThemedCard({
  session,
  controller,
}: {
  session: TutorialSession
  controller: TutorialController
}) {
  // jbrowse-web sessions have an observable `theme`, so the card follows the
  // user's theme choice
  const theme = session.theme ?? createJBrowseTheme()
  return (
    <ThemeProvider theme={theme}>
      <Spotlight session={session} controller={controller} />
      <CoachCard controller={controller} />
    </ThemeProvider>
  )
})

/**
 * Render the card in its own React root outside JBrowse's view tree. Queuing
 * it as a JBrowse dialog would block Apollo's own dialogs, since JBrowse shows
 * one queued dialog at a time. Returns a function that unmounts it.
 */
export function mountCard(
  session: TutorialSession,
  controller: TutorialController,
) {
  const container = document.createElement('div')
  container.dataset.apolloTutorial = 'true'
  document.body.append(container)
  const root = createRoot(container)
  root.render(<ThemedCard session={session} controller={controller} />)
  return () => {
    root.unmount()
    container.remove()
  }
}
