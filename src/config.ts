import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * Read from `configuration.TutorialsPlugin` in the JBrowse config.
 */
export const TutorialsConfigurationSchema: ReturnType<
  typeof ConfigurationSchema
> = ConfigurationSchema('TutorialsPlugin', {
  enabled: {
    description:
      'Show the tutorial automatically to first-time visitors. With more than one tutorial, the list of tutorials opens instead.',
    type: 'boolean',
    defaultValue: true,
  },
  tutorials: {
    description:
      'IDs of the tutorials to offer, in the order to list them. Leave empty to offer every tutorial.',
    type: 'stringArray',
    defaultValue: [],
  },
  skipAutoStartUrlParams: {
    description:
      'Don\'t open the tutorial automatically when the page URL has any of these query parameters. The default skips links to a specific location, such as "Try it out" links in a user guide.',
    type: 'stringArray',
    defaultValue: ['loc'],
  },
  storageKey: {
    description:
      'localStorage key that records that the user chose not to see the tutorial again. Finished tutorials are recorded under this key with "Completed" appended, started ones with "Started", and what each tutorial created (so starting it over can remove it) with "Created".',
    type: 'string',
    defaultValue: 'jbrowseTutorialDismissed',
  },
})

export interface TutorialSettings {
  enabled: boolean
  tutorials: string[]
  skipAutoStartUrlParams: string[]
  storageKey: string
}
