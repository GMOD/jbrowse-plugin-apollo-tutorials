/* eslint-disable @typescript-eslint/no-require-imports */

/** @type {import('ts-jest').JestConfigWithTsJest} */

const { createDefaultEsmPreset } = require('ts-jest')

const defaultEsmPreset = createDefaultEsmPreset()
// eslint-disable-next-line unicorn/prefer-string-raw
defaultEsmPreset.transform['^.+\\.m?tsx?$'][1].tsconfig = {
  module: 'nodenext',
  moduleResolution: 'nodenext',
  jsx: 'react-jsx',
}

module.exports = {
  automock: false,
  collectCoverageFrom: ['src/**/*.{js,jsx,ts,tsx}'],
  coverageReporters: ['text-summary', 'lcov'],
  ...defaultEsmPreset,
}
