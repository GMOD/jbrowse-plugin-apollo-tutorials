/**
 * A tutorial plugin written by hand, with no build step, for trying the
 * Tutorials plugin in a JBrowse without Apollo. See example/README.md.
 *
 * A real tutorial plugin should import `registerTutorials` and the session
 * checks (`isAssemblyOpen`, `isTrackShown`, ...) from
 * `jbrowse-plugin-tutorials` and bundle them (see the main README). This file
 * can't import, so it adds to the extension point directly and checks the
 * session itself.
 */
;(function () {
  const ASSEMBLY = 'volvox'
  const LOCUS = 'ctgA:1..12,000'
  const GENE_TRACK = 'gff3tabix_genes'

  function linearViews(session) {
    return session.views.filter((view) => view.type === 'LinearGenomeView')
  }

  function isAssemblyOpen(session) {
    return linearViews(session).some(
      (view) => view.initialized && view.assemblyNames.includes(ASSEMBLY),
    )
  }

  function isTrackShown(session, trackId) {
    return linearViews(session).some((view) =>
      view.tracks.some((track) => track.configuration.trackId === trackId),
    )
  }

  class ExampleTutorialsPlugin {
    name = 'ExampleTutorialsPlugin'
    version = '0.0.0'

    install(pluginManager) {
      const React = pluginManager.jbrequire('react')
      const { Button, Typography } = pluginManager.jbrequire('@mui/material')
      const h = React.createElement
      const p = (...children) =>
        h(Typography, { variant: 'body2', sx: { mb: 1 } }, ...children)

      const tutorial = {
        id: 'example-basics',
        title: 'JBrowse basics',
        description: 'Open an assembly and show a track.',
        scene: {
          assemblyName: ASSEMBLY,
          locus: LOCUS,
          trackIds: [GENE_TRACK],
          trackHeights: { [GENE_TRACK]: 200 },
        },
        steps: [
          {
            id: 'open-assembly',
            title: 'Open an assembly',
            spotlight: () => ({ type: 'assemblySelector' }),
            completion: { type: 'state', isComplete: isAssemblyOpen },
            Body: () =>
              p(
                'Choose the "volvox" assembly and click Open. This step ',
                'finishes by itself once the view has loaded.',
              ),
          },
          {
            id: 'show-track',
            title: 'Show a track',
            spotlight: () => ({ type: 'openTrackSelectorButton' }),
            completion: {
              type: 'state',
              isComplete: (session) => isTrackShown(session, GENE_TRACK),
            },
            Body: ({ setUpScene }) =>
              h(
                React.Fragment,
                null,
                p('Open the track selector and turn on "GFF3Tabix genes".'),
                h(
                  Button,
                  { size: 'small', variant: 'outlined', onClick: setUpScene },
                  'Set up the view for me',
                ),
              ),
          },
          {
            id: 'done',
            title: 'All done',
            spotlight: () => ({ type: 'menu', name: 'Help' }),
            completion: { type: 'manual' },
            nextLabel: 'Finish',
            Body: () =>
              p('You can open this tutorial again from Help → Tutorials.'),
          },
        ],
      }

      pluginManager.addToExtensionPoint('Tutorials-Tutorials', (tutorials) => [
        ...tutorials,
        tutorial,
      ])
    }

    configure() {}
  }

  ;(typeof self !== 'undefined' ? self : window).JBrowsePluginExampleTutorials =
    { default: ExampleTutorialsPlugin }
})()
