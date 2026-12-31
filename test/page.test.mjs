// The scripts and metadata inside index.html, run against a small fake browser: language toggle,
// analytics (consent, batching, delivery), and the URLs search engines read.
// Run: node --test test/page.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const html = read('index.html')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const langScript = scripts.find(s => s.includes('function setLang'))
const analytics = scripts.find(s => s.includes('window.DA ='))
const toggle = html.match(/class="btn langbtn" onclick="([^"]+)"/)[1]

function browser({ store = {}, language = 'en-US', dnt = null, blocked = false, beacon = true, width = 1200 } = {}) {
  const data = new Map(Object.entries(store)), on = {}, sent = [], timers = []
  const guard = f => (...a) => { if (blocked) throw new Error('SecurityError'); return f(...a) }
  const localStorage = {
    getItem: guard(k => data.get(k) ?? null),
    setItem: guard((k, v) => { data.set(k, String(v)) }),
    removeItem: guard(k => { data.delete(k) }),
  }
  const button = { textContent: '' }
  const listen = (type, f) => { (on[type] ||= []).push(f) }
  const document = {
    documentElement: { lang: 'en' }, visibilityState: 'visible', addEventListener: listen,
    querySelectorAll: s => (s === '.langbtn' ? [button] : []),
  }
  const record = via => (url, body) => { sent.push({ via, url, ...JSON.parse(body) }) }
  const window = {
    localStorage, document, crypto: globalThis.crypto, innerWidth: width, addEventListener: listen, URL, Date,
    location: new URL('https://openblog.dawnstudio.app/'),
    navigator: { language, doNotTrack: dnt, sendBeacon: (url, blob) => beacon && (record('beacon')(url, blob.text), true) },
    Blob: class { constructor(parts) { this.text = parts.join('') } },
    fetch: async (url, o) => { record('fetch')(url, o.body) },
    setInterval: f => timers.push(f), clearInterval: id => { timers[id - 1] = () => {} },
  }
  window.window = window
  const ctx = vm.createContext(window)
  return {
    data, document, button, sent, window,
    run: code => vm.runInContext(code, ctx),
    fire: (type, ev = {}) => (on[type] || []).forEach(f => f(ev)),
    tick: () => timers.forEach(f => f()),
    events: () => sent.flatMap(s => s.batch),
    names: () => sent.flatMap(s => s.batch.map(e => e.event)),
  }
}
const start = (opts, code) => { const b = browser(opts); b.run(code); return b }
const track = opts => start(opts, analytics)
const link = (href, cta) => {
  const el = { href, parentNode: null, getAttribute: k => (k === 'data-cta' ? cta ?? null : null) }
  el.closest = () => el
  return el
}

// ---- language

test('first visit follows the browser language; the button offers the other one', () => {
  for (const [language, lang, label] of [['en-US', 'en', '繁中'], ['fr', 'en', '繁中'], ['zh-HK', 'zh-Hant', 'EN'], ['ZH-tw', 'zh-Hant', 'EN']]) {
    const b = start({ language }, langScript)
    assert.equal(b.document.documentElement.lang, lang, language)
    assert.equal(b.button.textContent, label, language)
  }
})

test('a saved choice beats the browser language', () => {
  assert.equal(start({ language: 'zh-HK', store: { lang: 'en' } }, langScript).document.documentElement.lang, 'en')
  assert.equal(start({ language: 'en-US', store: { lang: 'zh' } }, langScript).document.documentElement.lang, 'zh-Hant')
})

test('the header button flips the language both ways and saves it', () => {
  const b = start({}, langScript)
  for (const [lang, saved, label] of [['zh-Hant', 'zh', 'EN'], ['en', 'en', '繁中']]) {
    b.run(toggle)
    assert.equal(b.document.documentElement.lang, lang)
    assert.equal(b.data.get('lang'), saved)
    assert.equal(b.button.textContent, label)
  }
})

test('the button still works when storage is blocked', () => {
  const b = start({ blocked: true }, langScript)
  b.run(toggle)
  assert.equal(b.document.documentElement.lang, 'zh-Hant')
})

// Known bug, reported and not fixed here: the storage read throws before navigator.language is looked at.
test('a Chinese browser with blocked storage still gets Chinese', { todo: 'index.html falls back to English' }, () => {
  assert.equal(start({ blocked: true, language: 'zh-HK' }, langScript).document.documentElement.lang, 'zh-Hant')
})

test('every English block has a Chinese one next to it', () => {
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'))
  const order = [...body.matchAll(/data-lang="(\w+)"/g)].map(m => m[1])
  assert.ok(order.length > 0)
  order.forEach((l, i) => assert.equal(l, i % 2 ? 'zh' : 'en', `block ${i + 1} breaks the en/zh pairing`))
})

// ---- analytics

test('a visit sends session_start and pageview, tagged as this site, under an anonymous id', () => {
  const b = track({ width: 390 })
  assert.deepEqual(b.sent, [], 'events wait for the batch timer')
  b.tick()
  assert.deepEqual(b.names(), ['session_start', 'pageview'])
  assert.equal(b.sent[0].url, 'https://us.i.posthog.com/batch/')
  assert.match(b.sent[0].api_key, /^phc_/)
  const e = b.events()[1]
  assert.equal(e.distinct_id, b.data.get('dawn-anon-id'))
  const { game, product_type, page, platform, is_returning } = e.properties
  assert.deepEqual({ game, product_type, page, platform, is_returning }, { game: 'openblog', product_type: 'site', page: '/', platform: 'mobile', is_returning: false })
  b.tick()
  assert.equal(b.sent.length, 1, 'a sent batch is not sent again')
})

test('a returning visitor keeps the id and reports days since the last visit', () => {
  const b = track({ store: { 'dawn-anon-id': 'same-person', 'dawn-last-visit': String(Date.now() - 3 * 86400000 - 1000) } })
  b.tick()
  const back = b.events().find(e => e.event === 'return_visit')
  assert.equal(back.properties.days_since_last, 3)
  assert.equal(back.distinct_id, 'same-person')
  assert.equal(back.properties.is_returning, true)
})

test('Do Not Track or an earlier opt-out sends nothing and stores no id', () => {
  for (const opts of [{ dnt: '1' }, { store: { 'dawn-analytics-off': '1' } }]) {
    const b = track(opts)
    b.fire('click', { target: link('https://dawnstudio.app/') })
    b.tick()
    b.fire('pagehide')
    assert.deepEqual(b.sent, [])
    assert.ok(!b.data.has('dawn-anon-id'))
  }
})

test('opting out mid-visit forgets the id and stops all later events', () => {
  const b = track()
  b.run('DA.setOptOut(true)')
  assert.equal(b.names().at(-1), 'analytics_optout')
  assert.equal(b.data.get('dawn-analytics-off'), '1')
  assert.ok(!b.data.has('dawn-anon-id'))
  const before = b.sent.length
  b.run("DA.track('pageview', {})")
  b.tick()
  b.fire('pagehide')
  assert.equal(b.sent.length, before)
})

test('hiding the tab flushes what is queued', () => {
  const b = track()
  b.document.visibilityState = 'hidden'
  b.fire('visibilitychange')
  assert.deepEqual(b.names(), ['session_start', 'pageview'])
})

// Known bug, reported and not fixed here: endSession() turns `enabled` off and then calls flush(), which
// returns when `enabled` is off. Everything still queued on pagehide is lost, session_end always.
const LOST = { todo: 'endSession disables analytics before its own flush' }
test('leaving the page sends one session_end', LOST, () => {
  const b = track()
  b.tick()
  b.fire('pagehide')
  b.fire('pagehide')
  assert.deepEqual(b.names(), ['session_start', 'pageview', 'session_end'])
  assert.equal(b.events().at(-1).properties.duration_bucket, '<60')
})
test('a visit shorter than the 5 s batch timer is still counted', LOST, () => {
  const b = track()
  b.fire('pagehide')
  assert.ok(b.names().includes('pageview'))
})

test('ten queued events go out without waiting for the timer', () => {
  const b = track()
  for (let i = 0; i < 8; i++) b.run(`DA.track('e${i}', {})`)
  assert.equal(b.events().length, 10)
})

test('a refused beacon falls back to fetch', () => {
  const b = track({ beacon: false })
  b.tick()
  assert.deepEqual(b.sent.map(s => s.via), ['fetch'])
  assert.deepEqual(b.names(), ['session_start', 'pageview'])
})

test('clicks report other-site links and data-cta, not links inside the site', () => {
  const b = track()
  b.tick()
  b.fire('click', { target: link('https://dawnstudio.app/blog') })
  b.fire('click', { target: link('https://openblog.dawnstudio.app/') })
  b.fire('click', { target: { parentNode: link('https://openblog.dawnstudio.app/', 'start') } })
  b.tick()
  const clicks = b.events().slice(2).map(e => [e.event, e.properties.dest ?? e.properties.cta_id])
  assert.deepEqual(clicks, [['outbound', 'dawnstudio.app'], ['cta_click', 'start']])
})

test('blocked storage does not break the page', () => {
  const b = track({ blocked: true })
  b.tick()
  assert.deepEqual(b.names(), ['session_start', 'pageview'])
})

test('an unreachable analytics host raises no error on the page', async t => {
  const errors = [], note = e => errors.push(e)
  process.on('unhandledRejection', note)
  t.after(() => process.off('unhandledRejection', note))
  const b = browser({ beacon: false })
  let calls = 0
  b.window.fetch = () => { calls++; return Promise.reject(new TypeError('Failed to fetch')) }
  b.run(analytics)
  b.tick()
  await new Promise(done => setTimeout(done, 20))
  assert.equal(calls, 1)
  assert.deepEqual(errors, [])
})

test('a browser without crypto.randomUUID still gets one valid anonymous id', () => {
  const b = browser()
  b.window.crypto = {}
  b.run(analytics)
  b.tick()
  assert.match(b.data.get('dawn-anon-id'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.equal(b.events()[0].distinct_id, b.data.get('dawn-anon-id'))
})

test('opting back in counts again from the next visit, under a new id', () => {
  const first = track()
  const old = first.data.get('dawn-anon-id')
  first.run('DA.setOptOut(true)')
  first.run('DA.setOptOut(false)')
  const next = track({ store: Object.fromEntries(first.data) })
  next.tick()
  assert.ok(next.names().includes('pageview'))
  assert.notEqual(next.events()[0].distinct_id, old)
})

// Known bugs, reported and not fixed here: .planning/audits/drift-2026-12-29.md findings 1 and 2.
test('events ask PostHog to drop the IP address', { todo: 'the inlined module is v1.1.0, before the IP guardrails' }, () => {
  const b = track()
  b.tick()
  for (const e of b.events()) {
    assert.equal(e.properties.$ip, '0.0.0.0', e.event)
    assert.equal(e.properties.$geoip_disable, true, e.event)
  }
})
test('the page has a control that calls the opt-out it promises', { todo: 'nothing calls DA.setOptOut' }, () => {
  assert.match(html.replace(/\/\*[\s\S]*?\*\//g, ''), /DA\.setOptOut\(/)
})

// ---- search and sharing

test('canonical, og:url, sitemap, robots and the publish host name the same site', () => {
  const home = `https://${JSON.parse(read('dawn-publish.json')).host}/`
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)[1], home)
  assert.equal(html.match(/property="og:url" content="([^"]+)"/)[1], home)
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), [home])
  assert.ok(read('robots.txt').includes(`Sitemap: ${home}sitemap.xml`))
  assert.doesNotMatch(html, /<meta name="robots"[^>]*noindex/)
  assert.match(read('404.html'), /<meta name="robots" content="noindex">/)
})
