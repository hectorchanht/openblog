// What a visitor, a link preview, an installer and the smoke monitor get from the committed files: one
// language at a time, published assets, share card, 404 page, manifest, PNG files that decode, and a
// check-site.py that goes red when the landing breaks. No network.
// Run: node --test test/site.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, inflateSync } from 'node:zlib'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = f => readFileSync(join(root, f), 'utf8')
const html = read('index.html'), notFound = read('404.html')
const manifest = JSON.parse(read('site.webmanifest'))
const published = JSON.parse(read('_routes.json')).exclude
const host = JSON.parse(read('dawn-publish.json')).host
const meta = key => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]

// ---- one language at a time (the CSS half of the toggle; page.test.mjs covers the script half)

// The rules that mention data-lang, applied as a browser would: the most specific wins, then the last one.
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => selectors.split(',')
  .filter(s => s.includes('data-lang')).map(s => {
    const m = s.trim().match(/^(?:html\[lang="([\w-]+)"\] )?(\w+)?\[data-lang="(\w+)"\]$/)
    assert.ok(m, `this test cannot read the selector ${s.trim()}`)
    const [, page, tag, lang] = m
    return { page, tag, lang, display: body.match(/display:\s*([\w-]+)/)?.[1], weight: (page ? 11 : 0) + (tag ? 1 : 0) + 10 }
  }))
function shown(page, tag, lang) {
  const hits = rules.filter(r => r.display && r.lang === lang && (!r.page || r.page === page) && (!r.tag || r.tag === tag))
  return hits.sort((a, b) => a.weight - b.weight).at(-1)?.display !== 'none'
}

test('every bilingual block shows in its own language and is hidden in the other', () => {
  const blocks = new Set([...html.matchAll(/<(\w+)[^>]*\bdata-lang="(\w+)"/g)].map(m => `${m[1]} ${m[2]}`))
  assert.ok(blocks.size >= 4, [...blocks].join())
  for (const [tag, lang] of [...blocks].map(b => b.split(' '))) {
    assert.equal(shown('en', tag, lang), lang === 'en', `<${tag} data-lang="${lang}"> on the English page`)
    assert.equal(shown('zh-Hant', tag, lang), lang === 'zh', `<${tag} data-lang="${lang}"> on the Chinese page`)
  }
})

test('without JavaScript the page is English', () => {
  assert.match(html, /<html lang="en">/)
})

// ---- files the page asks for

test('every same-site file the page, the 404 and the manifest ask for is on the publish allowlist', () => {
  const refs = [...(html + notFound).matchAll(/\b(?:href|src|content)="([^"]+)"/g)].map(m => m[1])
    .filter(r => r.startsWith('/') || r.startsWith(`https://${host}/`))
  refs.push(manifest.start_url, ...manifest.icons.map(i => i.src))
  const paths = new Set(refs.map(r => new URL(r, `https://${host}`).pathname))
  for (const p of ['/og.png', '/favicon.svg', '/site.webmanifest', '/icon-192.png']) assert.ok(paths.has(p), `${p} is no longer referenced`)
  for (const p of paths) assert.ok(published.includes(p), `${p} is used but answers 404 (_routes.json)`)
})

// Signature, chunk checksums and pixel data. icons.test.mjs reads pixels but never the checksums.
function checkPng(buf, name) {
  assert.equal(buf.toString('hex', 0, 8), '89504e470d0a1a0a', `${name} is not a PNG`)
  const idat = [], types = []
  for (let o = 8; o < buf.length; o += buf.readUInt32BE(o) + 12) {
    const end = o + 8 + buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8)
    assert.ok(end + 4 <= buf.length, `${name}: ${type} is cut short`)
    assert.equal(buf.readUInt32BE(end), crc32(buf.subarray(o + 4, end)), `${name}: bad checksum on ${type}`)
    types.push(type)
    if (type === 'IDAT') idat.push(buf.subarray(o + 8, end))
  }
  assert.equal(types.at(-1), 'IEND', `${name} has no end`)
  assert.ok(inflateSync(Buffer.concat(idat)).length > 0, `${name} is empty`)
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`
}

test('every published PNG, and the one inside favicon.ico, is a whole file a browser can decode', () => {
  const pngs = published.filter(p => p.endsWith('.png'))
  assert.ok(pngs.length >= 6)
  for (const p of pngs) checkPng(readFileSync(join(root, p)), p)
  const ico = readFileSync(join(root, 'favicon.ico')), at = ico.readUInt32LE(18)
  assert.equal(ico.readUInt16LE(2), 1, 'favicon.ico is not an icon file')
  assert.equal(checkPng(ico.subarray(at, at + ico.readUInt32LE(14)), 'favicon.ico'), `${ico[6]}x${ico[7]}`)
})

// ---- link previews and install

test('the share card says what the page says, with an image of the declared size', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1]
  assert.equal(meta('og:title'), title)
  assert.equal(meta('twitter:title'), title)
  assert.ok(meta('description')?.length > 50)
  assert.equal(meta('og:description'), meta('description'))
  assert.equal(meta('twitter:description'), meta('description'))
  assert.equal(meta('twitter:card'), 'summary_large_image')
  assert.equal(meta('og:image'), `https://${host}/og.png`)
  assert.equal(meta('twitter:image'), meta('og:image'))
  assert.equal(checkPng(readFileSync(join(root, 'og.png')), 'og.png'), `${meta('og:image:width')}x${meta('og:image:height')}`)
})

test('the installed app opens the home page under the site name and colour', () => {
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.name, meta('og:site_name'))
  assert.ok(manifest.short_name)
  assert.equal(manifest.theme_color, meta('theme-color'))
})

// ---- not-found page

test('the 404 page loads the shared Dawn page for this product and still helps when that fails to load', () => {
  const script = notFound.match(/<script ([^>]+)><\/script>/)[1]
  assert.match(script, /src="https:\/\/dawnstudio\.app\/lib\/dawn-404\/v1\/dawn-404\.js"/)
  const product = script.match(/data-product="([^"]+)"/)[1]
  // The module's own usage comment shows other products, so read the call without comments.
  const inits = [...html.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/DA\.init\(\{ game: '([^']+)'/g)].map(m => m[1])
  assert.deepEqual(inits, [product], 'the 404 and the page report as different products')
  assert.ok(script.includes(`data-name="${meta('og:site_name')}"`))
  const fallback = notFound.match(/<main id="dawn-404">([\s\S]*?)<\/main>/)[1]
  assert.match(fallback, /<a href="\/">[^<]*Back to OpenBlog[^<]*返回/)
})

// ---- the monitors themselves

test('check-site.py passes this tree and goes red for each way the landing can break', () => {
  const dir = mkdtempSync(join(tmpdir(), 'openblog-smoke-'))
  const check = () => {
    // No Chrome: the raw HTML is enough here, and the result is the same on every machine.
    const r = spawnSync('python3', [join(root, '.smoke/check-site.py'), '--repo', dir, '--no-live', '--json'],
      { encoding: 'utf8', env: { ...process.env, CHECK_SITE_CHROME: 'none' } })
    assert.ok(r.stdout, r.stderr || String(r.error))
    return { status: r.status, red: JSON.parse(r.stdout).targets[0].checks.filter(c => !c.pass).map(c => c.check) }
  }
  const page = s => writeFileSync(join(dir, 'index.html'), s)
  try {
    for (const p of ['/index.html', ...published.filter(p => p.includes('.'))]) cpSync(join(root, p), join(dir, p))
    assert.deepEqual(check(), { status: 0, red: [] })
    const breaks = {
      text: html.replace(/<main[\s\S]*<\/main>/, '<main>END GOAL ROADMAP</main>'),
      goal: html.replace(/END GOAL|最終目標/g, ''),
      roadmap: html.replace(/ROADMAP|路線圖/g, ''),
      lang: html.replace(/<button class="btn langbtn"[\s\S]*?<\/button>/, ''),
      og: html.replace(/<meta property="og:image" [^>]*>/, ''),
      assets: html.replace('src="/favicon-32.png"', 'src="/gone.png"'),
    }
    for (const [name, broken] of Object.entries(breaks)) {
      assert.notEqual(broken, html, `${name}: nothing was broken`)
      page(broken)
      assert.deepEqual(check(), { status: 1, red: [name] })
    }
    page(html)
    cpSync(join(root, 'icon-512.png'), join(dir, 'og.png'))
    assert.deepEqual(check(), { status: 1, red: ['og'] }, 'share image of the wrong size')
    rmSync(join(dir, 'index.html'))
    assert.equal(check().status, 2, 'no page at all')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Known gap, reported and not fixed here: .planning/todos/pending/tests-not-in-ci-2026-12-29.md
test('every test file runs in a workflow', { todo: 'only icons.test.mjs runs in CI' }, () => {
  const dir = join(root, '.github/workflows')
  const globs = readdirSync(dir).flatMap(f => [...readFileSync(join(dir, f), 'utf8').matchAll(/node --test (.+)/g)])
    .flatMap(m => m[1].trim().split(/\s+/)).map(a => a.replace(/^["']|["']$/g, ''))
  const missing = readdirSync(join(root, 'test')).map(f => `test/${f}`).filter(f => f.endsWith('.test.mjs') && !globs.some(g => matchesGlob(f, g)))
  assert.deepEqual(missing, [])
})
