import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const headers = await readFile(new URL('_headers', dist), 'utf8')
const csp = headers.match(/^  Content-Security-Policy: (.+)$/m)?.[1]
assert.ok(csp, 'Missing production content security policy')
const directives = new Map(
  csp.split('; ').map((directive) => {
    const [name, ...values] = directive.split(' ')
    return [name, values]
  }),
)
assert.deepEqual(directives.get('default-src'), ["'none'"])
assert.deepEqual(directives.get('script-src'), ["'self'"])
assert.deepEqual(directives.get('object-src'), ["'none'"])
assert.deepEqual(directives.get('base-uri'), ["'none'"])
assert.deepEqual(directives.get('frame-ancestors'), ["'none'"])
assert.deepEqual(directives.get('form-action'), ["'self'"])
assert.deepEqual(directives.get('worker-src'), ["'self'"])
const connections = directives.get('connect-src')
assert.ok(connections && connections.length <= 2 && connections[0] === "'self'")
if (connections.length === 2) {
  const origin = new URL(connections[1])
  assert.equal(connections[1], origin.origin)
  assert.ok(
    origin.protocol === 'https:' ||
      ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname),
  )
}
for (const header of [
  'X-Content-Type-Options: nosniff',
  'X-Frame-Options: DENY',
  'Referrer-Policy: no-referrer',
  'Strict-Transport-Security: max-age=31536000',
  'Cache-Control: no-cache',
  '! Cache-Control',
  'Cache-Control: public, max-age=31536000, immutable',
]) {
  assert.ok(
    headers.includes(`  ${header}\n`),
    `Missing production header: ${header}`,
  )
}

const sensitive =
  /(?:sb_secret_[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/
const jwt = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g
for (const entry of await readdir(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue
  assert.ok(
    !entry.name.startsWith('.env'),
    'An environment file entered the production build',
  )
  if (
    !/\.(?:js|css|html|webmanifest|json|map)$/.test(entry.name) &&
    entry.name !== '_headers'
  )
    continue
  const source = await readFile(`${entry.parentPath}/${entry.name}`, 'utf8')
  assert.ok(
    !sensitive.test(source),
    `Potential privileged credential in ${entry.name}`,
  )
  for (const token of source.matchAll(jwt)) {
    const payload = JSON.parse(
      Buffer.from(token[0].split('.')[1], 'base64url').toString(),
    )
    assert.notEqual(
      payload.role,
      'service_role',
      `Privileged Supabase JWT in ${entry.name}`,
    )
  }
}
console.log(
  'Production security headers and client bundle credential checks passed.',
)
