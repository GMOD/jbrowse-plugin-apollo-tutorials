import fs from 'node:fs'
import path from 'node:path'

import { defineConfig } from 'rolldown'
import { dts } from 'rolldown-plugin-dts'
import rollupExternalGlobals from 'rollup-plugin-external-globals'

import { external, safePackageName } from './util.mjs'

const appPath = fs.realpathSync(process.cwd())
const packageJsonPath = path.join(appPath, 'package.json')
const packageJsonText = fs.readFileSync(packageJsonPath, 'utf8')
/** @type {{ name?: string, config?: { jbrowse?: { plugin?: { name?: string } } } }} */
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
const packageJson = JSON.parse(packageJsonText)
const packageName = safePackageName(packageJson.name ?? '')
const umdName = `JBrowsePlugin${packageJson.config?.jbrowse?.plugin?.name}`

const distPath = path.join(appPath, 'dist')
const srcPath = path.join(appPath, 'src')

const nodeEnv = process.env.NODE_ENV ?? 'production'

/**
 * @param {string[]} jbrowseGlobals
 * @param {boolean} [dotSyntax]
 */
function createGlobalMap(jbrowseGlobals, dotSyntax = false) {
  /** @type {Record<string, string>} */
  const globalMap = {}
  for (const global of jbrowseGlobals) {
    globalMap[global] = dotSyntax
      ? `JBrowseExports.${global}`
      : `JBrowseExports["${global}"]`
  }
  return globalMap
}

/**
 * Builds two things:
 *
 * - the UMD bundle of the plugin (`src/index.ts`), which is what jbrowse-web
 *   loads from a plugin `url` in its config, and
 * - ES modules of the authoring API (`src/api.ts`, and `src/apollo/api.ts`
 *   for the `/apollo` export) with bundled type declarations, which tutorial plugins import from npm and bundle into their
 *   own UMD builds. Every package import is left external.
 *
 * @param {string[]} jbrowseGlobals
 */
export function createRolldownConfig(jbrowseGlobals) {
  return defineConfig([createUmdConfig(jbrowseGlobals), createLibraryConfig()])
}

function createLibraryConfig() {
  return defineConfig({
    input: {
      index: path.join(srcPath, 'api.ts'),
      apollo: path.join(srcPath, 'apollo', 'api.ts'),
    },
    external,
    plugins: [dts({ tsconfig: path.join(appPath, 'tsconfig.json') })],
    output: { dir: distPath, format: 'esm', sourcemap: true },
    watch: { clearScreen: false },
  })
}

/** @param {string[]} jbrowseGlobals */
function createUmdConfig(jbrowseGlobals) {
  /** @type {import('rolldown').OutputOptions} */
  const baseOutput = {
    format: 'umd',
    name: umdName,
    esModule: true,
    sourcemap: true,
    exports: 'named',
    codeSplitting: false,
    globals: createGlobalMap(jbrowseGlobals, true),
  }
  return defineConfig({
    input: path.join(srcPath, 'index.ts'),
    external: (id) => external(id) && jbrowseGlobals.includes(id),
    resolve: { mainFields: ['module', 'main', 'browser'] },
    treeshake: { propertyReadSideEffects: false },
    plugins: [rollupExternalGlobals(createGlobalMap(jbrowseGlobals))],
    output: [
      {
        ...baseOutput,
        file: path.join(distPath, `${packageName}.umd.development.js`),
      },
      ...(nodeEnv === 'production'
        ? [
            {
              ...baseOutput,
              file: path.join(distPath, `${packageName}.umd.production.min.js`),
              minify: true,
            },
          ]
        : []),
    ],
    watch: { clearScreen: false },
    // MUI icons start with a "use client" directive, which doesn't matter here
    onLog(level, log, defaultHandler) {
      if (
        log.code === 'MODULE_LEVEL_DIRECTIVE' &&
        log.message.includes('use client')
      ) {
        return
      }
      defaultHandler(level, log)
    },
  })
}
