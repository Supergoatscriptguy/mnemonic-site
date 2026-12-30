// highlighting for every listing on the site, and the bytes in front of the nasm ones. the colors
// are in styles/listing.css, so one theme does for light and dark
import { readFileSync } from 'node:fs'
import { read } from './bytes.js'

// read from the project root: the config, the pages and the build scripts all run there
const grammar = name => JSON.parse(readFileSync(`src/grammars/${name}.json`, 'utf8'))
export const langs = [grammar('nasm'), grammar('ptx'), grammar('wat')]

const token = (name, ...scope) => ({ scope, settings: { foreground: `var(--c-${name})` } })
export const theme = {
  name: 'listing',
  type: 'light',
  colors: { 'editor.foreground': 'var(--c-text)', 'editor.background': 'var(--c-paper)' },
  settings: [
    { settings: { foreground: 'var(--c-text)', background: 'var(--c-paper)' } },
    token('comment', 'comment'),
    token('label', 'entity.name.label', 'entity.name.function'),
    token('op', 'keyword', 'keyword.op', 'support.function'),
    token('mod', 'keyword.modifier', 'storage.size'),
    token('dir', 'keyword.directive', 'storage'),
    token('reg', 'variable.register'),
    token('num', 'constant.numeric', 'string', 'string.quoted'),
  ],
}

const el = (tagName, name, ...inside) => ({
  type: 'element', tagName, properties: { class: name },
  children: inside.map(c => (typeof c === 'string' ? { type: 'text', value: c } : c)),
})
const beside = m => {
  const span = el('span', 'bytes', ...(m.made ? [el('span', 'many', `${m.made} bytes`)] : m.bytes.map(b => el('i', b.hole ? 'hole' : b.kind, b.hex))))
  span.properties['aria-hidden'] = 'true'
  return span
}

// shiki writes a style attribute on every token; swap it for a class, which is a fraction of
// the html. `from` numbers the lines, `mark` is a set of line numbers. with `bytes`, from
// data/excerpts.json, a line starts with its address instead, if it has one, and its bytes
export function listing({ from, mark, bytes } = {}) {
  const made = bytes?.map(read)
  const placed = made?.some(m => m.at)
  return {
    name: 'listing',
    pre(node) {
      delete node.properties.style
      node.properties.class = 'listing' + (from ? ' numbered' : '') + (made ? ' coded' : '')
      if (made) node.properties.style = `--n:${Math.max(3, ...made.map(m => m.bytes.length))}`
    },
    line(node, n) {
      const m = made?.[n - 1]
      if (from) node.properties['data-n'] = placed ? m.at : from + n - 1
      if (mark?.has((from ?? 1) + n - 1)) node.properties.class = 'line mark'
      node.children = [...(m ? [beside(m)] : []), el('span', 'src', ...node.children)]
    },
    span(node) {
      const kind = /--c-(\w+)/.exec(node.properties.style ?? '')?.[1]
      delete node.properties.style
      if (kind && kind !== 'text') node.properties.class = kind
    },
  }
}

// "128-129,133" -> Set of line numbers
export const lines = s =>
  new Set(
    String(s ?? '').split(',').filter(Boolean).flatMap(p => {
      const [a, b = a] = p.split('-').map(Number)
      return Array.from({ length: b - a + 1 }, (_, i) => a + i)
    }),
  )
