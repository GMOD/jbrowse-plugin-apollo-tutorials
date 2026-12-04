import path from 'node:path'

/** @param {string} name */
export function safePackageName(name) {
  return name
    .toLowerCase()
    .replaceAll(/(^@.*\/)|((^[^a-zA-Z]+)|[^\w.-])|([^a-zA-Z0-9]+$)/g, '')
}

/** @param {string} id */
export function external(id) {
  return !id.startsWith('.') && !path.isAbsolute(id)
}
