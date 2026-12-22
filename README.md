# jbrowse-plugin-tutorials

A JBrowse 2 plugin that runs step-by-step tutorials in a small card on the page.
It works in JBrowse Web, Desktop and the React App (5.0.0 and later). It doesn't
contain any tutorials itself: other JBrowse plugins register them.

It also supports [Apollo](https://apollo.jbrowse.org), but doesn't need it. With
Apollo loaded, a step can wait for an annotation edit, and starting a tutorial
over deletes the annotations it made. The tutorials for the Apollo demo site are
in
[`jbrowse-plugin-apollo-demo-tutorials`](https://github.com/GMOD/jbrowse-plugin-apollo-demo-tutorials),
which is also a working example of a tutorial plugin. The plugin doesn't import
Apollo.

## Using it

Load the plugin from npm in the JBrowse config, together with one or more
tutorial plugins:

```json
{
  "plugins": [
    {
      "name": "Tutorials",
      "url": "https://unpkg.com/jbrowse-plugin-tutorials@0.1/dist/jbrowse-plugin-tutorials.umd.production.min.js"
    }
  ]
}
```

Or copy `dist/jbrowse-plugin-tutorials.umd.production.min.js` from the npm
package next to your JBrowse config and use a relative `url`. The plugin's
JBrowse name is `Tutorials`, and its settings go in a `TutorialsPlugin` block
(see [Configuration](#configuration)).

## What it does

When the page loads, a small card appears in the bottom corner of the screen. If
there is more than one tutorial, it lists them so the user can pick one, and
marks the ones they have finished. With a single tutorial it goes straight into
it. While a tutorial runs, the list button in the card's header goes back to the
list.

A tutorial shows one step at a time and moves on by itself when the user does
the step. Every step can also be skipped.

The card doesn't block the page. It sits above JBrowse's drawer but below
dialogs and menus, so dialogs open on top of it. It can be minimized, moved to
the other side, or closed.

Some steps also spotlight where to click. The page is dimmed except for the
target, which gets a pulsing outline. The dimming never blocks clicks, and it
lifts while a menu or dialog is open and once the step is done. The highlight
button in the card's header turns it off and on.

The tutorial opens automatically unless:

- the user checked "Don't show again" or finished a tutorial (stored in
  `localStorage`),
- `enabled` is `false` in the config, or
- the URL has one of the `skipAutoStartUrlParams` query parameters. By default
  this is `loc`, so links to a specific location don't get the tutorial on top
  of them.

It can always be reopened from **Help → Tutorials**, and with Apollo loaded also
from **Apollo → Show tutorials**.

### Starting a tutorial over

Starting a tutorial the user has started before, from the list or with the
**Start over** button in the card's header, starts it from scratch:

1. Anything the tutorial is known to have made is removed. Today that means
   Apollo annotations (see [Apollo tutorials](#apollo-tutorials)). Without
   Apollo there is nothing to remove, and the card just says "Start over".
2. The session is replaced with the config's default session, so the views,
   drawer widgets and undo history start empty.
3. The tutorial opens at its first step.

If the removal fails, the user is told, and the tutorial still starts in a fresh
session. The records are kept so the next start over tries again.

## Writing a tutorial plugin

A tutorial plugin is an ordinary JBrowse plugin that calls `registerTutorials`
in its `install()`. Load it alongside this plugin. The order the two load in
doesn't matter.

Add this package as a dependency of your plugin, and bundle it into your
plugin's UMD build. Its ES modules (`dist/index.js` and `dist/apollo.js`)
contain only the authoring API, not the card or controller, so they add little
to your bundle. React, MUI, mobx and `@jbrowse/core` are peer dependencies,
which JBrowse provides at run time.

```sh
yarn add jbrowse-plugin-tutorials
```

```tsx
import {
  Label,
  Paragraph,
  type Tutorial,
  isAssemblyOpen,
  isTrackShown,
  registerTutorials,
} from 'jbrowse-plugin-tutorials'
import Plugin from '@jbrowse/core/Plugin'
import type PluginManager from '@jbrowse/core/PluginManager'
import React from 'react'

const basics: Tutorial = {
  id: 'basics', // stable, it's stored in localStorage and the config
  title: 'JBrowse basics',
  description: 'Open an assembly and show a track.',
  scene: {
    assemblyName: 'volvox',
    locus: 'ctgA:1..12,000',
    trackIds: ['gff3tabix_genes'],
    trackHeights: { gff3tabix_genes: 200 },
  },
  steps: [
    {
      id: 'open-assembly',
      title: 'Open an assembly',
      spotlight: () => ({ type: 'assemblySelector' }),
      completion: {
        type: 'state',
        isComplete: (session) => isAssemblyOpen(session, 'volvox'),
      },
      Body: () => (
        <Paragraph>
          Choose <Label>volvox</Label> and click <Label>Open</Label>.
        </Paragraph>
      ),
    },
    {
      id: 'show-track',
      title: 'Show a track',
      spotlight: () => ({ type: 'openTrackSelectorButton' }),
      completion: {
        type: 'state',
        isComplete: (session) => isTrackShown(session, 'gff3tabix_genes'),
      },
      Body: ({ setUpScene }) => (
        <Paragraph>
          Open the track selector and turn on the genes track, or{' '}
          <button onClick={setUpScene}>set up the view for me</button>.
        </Paragraph>
      ),
    },
  ],
}

export default class MyTutorialsPlugin extends Plugin {
  name = 'MyTutorialsPlugin'

  install(pluginManager: PluginManager) {
    registerTutorials(pluginManager, [basics])
  }

  configure() {}
}
```

[`example/`](example) has the same tutorial as a hand-written plugin with no
build step, and a JBrowse config to try it in.

`registerTutorials` also takes a function, which is called with
`{ pluginManager, session }` each time a session starts. Use it to build
tutorials from your plugin's configuration.

A step is completed:

- `manual`: only when the user clicks Next,
- `state`: when `isComplete(session)` becomes true (read inside a MobX
  reaction),
- `event`: when an event matching `matches(event)` happens. Events come from
  integrations with other plugins. Today that is Apollo's changes (see below).
- `page`: when `isComplete()` becomes true, for what shows only on the page and
  not in the session, such as whether a collapsible section is open. This is
  checked several times a second.

A step's `Body` gets the plugin `settings`, `setUpScene`, which shows the
tutorial's `scene` for a "Set up the view for me" button, and `close`. A step's
`spotlight` returns what to highlight: a region of a track, a track's menu
button, the ruler, a top-level menu, a form field with a given value, and so on
(see `SpotlightTarget`). For a control no target names, `selector` takes a CSS
selector, and with a `trackId` picks the match drawn over that track. A
track-selector entry that isn't on screen yet, because its category is collapsed
or the list is filtered, falls back to the "Filter tracks" box, or to the button
that opens the track selector while it's closed.

`spotlight` is read inside a MobX observer, so it can depend on the session. To
spotlight the next of several tracks the user hasn't turned on yet, build the
tutorial in a `registerTutorials` function, which gets the `session`.

Everything a tutorial needs is exported from `jbrowse-plugin-tutorials`
(`src/api.ts`): the types, `registerTutorials`, the text helpers, and checks of
the session: `isTrackShown`, `isLocationShown`, `isAssemblyOpen`,
`isTrackSelectorOpen`, `isWidgetOpen`, `isViewReversed`, `isSectionExpanded` and
`isPopupOpen`. If a tutorial needs to check something new in the session, add
the check to `src/sessionState.ts` and export it from `src/api.ts`, so JBrowse's
internals stay in one file.

### Apollo tutorials

The helpers for Apollo are in `jbrowse-plugin-tutorials/apollo`
(`src/apollo/api.ts`):

```tsx
import {
  apolloChange,
  apolloScene,
  apolloTrackMenu,
  isApolloChange,
  isSixFrameDisplayShown,
} from 'jbrowse-plugin-tutorials/apollo'

const steps = [
  {
    id: 'open-display',
    title: 'Open the six-frame display',
    spotlight: () => apolloTrackMenu('volvox'),
    completion: { type: 'state', isComplete: isSixFrameDisplayShown },
    Body: () => <Paragraph>…</Paragraph>,
  },
  {
    id: 'move-end',
    title: 'Drag an exon end',
    completion: apolloChange((event) =>
      isApolloChange(event, 'LocationEndChange'),
    ),
    Body: () => <Paragraph>…</Paragraph>,
  },
]

const scene = apolloScene({
  assemblyName: 'volvox',
  locus: 'ctgA:1..12,000',
  evidenceTrackIds: ['gff3tabix_genes'],
  geneTrackHeight: 300,
})
```

- `apolloChange(matches)` is an `event` completion that sees only Apollo
  changes, undos and redos (`ApolloChangeEvent`: `kind`, `typeName`,
  `isChildFeature`, `createdFeatures`, `newStarts`).
  `isApolloChange(event, ...typeNames)` checks for a new change of one of those
  types.
- `apolloScene` builds a `Scene` with the assembly's Apollo track at the top.
- `apolloTrackId`, `apolloTrackMenu` and `apolloMenu` name the Apollo track and
  menus. `isApolloTrackShown`, `isSixFrameDisplayShown`, `isStartCodonsShown`
  and `isFeatureDetailsOpen` check Apollo's state.

While a tutorial runs, the plugin records the top-level features (genes and the
like) that Apollo changes created in it. Starting the tutorial over deletes
those features from the annotations saved in the browser. Anything the tutorial
didn't create is left alone, and assemblies on a collaboration server are never
touched. Child features (an added transcript, a CDS) go with their gene.
Features created while no tutorial was running aren't recorded, so they're never
deleted. A child feature added to a gene the tutorial didn't create isn't
deleted either.

All of this does nothing until Apollo's data store appears on the session, so it
is harmless in a JBrowse without Apollo.

## How it works

- `src/index.ts`: the plugin. It adds the Help menu item, collects the
  registered tutorials when a session starts, creates the controller and mounts
  the card. It also attaches the integrations with other plugins.
- `src/TutorialController.ts`: MobX state (open, step, done), step detection,
  and what each tutorial created.
- `src/integrations.ts`: the interface for integrations with other plugins. An
  integration sends events to steps and cleans up what a tutorial created when
  it is started over. The only one so far is Apollo's.
- `src/registry.ts`: the extension point that tutorial plugins add their
  tutorials to, and the `tutorials` setting's selection.
- `src/api.ts`: the public API for tutorial authors. `types.ts` defines a
  tutorial and its steps, and `helpers.tsx` has shared text components.
- `src/sessionState.ts`: **the only file that reads JBrowse's internals**: the
  view's assembly, zoom (`bpPerPx`), visible blocks (`dynamicBlocks`) and flip
  state (`displayedRegions[].reversed`), its tracks, and the open drawer
  widgets. It finds spotlight targets in JBrowse's DOM, using its `data-testid`s
  (`trackRenderingContainer-…`, `rubberband_controls`, `track_menu_icon`,
  `import-form`, `import-form-open`, `htsTrackLabel-…`,
  `hierarchical_track_selector`, `track-select`, `autocomplete`,
  `view_menu_icon`, `zoom_out`), button text and titles ("Open track selector",
  top-level menu names), the track selector's "Filter tracks" label, and the
  view's `bpToPx`. If JBrowse changes these, update this file.
- `src/apollo/`: everything that knows about Apollo.
  - `sessionState.ts` reads `session.apolloDataStore` (its `changeCount` and the
    change manager's `recentChanges` and `undoneChanges`),
    `session.apolloSelectedFeature`, Apollo's track, display and widget type
    names, the six-frame display's `showStartCodons`, and the
    `apollo_track_<assembly>` track IDs.
  - `integration.ts` turns Apollo's changes into step events.
  - `changeEvents.ts` works out whether a change was a new change, an undo, or a
    redo, and which top-level features it created.
  - `localAnnotations.ts` deletes a tutorial's features from Apollo's IndexedDB
    databases (`Apollo-<assembly>`, stores `features-<refSeq>` and
    `checkresults-<refSeq>`), the way Apollo's LocalDriver does. Apollo doesn't
    make its change classes available to other plugins, so it can't submit a
    `DeleteFeatureChange`.

  If Apollo changes any of these, update these files.

- `src/spotlight.ts` and `src/components/Spotlight.tsx`: the spotlight geometry
  and overlay. The overlay follows its target every animation frame, because
  layout changes (scrolling, zooming, tracks loading) aren't observable.
- `src/mountCard.tsx`: renders the card in its own React root on
  `document.body`, using the session's MUI theme. It doesn't use
  `session.queueDialog`, because JBrowse shows queued dialogs one at a time, so
  the card would block other dialogs.

The embedded components (`@jbrowse/react-linear-genome-view` and the like)
aren't supported: they have no menu bar or default session to start over in.

## Configuration

Add a `TutorialsPlugin` block under `configuration` in the JBrowse config. Every
option has a default.

| Option                   | Default                      | Description                                                                                                                                                                                                                      |
| ------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                | `true`                       | Open the tutorial automatically for new visitors                                                                                                                                                                                 |
| `tutorials`              | `[]`                         | IDs of the tutorials to offer, in list order. Empty offers all registered tutorials, in the order the plugins registered them.                                                                                                   |
| `skipAutoStartUrlParams` | `["loc"]`                    | Don't open automatically if the URL has any of these query parameters                                                                                                                                                            |
| `storageKey`             | `"jbrowseTutorialDismissed"` | `localStorage` key for "Don't show again". Change it to show the tutorial to everyone again. Finished tutorials are stored under this key plus `Completed`, started ones under `Started`, and what each created under `Created`. |

## Migrating from `@apollo-annotation/jbrowse-plugin-apollo-tutorials`

- Depend on `jbrowse-plugin-tutorials`, and import the Apollo helpers from
  `jbrowse-plugin-tutorials/apollo`.
- In the JBrowse config, the plugin is now named `Tutorials`, its file is
  `jbrowse-plugin-tutorials.umd.production.min.js`, and its settings block is
  `TutorialsPlugin`.
- `userGuideUrl` is gone from this plugin's settings. Put links like that in
  your tutorial plugin's own configuration.
- `{ type: 'change', matches }` is now `apolloChange(matches)`, and
  `isChange(event, …)` is `isApolloChange(event, …)`.
- A `Scene` lists `trackIds` and `trackHeights` itself. Wrap the old shape in
  `apolloScene(…)` to keep the Apollo track at the top.
- The `apolloMenu` spotlight target is now `apolloMenu()`, which returns
  `{ type: 'menu', name: 'Apollo' }`.
- The card's test IDs are `tutorial-card`, `tutorial-choice-<id>` and
  `tutorial-spotlight`. The menu item is **Help → Tutorials**, and also **Apollo
  → Show tutorials** when Apollo is loaded.
- The default `storageKey` changed, so users see the tutorial again once.

## Development

This repository uses Yarn 4 with Plug'n'Play. Run `yarn` to install, then:

```sh
yarn start     # build in watch mode and serve on port 9001
yarn test      # unit tests
yarn typecheck
yarn lint      # ESLint and Prettier (`yarn format` fixes formatting)
yarn build     # dist/: the UMD plugin bundles, and the API as ESM with types
```

To try it without Apollo, follow [`example/README.md`](example/README.md). For
Apollo, the development section of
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

npm only lets you add a trusted publisher to a package that already exists, so
publish the first version by hand from a clean checkout:
`yarn install --immutable && yarn prepublish && yarn npm publish --access public`.
