import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertIntegrationTarget } from './integration-target.mjs'

assertIntegrationTarget()

for (const suite of [
  'rls',
  'transactions',
  'dashboard',
  'reports',
  'finances',
]) {
  const script = fileURLToPath(new URL(`test-${suite}.mjs`, import.meta.url))
  const result = spawnSync(process.execPath, [script, '--hosted'], {
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
