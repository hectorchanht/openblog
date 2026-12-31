// The publish gate (functions/_middleware.js): Pages uploads the whole repo, so this function alone keeps
// repo-only files off the site. Run: node --test test/publish.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

// Pages' bundler accepts a bare JSON import; Node wants it as a module.
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.json')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(new URL(url), 'utf8') }
  },
})
const { isPublic, onRequest } = await import('../functions/_middleware.js')

const root = new URL('../', import.meta.url)
const routes = JSON.parse(readFileSync(new URL('_routes.json', root)))
const HOST = 'https://openblog.dawnstudio.app'

async function ask(path, method = 'GET') {
  const assets = []
  const served = new Response('the real file')
  const res = await onRequest({
    request: new Request(HOST + path, { method }),
    env: { ASSETS: { fetch: async u => { assets.push(String(u)); return new Response('not-found page') } } },
    next: () => served,
  })
  return { res, assets, passed: res === served }
}

test('every path on the allowlist is public and has a file behind it', () => {
  assert.deepEqual(routes.include, ['/*'], 'a path outside include skips the gate')
  for (const p of routes.exclude) {
    assert.ok(isPublic(p), p)
    const file = p === '/' ? 'index.html' : p === '/404' ? '404.html' : p.slice(1)
    assert.ok(existsSync(new URL(file, root)), `${p} is published but ${file} does not exist`)
  }
})

test('spellings that Pages redirects to a published page pass', async () => {
  for (const p of ['/index', '/index.html', '/404.html', '/404/', '/?utm=x']) assert.ok((await ask(p)).passed, p)
})

test('every other tracked file answers 404, with or without .html or a trailing slash', async () => {
  const files = execFileSync('git', ['ls-files'], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim().split('\n')
  const site = new Set(['/index.html', '/404.html', ...routes.exclude])
  const hidden = files.map(f => '/' + f).filter(p => !site.has(p))
  for (const p of ['/README.md', '/functions/_middleware.js', '/_routes.json', '/dawn-publish.json', '/.smoke/check-site.py']) {
    assert.ok(hidden.includes(p), `${p} should be repo-only`)
  }
  for (const p of hidden) for (const spelling of [p, p + '/', p + '.html', p.replace(/\.[^./]+$/, '')]) {
    const { res, passed } = await ask(spelling)
    assert.ok(!passed && res.status === 404, `${spelling} is served`)
  }
})

test('encoded, doubled or re-cased spellings of a repo file do not get past the gate', async () => {
  for (const p of ['/README%2Emd', '/%52EADME.md', '//README.md', '/readme.md', '/x/../README.md', '/index/README.md', '/.git/config', '/og.png/../README.md']) {
    assert.equal((await ask(p)).res.status, 404, p)
  }
})

test('the 404 carries the site page, never the asked-for file, and is not cached', async () => {
  const { res, assets } = await ask('/README.md?x=1')
  assert.deepEqual(assets, [HOST + '/404'])
  assert.equal(await res.text(), 'not-found page')
  assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8')
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
})

test('HEAD on a repo file is a 404 with no body', async () => {
  const { res } = await ask('/README.md', 'HEAD')
  assert.equal(res.status, 404)
  assert.equal(res.body, null)
})
