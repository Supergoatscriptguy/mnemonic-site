// npm run check, after a build: links and anchors inside the site, and wording that
// shouldn't be on it. prints what it finds, with the page
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const old = Object.keys(JSON.parse(readFileSync('src/data/redirects.json', 'utf8'))).map(p => p.slice(1))
const pages = readdirSync('dist', { recursive: true })
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => f.endsWith('.html') && !old.includes(f.split('/')[0]))
const html = Object.fromEntries(pages.map(f => [('/' + f).replace(/\/?index\.html$|\.html$/, '') || '/', readFileSync(`dist/${f}`, 'utf8')]))
const ids = p => new Set([...html[p].matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))

const words = [
  [/TODO/, 'TODO'],
  [/—/, 'an em dash'],
  [/blob\/main/, 'a link to main, which moves'],
  [/\bstage \d/i, 'a stage number'],
  [/\bchapter \d/i, 'a chapter number'],
]
let n = 0
const say = (page, what) => { n++; console.log(`${page}: ${what}`) }
for (const [page, s] of Object.entries(html)) {
  for (const [re, what] of words) if (re.test(s)) say(page, what)
  for (const [, href] of s.matchAll(/\shref="([^"]*)"/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue
    const [path, hash] = href.split('#')
    const to = path.split('?')[0] || page
    if (!html[to]) { if (!existsSync(`dist${to}`)) say(page, `broken link ${href}`) }
    else if (hash && !ids(to).has(hash)) say(page, `no #${hash} on ${to}`)
  }
}
console.log(`${Object.keys(html).length} pages, ${n} things to fix`)
process.exitCode = n ? 1 : 0
