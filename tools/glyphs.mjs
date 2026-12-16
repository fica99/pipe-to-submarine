// Takes letter outlines out of Dela Gothic One (SIL OFL) into src/glyphs.json: node tools/glyphs.mjs
import opentype from 'opentype.js'
import { readFileSync, writeFileSync } from 'node:fs'
const b = readFileSync('node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff')
const f = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), out = {}
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?') {
  const g = f.charToGlyph(c), p = g.getPath(0, 0, 1000 / 700), k = v => +v.toFixed(4)
  out[c] = { w: k(g.advanceWidth / f.unitsPerEm), d: g.getPath(0, 0, 1).commands.map(o => [o.type, ...['x1', 'y1', 'x2', 'y2', 'x', 'y'].filter(n => n in o).map(n => k(n[0] === 'y' ? -o[n] : o[n]))]) }
}
writeFileSync('src/glyphs.json', JSON.stringify(out)); console.log(Object.keys(out).length, 'glyphs', JSON.stringify(out).length)
