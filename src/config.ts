import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * Read from `configuration.ApolloTutorialsPlugin` in the JBrowse config.
 */
export const ApolloTutorialsConfigurationSchema: ReturnType<
  typeof ConfigurationSchema
> = ConfigurationSchema('ApolloTutorialsPlugin', {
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
  userGuideUrl: {
    description:
      'Link to the Apollo user guide, which tutorials can show at the end',
    type: 'string',
    defaultValue: 'https://apollo.jbrowse.org/docs/user-guide',
  },
  skipAutoStartUrlParams: {
    description:
      'Don\'t open the tutorial automatically when the page URL has any of these query parameters. The default skips links to a specific location, such as the "Try it out" links in the Apollo user guide.',
    type: 'stringArray',
    defaultValue: ['loc'],
  },
  storageKey: {
    description:
      'localStorage key that records that the user chose not to see the tutorial again. Finished tutorials are recorded under this key with "Completed" appended, started ones with "Started", and the features each tutorial created (so starting it over can delete them) with "Created".',
    type: 'string',
    defaultValue: 'apolloTutorialDismissed',
  },
})

export interface TutorialSettings {
  enabled: boolean
  tutorials: string[]
  userGuideUrl: string
  skipAutoStartUrlParams: string[]
  storageKey: string
}
