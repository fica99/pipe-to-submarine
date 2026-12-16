// npm test: opens the built page in Chrome and uses it like a person does: mouse, finger, keyboard.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { AxeBuilder } from '@axe-core/playwright'
await import('./build.mjs')
const html = await readFile('dist/index.html', 'utf8'), url = pathToFileURL('dist/index.html').href, errors = []
assert.match(html, /<html lang="en">/); assert.doesNotMatch(html, /\p{Script=Cyrillic}/u)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] })
async function open(width, height, more = {}, init) {
  const context = await browser.newContext({ viewport: { width, height }, ...more }), page = await context.newPage(); page.setDefaultTimeout(60000)
  page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push('network: ' + r.url()) })
  if (init) await page.addInitScript(init); await page.goto(url); await page.evaluate(() => document.fonts.ready); return page
}
const ready = async page => { await page.waitForSelector('body.ready'); await page.waitForFunction(() => demo.S.build >= 1 && demo.S.open > 0.99); await page.waitForTimeout(800) }
const until = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 30000 }), is = (page, f, arg) => page.evaluate(f, arg), pressed = (page, id) => page.getAttribute(id, 'aria-pressed')
const audit = async page => { const { violations } = await new AxeBuilder({ page }).analyze(); assert.deepEqual(violations.map(v => [v.id, v.nodes[0].failureSummary, v.nodes[0].target]), []) }
// a point on the screen where a part is really under the finger
const spot = (page, id) => is(page, id => { const g = innerWidth > 800 ? 18 : 10, r = new Set(), key = (x, y) => x * 10000 + y; for (let y = 60; y < innerHeight - 100; y += g) for (let x = 112; x < innerWidth - 20; x += g) if (document.elementFromPoint(x, y)?.id === 'sea' && demo.pick(x, y)?.id === id) r.add(key(x, y))
  let best = null, top = 0; for (const k of r) { const x = Math.floor(k / 10000), y = k % 10000; let n = 1; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) n += r.has(key(x + i * g, y + j * g)); if (n > top) { top = n; best = [x, y] } } return best }, id)
// every control stays inside the window and no two of them overlap
const layout = async page => { const bad = await is(page, () => { const r = [...document.querySelectorAll('button, .apart, #tape, h1, #card, #full')].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').filter(e => e.getClientRects().length && getComputedStyle(e).opacity !== '0').map(e => [e.id || e.className || e.textContent.trim(), e.getBoundingClientRect(), e]), out = []
  for (const [n, a] of r) if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push([n, 'outside', a.left, a.top, a.right, a.bottom].join(' ')); for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const [n, a, e] = r[i], [m, b, f] = r[j]; if (!e.contains(f) && !f.contains(e) && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(n + ' over ' + m) }
  for (const e of document.querySelectorAll('.keys button, .apart, .modes button')) if (e.scrollWidth > e.clientWidth + 1) out.push(e.textContent.trim() + ' text is cut'); return out }); assert.deepEqual(bad, [], JSON.stringify(page.viewportSize())) }

try {
  // ---- mouse
  const p = await open(1440, 900, {}, () => { window.events = []; window.goatcounter = { count: e => events.push(e) } }); await ready(p); await audit(p); await layout(p)
  const az = await is(p, () => demo.cam.az); await p.mouse.move(700, 180); await p.mouse.down(); await p.mouse.move(820, 190, { steps: 6 }); await p.mouse.up(); assert.ok(Math.abs(await is(p, () => demo.cam.az) - az) > 8, 'the water does not turn the view')
  await p.mouse.wheel(0, -400); assert.ok(await is(p, () => demo.cam.zoom) > 1.2, 'the wheel does not zoom'); await p.click('#reset'); await p.waitForTimeout(900)
  let [x, y] = await spot(p, 'reactor'); await p.mouse.move(x, y); await p.waitForTimeout(150); await p.mouse.move(x + 1, y); assert.match(await p.innerText('#tag'), /reactor/i)
  await p.mouse.down(); await p.mouse.move(x + 60, y - 150, { steps: 12 }); assert.ok(await is(p, () => demo.free.reactor.held)); await p.mouse.up(); assert.ok(await is(p, () => demo.free.reactor.loose && demo.sub.parts.reactor.userData.off.length() > 2), 'the part did not come off')
  await p.click('#back'); await until(p, () => demo.sub.parts.reactor.userData.off.length() === 0); assert.ok(await p.isHidden('#back'))
  ;[x, y] = await spot(p, 'galley'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 14, y - 8, { steps: 4 }); await p.mouse.up(); await until(p, () => demo.sub.parts.galley.userData.off.length() === 0) // a small pull springs back
  ;[x, y] = await spot(p, 'reactor'); await p.mouse.click(x, y); assert.ok(await p.isVisible('#card')); assert.match(await p.innerText('#name'), /reactor/i); await p.waitForTimeout(700); await audit(p); await layout(p)
  const names = new Set(); for (let i = 0; i < 14; i++) { names.add(await p.innerText('#name')); assert.ok((await p.innerText('#info')).length > 20); await p.click('#next'); await layout(p) } assert.equal(names.size, 14); await p.click('#prev'); await p.click('#close'); assert.ok(await p.isHidden('#card'))
  console.log('Mouse: turn, zoom, pull, put back, tap, tour OK')
  // ---- buttons and sliders
  const box = await p.locator('#marks').boundingBox(); await p.mouse.move(20, box.y + box.height * 0.2); await p.mouse.down(); await p.mouse.move(20, box.y + box.height * 0.75, { steps: 8 }); await p.mouse.up(); assert.equal(await p.getAttribute('#tape', 'aria-valuenow'), '300'); await until(p, () => Math.abs(+document.querySelector('#depth').textContent - 300) < 3)
  const s = await p.locator('#apart').boundingBox(); await p.mouse.move(s.x + 16, s.y + s.height / 2); await p.mouse.down(); await p.mouse.move(s.x + s.width - 4, s.y + s.height / 2, { steps: 8 }); await p.mouse.up(); await until(p, () => demo.S.apart > 0.97); await p.waitForTimeout(500); await layout(p)
  await p.click('#hull'); assert.equal(await pressed(p, '#hull'), 'false'); await p.click('#hull'); await p.click('#quiet'); await until(p, () => demo.S.quiet === 1); assert.equal(await pressed(p, '#quiet'), 'true'); await p.click('#quiet')
  await p.click('#ping'); assert.equal(await pressed(p, '#ping'), 'true'); await until(p, () => demo.S.dark > 0.9); await until(p, () => demo.S.ping < 0); assert.equal(await pressed(p, '#ping'), 'false')
  await p.click('#blow'); await until(p, () => demo.S.y > 2); await until(p, () => !demo.S.blow); assert.equal(await is(p, () => demo.S.depthTo), 0)
  await p.click('[data-mode=pipe]'); assert.ok(await p.isHidden('#tour')); await layout(p); await p.focus('#tape'); await p.keyboard.press('PageDown'); await p.keyboard.press('PageDown'); await until(p, () => demo.S.crushed > 1); assert.match(await p.innerText('#say'), /Crushed/); await p.keyboard.press('Home'); await until(p, () => demo.S.crushed < 0); await p.click('[data-mode=sub]'); await ready(p)
  await p.click('#mute'); assert.equal(await pressed(p, '#mute'), 'true')
  console.log('Depth, take apart, hull, quiet, ping, surface, pipe, mute OK')
  // ---- keyboard only
  await p.focus('#sea'); const a0 = await is(p, () => demo.cam.az); await p.keyboard.press('ArrowRight'); assert.ok(await is(p, () => demo.cam.az) !== a0); await p.keyboard.press('Enter'); assert.ok(await p.isVisible('#card')); await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#card')); assert.equal(await is(p, () => document.activeElement.id), 'sea')
  await p.focus('#apart'); await p.keyboard.press('End'); assert.equal(await is(p, () => demo.S.apartTo), 1)
  const seen = new Set(); await p.focus('#sea'); for (let i = 0; i < 16; i++) { await p.keyboard.press('Tab'); seen.add(await is(p, () => { const e = document.activeElement, s = getComputedStyle(e); if (e !== document.body && s.outlineStyle === 'none') throw Error('no focus ring on ' + e.id); return e.id || e.dataset.mode || e.tagName })) } for (const id of ['mute', 'reset', 'tape', 'apart', 'hull', 'quiet', 'ping', 'tour', 'blow']) assert.ok(seen.has(id), 'Tab does not reach ' + id)
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932], [667, 375], [844, 390], [768, 1024], [1024, 768], [1280, 720], [1920, 1080]]) { await p.setViewportSize({ width, height }); await is(p, () => { demo.choose(null); demo.S.apartTo = 0 }); await p.waitForTimeout(250); await layout(p); await is(p, () => demo.choose('reactor')); await p.waitForTimeout(700); await layout(p); await is(p, () => demo.setMode('pipe')); await p.waitForTimeout(150); await layout(p); await is(p, () => demo.setMode('sub')) }
  await p.waitForFunction(() => events.length > 30); await p.waitForTimeout(3000); const sent = await is(p, () => events.map(e => e.path)); assert.equal(sent.length, new Set(sent).size, 'an action is counted twice'); assert.ok(await is(p, () => events.every(e => e.event === true)))
  for (const e of ['touched', 'pulled-reactor', 'opened-reactor', 'taken-apart', 'button-ping', 'button-blow', 'mode-pipe', 'pipe-crushed', 'stayed-30-seconds']) assert.ok(sent.includes('submarine-' + e), 'not counted: ' + e)
  console.log(`Keyboard, ten window sizes and ${sent.length} counted actions OK`); await p.context().close()
  // ---- fingers
  const t = await open(390, 844, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await ready(t); const cdp = await t.context().newCDPSession(t), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  await touch('touchStart', [150, 160], [240, 160]); for (let i = 1; i <= 8; i++) await touch('touchMove', [150 - i * 9, 160], [240 + i * 9, 160]); await touch('touchEnd'); assert.ok(await is(t, () => demo.cam.zoom) > 1.8, 'pinch does not zoom'); await t.tap('#reset'); await t.waitForTimeout(900)
  ;[x, y] = await spot(t, 'sonar') ?? await spot(t, 'nose'); const id = await is(t, ([x, y]) => demo.pick(x, y).id, [x, y]); await touch('touchStart', [x, y]); for (let i = 1; i <= 10; i++) await touch('touchMove', [x - i * 5, y - i * 16]); await touch('touchEnd'); assert.ok(await is(t, id => demo.sub.parts[id].userData.off.length() > 1, id), 'a finger does not pull a part'); await t.tap('#back'); await t.waitForTimeout(900)
  ;[x, y] = await spot(t, 'control') ?? await spot(t, 'sail'); await t.touchscreen.tap(x, y); await t.waitForTimeout(700); assert.ok(await t.isVisible('#card')); await audit(t); console.log('Fingers: pinch, pull, tap OK'); await t.context().close()
  // ---- inside a post on X: a square frame without forms, on another site
  for (const size of [270, 320, 350, 516, 598]) {
    const context = await browser.newContext({ viewport: { width: size, height: size } }), post = await context.newPage(), src = 'http://demo.test/?play'; post.on('pageerror', e => errors.push(e.stack))
    await context.route('**/*', r => r.fulfill({ contentType: 'text/html', body: r.request().url() === src ? html : `<!doctype html><title>Post</title><iframe src="${src}" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" style="width:100vw;height:100vh;border:0;position:fixed;inset:0"></iframe>` }))
    await post.goto('http://post.test/'); const el = await post.waitForSelector('iframe'), f = await el.contentFrame(); await f.waitForSelector('body.ready'); await f.waitForFunction(() => demo.S.build >= 1); f.viewportSize = () => ({ size }); await layout(f); await f.click('#tour'); await f.waitForTimeout(700); await layout(f); assert.ok(await f.isVisible('#card'))
    await f.click('#close'); await f.focus('#apart'); await f.press('#apart', 'End'); await f.waitForFunction(() => demo.S.apart > 0.9); await f.click('[data-mode=pipe]'); await f.waitForTimeout(200); await layout(f); await context.close()
  }
  console.log('Inside a post: five sizes OK')
  // ---- calm motion and no 3D
  const r = await open(1280, 720, { reducedMotion: 'reduce' }); await r.waitForSelector('body.ready'); assert.equal(await is(r, () => demo.S.build), 1); await r.click('#tour'); assert.ok(await r.isVisible('#card')); await r.context().close()
  const before = errors.length, w = await open(390, 844, {}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...o) { return /webgl/.test(k) ? null : g.call(this, k, ...o) } }); await w.waitForSelector('#sorry', { state: 'visible' }); assert.ok(await w.isHidden('footer')); errors.length = before; await w.context().close(); console.log('Reduced motion and the message without WebGL OK')
  assert.deepEqual(errors, [])
} finally { await browser.close() }
