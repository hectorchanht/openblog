// The CI wrapper scripts/dawn-chrome.mjs must never pass silently. The shared component is replaced by a
// stub, so no network. Run: node --test test/dawn-chrome.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const wrapper = fileURLToPath(new URL('../scripts/dawn-chrome.mjs', import.meta.url))
const repo = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')

function run(component, { cmd = [], status = 200 } = {}) {
  const stub = `globalThis.fetch = async () => new Response(${JSON.stringify(component)}, { status: ${status} })`
  return spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(stub), wrapper, ...cmd], { encoding: 'utf8' })
}

test('check is the default command, runs on this repo, and passes on OK', () => {
  const r = run(`console.log('dawn-chrome: OK', JSON.stringify(process.argv.slice(2)))`)
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.stdout.includes(JSON.stringify(['check', repo])), r.stdout)
})

test('check fails when the component exits 0 without saying OK', () => {
  const r = run('')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /component did not run/)
})

test('check fails when the component cannot be fetched', () => {
  const r = run(`console.log('dawn-chrome: OK')`, { status: 503 })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /HTTP 503/)
})

test('drift found by the component fails with its own exit code and message', () => {
  const r = run(`console.error('header drift'); process.exit(3)`)
  assert.equal(r.status, 3)
  assert.match(r.stderr, /header drift/)
})

test('a component killed by a signal fails', () => {
  assert.equal(run(`process.kill(process.pid, 'SIGKILL'); setInterval(() => {}, 1000)`).status, 1)
})

test('sync is passed through and does not need the OK line', () => {
  const r = run(`console.log(process.argv[2])`, { cmd: ['sync'] })
  assert.equal(r.status, 0)
  assert.equal(r.stdout.trim(), 'sync')
})
