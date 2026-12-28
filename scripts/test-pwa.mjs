import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const dist = new URL('../dist/', import.meta.url)
const read = (name) => readFile(new URL(name, dist))
const manifest = JSON.parse(await read('manifest.webmanifest'))

assert.equal(manifest.id, '/')
assert.equal(manifest.scope, '/')
assert.equal(manifest.start_url, '/')
assert.equal(manifest.display, 'standalone')

for (const [size, purpose] of [
  [192, 'any'],
  [512, 'any'],
  [512, 'maskable'],
]) {
  const icon = manifest.icons.find(
    (entry) =>
      entry.sizes === `${size}x${size}` && (entry.purpose ?? 'any') === purpose,
  )
  assert.ok(icon, `Missing ${size}px ${purpose} icon`)
  const data = await read(icon.src.slice(1))
  assert.equal(data.subarray(1, 4).toString(), 'PNG')
  assert.equal(data.readUInt32BE(16), size)
  assert.equal(data.readUInt32BE(20), size)
}

const html = (await read('index.html')).toString()
assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/)
assert.match(html, /src="\/registerSW\.js"/)
assert.match(
  (await read('registerSW.js')).toString(),
  /serviceWorker\.register\('\/sw\.js'/,
)

// Execute the generated configuration against a restricted Workbox stub.
// A navigation fallback or runtime route calls an unsupported method and fails.
let entries
let cleaned = false
const worker = (await read('sw.js')).toString()
runInNewContext(worker, {
  self: { define: true, addEventListener() {} },
  define(_dependencies, configure) {
    configure({
      precacheAndRoute(manifestEntries, options) {
        entries = manifestEntries
        assert.equal(options.ignoreURLParametersMatching.length, 0)
      },
      cleanupOutdatedCaches() {
        cleaned = true
      },
    })
  },
})
assert.ok(cleaned)
assert.ok(entries?.length)
assert.equal(new Set(entries.map(({ url }) => url)).size, entries.length)
for (const { url } of entries) {
  assert.match(
    url,
    /^(?:assets\/[\w-]+\.(?:js|css)|favicon\.svg|icon-(?:192|512|maskable-512)\.png|manifest\.webmanifest)$/,
    `Unexpected cached resource: ${url}`,
  )
  await read(url)
}
console.log(
  'PWA manifest, icons, registration and static-only service worker verified.',
)
