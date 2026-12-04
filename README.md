# jbrowse-plugin-apollo-tutorials

A JBrowse 2 plugin that runs step-by-step tutorials for
[Apollo](https://apollo.jbrowse.org) in a small card on the page. It doesn't
contain any tutorials itself: other JBrowse plugins register them. The tutorials
for the Apollo demo site are in
[`jbrowse-plugin-apollo-demo-tutorials`](https://github.com/GMOD/jbrowse-plugin-apollo-demo-tutorials),
which is also a working example of a tutorial plugin.

It works alongside the Apollo JBrowse plugin, but doesn't import it.

## Using it

Load the plugin from npm in the JBrowse config, together with one or more
tutorial plugins:

```json
{
  "plugins": [
    {
      "name": "ApolloTutorials",
      "url": "https://unpkg.com/@apollo-annotation/jbrowse-plugin-apollo-tutorials@0.1/dist/jbrowse-plugin-apollo-tutorials.umd.production.min.js"
    }
  ]
}
```

Or copy `dist/jbrowse-plugin-apollo-tutorials.umd.production.min.js` from the
npm package next to your JBrowse config and use a relative `url`. The plugin's
JBrowse name is `ApolloTutorials`, and its settings go in an
`ApolloTutorialsPlugin` block (see [Configuration](#configuration)).

## What it does

When the page loads, a small card appears in the bottom corner of the screen. If
there is more than one tutorial, it lists them so the user can pick one, and
marks the ones they have finished. With a single tutorial it goes straight into
it. While a tutorial runs, the list button in the card's header goes back to the
list.

A tutorial shows one step at a time and moves on by itself when the user does
the step. Every step can also be skipped.

The card doesn't block the page. It sits above JBrowse's drawer but below
dialogs and menus, so Apollo's own dialogs open on top of it. It can be
minimized, moved to the other side, or closed.

Some steps also spotlight where to click. The page is dimmed except for the
target, which gets a pulsing outline. The dimming never blocks clicks, and it
lifts while a menu or dialog is open and once the step is done. The highlight
button in the card's header turns it off and on.

The tutorial opens automatically unless:

- the user checked "Don't show again" or finished a tutorial (stored in
  `localStorage`),
- `enabled` is `false` in the config, or
- the URL has one of the `skipAutoStartUrlParams` query parameters. By default
  this is `loc`, so "Try it out" links in the user guide don't get the tutorial
  on top of them.

It can always be reopened from **Apollo → Show tutorial**.

### Starting a tutorial over

While a tutorial runs, the plugin records the top-level features (genes and the
like) created in it. Starting a tutorial the user has started before, from the
list or with the **Start over** button in the card's header, starts it from
scratch:

1. The features recorded for that tutorial are deleted from the annotations
   saved in the browser. Anything the tutorial didn't create is left alone, and
   assemblies on a collaboration server are never touched. Child features (an
   added transcript, a CDS) go with their gene.
2. The session is replaced with the config's default session, so the views,
   drawer widgets and undo history start empty.
3. The tutorial opens at its first step.

If the deletion fails, the user is told and the tutorial still starts in a fresh
session. Features created before this was added, or while no tutorial was
running, aren't recorded, so they're never deleted. A child feature added to a
gene the tutorial didn't create isn't deleted either.

## Writing a tutorial plugin

A tutorial plugin is an ordinary JBrowse plugin that calls `registerTutorials`
in its `install()`. Load it alongside this plugin. The order the two load in
doesn't matter.

Add this package as a dependency of your plugin, and bundle it into your
plugin's UMD build. Its ES module (`dist/index.js`) contains only the authoring
API, not the card or controller, so it adds little to your bundle. React, MUI,
mobx and `@jbrowse/core` are peer dependencies, which JBrowse provides at run
time.

```sh
yarn add @apollo-annotation/jbrowse-plugin-apollo-tutorials
```

```tsx
import {
  Label,
  Paragraph,
  type Tutorial,
  apolloTrackMenu,
  isSixFrameDisplayShown,
  registerTutorials,
} from '@apollo-annotation/jbrowse-plugin-apollo-tutorials'
import Plugin from '@jbrowse/core/Plugin'
import type PluginManager from '@jbrowse/core/PluginManager'
import React from 'react'

const sixFrame: Tutorial = {
  id: 'six-frame', // stable, it's stored in localStorage and the config
  title: 'Reading frames',
  description: 'Use the six-frame display to check coding sequences.',
  scene: {
    assemblyName: 'volvox',
    locus: 'ctgA:1..12,000',
    evidenceTrackIds: ['gff3tabix_genes'],
    geneTrackHeight: 0,
  },
  steps: [
    {
      id: 'open-display',
      title: 'Open the six-frame display',
      spotlight: () => apolloTrackMenu('volvox'),
      completion: { type: 'state', isComplete: isSixFrameDisplayShown },
      Body: () => (
        <Paragraph>
          Open the Apollo track&apos;s menu and choose{' '}
          <Label>LinearApolloSixFrameDisplay</Label>.
        </Paragraph>
      ),
    },
  ],
}

export default class MyTutorialsPlugin extends Plugin {
  name = 'MyTutorialsPlugin'

  install(pluginManager: PluginManager) {
    registerTutorials(pluginManager, [sixFrame])
  }

  configure() {}
}
```

`registerTutorials` also takes a function, which is called with
`{ pluginManager, session }` each time a session starts. Use it to build
tutorials from your plugin's configuration, as the demo tutorials' "Various
annotation tasks" does.

A step is completed:

- `manual`: only when the user clicks Next,
- `state`: when `isComplete(session)` becomes true (read inside a MobX
  reaction),
- `change`: when an Apollo change matching `matches(event)` is made, or
- `page`: when `isComplete()` becomes true, for what shows only on the page and
  not in the session, such as whether a collapsible section is open. This is
  checked several times a second.

A step's `Body` gets the plugin `settings` (for example `userGuideUrl`),
`setUpScene`, which shows the tutorial's `scene` for a "Set up the view for me"
button, and `close`. A step's `spotlight` returns what to highlight: a region of
a track, a track's menu button, the ruler, a form field with a given value, and
so on (see `SpotlightTarget`).

Everything a tutorial needs is exported from
`@apollo-annotation/jbrowse-plugin-apollo-tutorials` (`src/api.ts`): the types,
`registerTutorials`, the text and spotlight helpers, and checks of the session
such as `isTrackShown` and `isLocationShown`. If a tutorial needs to check
something new in the session, add the check to `src/sessionState.ts` and export
it from `src/api.ts`, so Apollo's internals stay in one file.

## How it works

- `src/index.ts`: the plugin. It adds the menu item, waits for Apollo's data
  store to appear on the session, collects the registered tutorials, then
  creates the controller and mounts the card.
- `src/TutorialController.ts`: MobX state (open, step, done) and step detection.
- `src/registry.ts`: the extension point that tutorial plugins add their
  tutorials to, and the `tutorials` setting's selection.
- `src/api.ts`: the public API for tutorial authors (see below). `types.ts`
  defines a tutorial and its steps, and `helpers.tsx` has shared step pieces
  (text components, a spotlight target, a change matcher).
- `src/localAnnotations.ts`: deletes a tutorial's features from Apollo's
  IndexedDB databases (`Apollo-<assembly>`, stores `features-<refSeq>` and
  `checkresults-<refSeq>`), the way Apollo's LocalDriver does. Apollo doesn't
  make its change classes available to other plugins, so it can't submit a
  `DeleteFeatureChange`. If Apollo changes how it saves annotations in the
  browser, update this file.
- `src/sessionState.ts`: **the only other file that reads Apollo's internals**.
  These are `session.apolloDataStore.changeCount`, the change manager's
  `recentChanges` and `undoneChanges`, `session.apolloSelectedFeature`, track
  and display type names, the six-frame display's `showStartCodons`, and the
  `apollo_track_<assembly>` track IDs. It also reads the view's assembly, zoom
  (`bpPerPx`), visible blocks (`dynamicBlocks`) and flip state
  (`displayedRegions[].reversed`), and the open drawer widgets. It finds
  spotlight targets in JBrowse's DOM, using its `data-testid`s
  (`trackRenderingContainer-…`, `rubberband_controls`, `track_menu_icon`,
  `assembly-selector-textfield`, `htsTrackEntry-…`, `autocomplete`,
  `view_menu_icon`, `zoom_out`), button text ("Open", "Open track selector"),
  and the view's `bpToPx`. If Apollo or JBrowse changes these, update this file.
- `src/spotlight.ts` and `src/components/Spotlight.tsx`: the spotlight geometry
  and overlay. The overlay follows its target every animation frame, because
  layout changes (scrolling, zooming, tracks loading) aren't observable.
- `src/changeEvents.ts`: works out whether a change was a new change, an undo,
  or a redo. It also reads the `newStart` of each location change in a
  `LocationStartChange`, so a step can check where the user moved a start to.
- `src/mountCard.tsx`: renders the card in its own React root on
  `document.body`, using the session's MUI theme. It doesn't use
  `session.queueDialog`, because JBrowse shows queued dialogs one at a time, so
  the card would block Apollo's dialogs.

## Configuration

Add an `ApolloTutorialsPlugin` block under `configuration` in the JBrowse
config. Every option has a default.

| Option                   | Default                                        | Description                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                | `true`                                         | Open the tutorial automatically for new visitors                                                                                                                                                                                         |
| `tutorials`              | `[]`                                           | IDs of the tutorials to offer, in list order. Empty offers all registered tutorials, in the order the plugins registered them.                                                                                                           |
| `userGuideUrl`           | `"https://apollo.jbrowse.org/docs/user-guide"` | Link to the Apollo user guide, which tutorials can show on their last step                                                                                                                                                               |
| `skipAutoStartUrlParams` | `["loc"]`                                      | Don't open automatically if the URL has any of these query parameters                                                                                                                                                                    |
| `storageKey`             | `"apolloTutorialDismissed"`                    | `localStorage` key for "Don't show again". Change it to show the tutorial to everyone again. Finished tutorials are stored under this key plus `Completed`, started ones under `Started`, and the features each created under `Created`. |

## Development

This repository uses Yarn 4 with Plug'n'Play. Run `yarn` to install, then:

```sh
yarn start     # build in watch mode and serve on port 9001
yarn test      # unit tests
yarn typecheck
yarn lint      # ESLint and Prettier (`yarn format` fixes formatting)
yarn build     # dist/: the UMD plugin bundles, and the API as ESM with types
```

To try it in JBrowse you also need Apollo and a tutorial plugin. The development
section of
[`jbrowse-plugin-apollo-demo-tutorials`](https://github.com/GMOD/jbrowse-plugin-apollo-demo-tutorials#development)
has a JBrowse config and the end-to-end tests. To work on both at once, point
the demo plugin's dependency at this checkout with `yarn link`.

## Releasing

The `Publish` workflow publishes to npm when a version tag is pushed. It uses
npm trusted publishing, so it needs no token, but the package on npm must list
this repository and the `publish.yml` workflow as a trusted publisher, and the
repository needs a `publish` environment.

1. Update `version` in `package.json` and commit it.
2. Tag the commit with the same version and push the tag:
   `git tag v0.1.1 && git push origin v0.1.1`.

The workflow checks that the tag matches `package.json`, runs the typecheck,
lint and tests, packs the package (which runs `yarn build`), then publishes it
with provenance.

To check what will be published, run `yarn pack --dry-run`.
