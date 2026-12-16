// Films the real interface of the interactive model (dist/index.html) without its picture, frame by frame, for the end of the film.
// node film/make.mjs where film/out/reactor.json reactor 87 94 && node film/capture.mjs
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, 'film/out/ui'), FPS = 60; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const plan = await import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents: "export { UI, explodeAt } from './src/plan.js'; export { smooth, lerp, outCubic } from './src/lib.js'", resolveDir: root }, bundle: true, write: false, format: 'esm' })).outputFiles[0].contents).toString('base64')), { UI, explodeAt, smooth, lerp } = plan
const at = JSON.parse(readFileSync(join(root, 'film/out/reactor.json')))
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] }), page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })
await page.goto(pathToFileURL(join(root, 'dist/index.html')).href); await page.waitForSelector('body.ready')
await page.addStyleTag({ content: 'html,body{background:none!important}#sea,#hint,#say,#tape{display:none!important}*{transition:none!important;animation:none!important}header,.tools{translate:0 var(--t)}footer{translate:0 var(--b)}' })
await page.evaluate(() => { demo.hold = true; demo.S.depthTo = 190; document.querySelector('#depth').textContent = 190; document.querySelector('#atm').textContent = '20 atmospheres'; for (const id of ['#needle', '#goal']) document.querySelector(id).style.top = 190 / 4 + '%' })
const r = await page.evaluate(() => { const b = document.querySelector('#apart').getBoundingClientRect(); return [b.left + 16, b.right - 16, (b.top + b.bottom) / 2] }), track = {}
for (let f = Math.round(UI[0] * FPS); f < Math.round(UI[1] * FPS); f++) {
  const t = f / FPS, e = explodeAt(t), slide = [lerp(r[0], r[1], e) * 3, r[2] * 3], part = at[f], k = smooth((t - 88.95) / 0.45) * (1 - smooth((t - 91.75) / 0.4)), rest = [820, 1290], a = smooth((t - 87.7) / 0.25) * (1 - smooth((t - 92.9) / 0.2)), hold = (t > 87.98 && t < 88.92) || (t > 89.42 && t < 91.75) || (t > 92.12 && t < 92.9) ? 1 : 0
  const come = smooth((t - 87.7) / 0.3), base = [lerp(rest[0], slide[0], come), lerp(rest[1], slide[1], come)]; track[f] = [lerp(base[0], part[0], k), lerp(base[1], part[1], k), a, hold]
  const tag = t > 89.42 && t < 91.75 ? [part[0] / 3 + 22, part[1] / 3 - 52] : null, out = 1 - smooth((t - 87.5) / 0.45) * (1 - smooth((t - 92.8) / 0.38))
  await page.evaluate(([e, tag, out]) => { const A = document.querySelector('#apart'), g = document.querySelector('#tag'), s = document.body.style; A.value = e * 100; A.style.setProperty('--v', e * 100 + '%'); g.hidden = !tag; if (tag) { g.textContent = 'Reactor'; g.style.transform = `translate(${tag[0]}px, ${tag[1]}px)` } s.setProperty('--t', -110 * out + 'px'); s.setProperty('--b', 190 * out + 'px'); s.setProperty('--l', -190 * out + 'px') }, [e, tag, out])
  await page.screenshot({ path: join(dir, f + '.png'), omitBackground: true })
}
writeFileSync(join(dir, 'track.json'), JSON.stringify(track)); await browser.close(); console.log('frames', Object.keys(track).length)
