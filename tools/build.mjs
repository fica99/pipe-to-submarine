// node tools/build.mjs: one file, dist/index.html, with the scripts, fonts and sounds inside. Add --serve to rebuild on every reload.
import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = path => readFile(path, 'utf8')

async function page() {
  const licenses = await Promise.all(['three', '@fontsource/dela-gothic-one', '@fontsource-variable/sofia-sans-semi-condensed'].map(async n => n + '\n' + await read(`node_modules/${n}/LICENSE`)))
  const out = await build({
    entryPoints: ['src/style.css', 'src/demo.js'], outdir: 'dist', bundle: true, minify: true, write: false, format: 'esm', target: 'es2022',
    loader: { '.woff2': 'dataurl', '.woff': 'empty', '.mp3': 'dataurl', '.json': 'json' }, legalComments: 'none',
  })
  const text = end => out.outputFiles.find(f => f.path.endsWith(end)).text
  return (await read('src/index.html')).replace('/* styles */', () => text('.css')).replace('/* script */', () => text('.js').replaceAll('</script', '<\\/script')).replace('</body>', () => `<!--\n${licenses.join('\n').replaceAll('--', '- -')}\n-->\n</body>`)
}

if (process.argv.includes('--serve')) createServer(async (q, r) => { try { r.setHeader('content-type', 'text/html'); r.end(await page()) } catch (e) { r.statusCode = 500; r.end(String(e)) } }).listen(5180, '127.0.0.1', () => console.log('http://127.0.0.1:5180'))
else {
  await mkdir('dist', { recursive: true }); const html = await page(); await writeFile('dist/index.html', html); if (existsSync('src/card.jpg')) await copyFile('src/card.jpg', 'dist/card.jpg')
  console.log(`dist/index.html ${(html.length / 1e6).toFixed(2)} MB`)
}
