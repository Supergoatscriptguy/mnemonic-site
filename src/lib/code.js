// highlighting for every listing on the site. the colors are css variables (see
// "listings" in global.css), so one theme does for light and dark
import { readFileSync } from 'node:fs'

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

// shiki writes a style attribute on every token; swap it for a class, which is a
// fraction of the html. `from` numbers the lines, `mark` is a set of line numbers
export const listing = ({ from, mark } = {}) => ({
  name: 'listing',
  pre(node) {
    delete node.properties.style
    node.properties.class = 'listing' + (from ? ' numbered' : '') + (mark?.size ? ' marked' : '')
  },
  line(node, n) {
    if (from) node.properties['data-n'] = from + n - 1
    if (mark?.has((from ?? 1) + n - 1)) node.properties.class = 'line mark'
  },
  span(node) {
    const kind = /--c-(\w+)/.exec(node.properties.style ?? '')?.[1]
    delete node.properties.style
    if (kind && kind !== 'text') node.properties.class = kind
  },
})

// "128-129,133" -> Set of line numbers
export const lines = s =>
  new Set(
    String(s ?? '').split(',').filter(Boolean).flatMap(p => {
      const [a, b = a] = p.split('-').map(Number)
      return Array.from({ length: b - a + 1 }, (_, i) => a + i)
    }),
  )
