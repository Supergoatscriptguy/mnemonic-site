// runs before every build: the old addresses, the excerpts and the files other sites link to
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const bad = []
const json = f => JSON.parse(readFileSync(f, 'utf8'))

const want = json('src/data/redirects.json')
const have = Object.fromEntries(json('vercel.json').redirects.map(r => [r.source, r.permanent && r.destination]))
for (const k of new Set([...Object.keys(want), ...Object.keys(have)]))
  if (want[k] !== have[k]) bad.push(`redirect ${k}: redirects.json says ${want[k]}, vercel.json ${have[k]}`)
for (const to of Object.values(want))
  if (!existsSync(`src/pages${to}.mdx`)) bad.push(`redirect to ${to}, which has no page`)

const ids = new Set(json('src/data/excerpts.json').excerpts.map(e => e.id))
for (const f of readdirSync('src', { recursive: true }).filter(f => /\.(mdx|astro)$/.test(f)))
  for (const [, id] of readFileSync(`src/${f}`, 'utf8').matchAll(/<Excerpt[^>]*\sid="([^"]+)"/g))
    if (!ids.has(id)) bad.push(`${f}: no excerpt "${id}"`)

for (const f of ['tokenizer.bin', 'engine.wasm', 'favicon.svg', 'og.png', 'robots.txt'])
  if (!existsSync(`public/${f}`)) bad.push(`public/${f} is missing`)

if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
