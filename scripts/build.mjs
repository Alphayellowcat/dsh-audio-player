import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const source = readFileSync(resolve(root, 'src/client.js'), 'utf8')
// The browser runtime is one self-contained ModuleLoader factory. Parse it as
// a classic script before publishing; no host package is imported at runtime.
new Script(source, { filename: 'src/client.js' })
writeFileSync(resolve(root, 'client.js'), source)
console.log(`Built client.js (${Buffer.byteLength(source, 'utf8')} bytes)`)
