import assert from 'node:assert/strict'
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const read = path => readFileSync(resolve(root, path), 'utf8')
const pkg = JSON.parse(read('package.json'))

assert.equal(pkg.name, '@dsh-local/view-91564f83-10eb-4044-a494-6e6bdf0dde8e')
assert.equal(pkg.version, '1.2.0')
assert.equal(pkg.private, true)
assert.equal(pkg.type, 'module')
assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
assert.equal(pkg.dsh?.client?.platform, 'web')
assert.equal(pkg.dsh?.client?.immediately, true)
assert.ok(pkg.engines?.dsh === '^0.3.0-rc.2')
assert.deepEqual(pkg.exports, {
  '.': './index.js',
  './client': './client.js',
  './locale/*.json': './locale/*.json',
  './icon': './icon.svg',
})
assert.ok(Array.isArray(pkg.files))
for (const field of [...Object.values(pkg.exports), pkg.dsh.bundle.patch, ...pkg.files]) {
  assert.equal(typeof field, 'string')
  assert.ok(!isAbsolute(field) && !field.includes('..') && !field.startsWith('/'), field)
}

const patch = JSON.parse(read(pkg.dsh.bundle.patch))
assert.ok(Array.isArray(patch) && patch.length > 0)
let inserted = 0
for (const op of patch) {
  assert.deepEqual(Object.keys(op), ['insert'])
  assert.ok(Array.isArray(op.insert))
  for (const row of op.insert) {
    inserted += 1
    assert.ok(typeof row.id === 'string' && row.id.startsWith(`${pkg.name}:`), row.id)
    assert.ok(row.name === pkg.name || row.name.startsWith(`${pkg.name}/`), row.name)
    if (row.name === pkg.name) {
      assert.equal(pkg.exports['.'], './index.js')
      assert.ok(existsSync(resolve(root, pkg.exports['.'])))
    } else {
      assert.ok(typeof pkg.exports[`./${row.name.slice(pkg.name.length + 1)}`] === 'string')
    }
    assert.ok(!Object.hasOwn(row, 'disabled') || row.disabled === false)
  }
}
assert.equal(inserted, 1)

function walk(directory) {
  const files = []
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    assert.equal(lstatSync(path).isSymbolicLink(), false, `symlinks are not allowed: ${path}`)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}
const packageFiles = walk(root)

// Expand the package's file patterns and check every listed runtime resource.
for (const pattern of pkg.files) {
  if (!pattern.includes('*')) {
    assert.ok(existsSync(resolve(root, pattern)), `missing files entry: ${pattern}`)
    assert.ok(statSync(resolve(root, pattern)).isFile(), pattern)
    continue
  }
  assert.equal(pattern, 'locale/*.json')
  const names = readdirSync(resolve(root, 'locale')).filter(name => name.endsWith('.json'))
  assert.ok(names.length >= 2)
}
for (const path of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'README.md']) {
  assert.ok(pkg.files.includes(path) || pkg.files.includes('locale/*.json'), `not included in files: ${path}`)
  assert.ok(existsSync(resolve(root, path)), path)
}

// Display metadata is original, localizable, and includes only the required fields.
for (const locale of ['en', 'zh']) {
  const meta = JSON.parse(read(`locale/${locale}.json`))
  assert.deepEqual(Object.keys(meta), ['meta'])
  assert.ok(typeof meta.meta.title === 'string' && meta.meta.title.length > 0)
  assert.ok(typeof meta.meta.description === 'string' && meta.meta.description.length > 0)
  assert.ok(!Object.hasOwn(meta.meta, 'detail') || typeof meta.meta.detail === 'string')
}
assert.match(JSON.parse(read('locale/en.json')).meta.title, /^[A-Z]/)

const icon = read('icon.svg')
assert.ok(statSync(resolve(root, 'icon.svg')).size <= 256 * 1024)
assert.match(icon, /^<svg\s[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
assert.match(icon, /<\/svg>\s*$/)
assert.doesNotMatch(icon, /<script|<style|<image|foreignObject|on[a-z]+\s*=/i)
assert.equal([...icon.matchAll(/url\(#([^)]+)\)/g)].every(match => icon.includes(`id="${match[1]}"`)), true)

// Runtime entry points must parse independently and the built client must be current.
const source = read('src/client.js')
const built = read('client.js')
assert.equal(built, source, 'client.js is stale; run npm run build')
assert.ok(built.includes(`id: '${pkg.name}'`))
new Script(built, { filename: 'client.js' })
assert.doesNotMatch(built, /require\((['"])(?!react\1)/)
const index = read('index.js')
assert.equal(index.includes('export function apply'), true)
assert.equal(index.includes('export const inject'), true)
assert.equal(index.includes('node:fs'), false)

// The README fallback is the only detail document used; there is no orphan detail directory.
assert.ok(existsSync(resolve(root, 'README.md')))
assert.equal(existsSync(resolve(root, 'docs')), false)

console.log(`Package checks passed: ${inserted} insert row, ${packageFiles.length} files, ${statSync(resolve(root, 'icon.svg')).size} icon bytes, client ${Buffer.byteLength(built, 'utf8')} bytes`)
