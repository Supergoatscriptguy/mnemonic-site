// the little markdown the models write, as a tree. Reply.jsx draws it as react elements,
// so nothing a model says ever goes through html.
//   blocks: { kind: 'p', lines }, { kind: 'h', line }, { kind: 'code', text }, { kind: 'list', start, items }
//           a line is a list of parts, an item is a list of blocks, start is null for bullets
//   parts:  a string, { kind: 'code', text }, { kind: 'strong' | 'em', parts }

const FENCE = /^(\s*)(```+|~~~+)(.*)$/
const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/

export function markdown(src) {
  const root = [], lines = src.split('\n')
  let lists = []                       // the open lists, outermost first: { indent, node }
  let para = null, blank = false
  const inside = () => (lists.length ? lists.at(-1).node.items.at(-1) : root)
  const write = s => {
    if (!para) inside().push((para = { kind: 'p', lines: [] }))
    para.lines.push(inline(s.trim()))
  }

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    let m
    if (!l.trim()) {
      para = null
      blank = true
      continue
    }
    if ((m = l.match(FENCE))) {
      if (!/^\s/.test(l)) lists = []
      para = null
      const [, pad, mark, rest] = m, one = rest.indexOf(mark)
      if (one >= 0) {                  // all on one line, with maybe more text after it
        inside().push({ kind: 'code', text: rest.slice(0, one).trim() })
        const after = rest.slice(one + mark.length)
        if (after.trim()) write(after)
      } else {
        // what follows the mark is the language, or else it's already code
        const code = /^\s*[\w+#.-]*\s*$/.test(rest) ? [] : [rest.trim()]
        let after = ''
        while (++i < lines.length) {
          const at = lines[i].indexOf(mark)
          if (at >= 0) {
            if (lines[i].slice(0, at).trim()) code.push(lines[i].slice(0, at))
            after = lines[i].slice(at).replace(/^[`~]+/, '')
            break
          }
          code.push(lines[i])
        }
        const cut = l => (l.startsWith(pad) ? l.slice(pad.length) : l)
        inside().push({ kind: 'code', text: code.map(cut).join('\n') })
        if (after.trim()) write(after)
      }
    } else if ((m = l.match(/^#{1,6}\s+(.*?)\s*#*$/))) {
      lists = []
      para = null
      root.push({ kind: 'h', line: inline(m[1]) })
    } else if ((m = l.match(ITEM))) {
      const indent = m[1].length, start = /\d/.test(m[2]) ? parseInt(m[2]) : null
      while (lists.length && lists.at(-1).indent > indent + 1) lists.pop()
      let top = lists.at(-1)
      if (top && Math.abs(top.indent - indent) < 2 && (top.node.start === null) !== (start === null)) {
        lists.pop()
        top = null
      }
      if (!top || indent > top.indent + 1) {
        const node = { kind: 'list', start, items: [] }
        inside().push(node)
        lists.push((top = { indent, node }))
      }
      top.node.items.push([])
      para = null
      write(m[3])
    } else {
      if (blank && !/^\s{2}/.test(l)) lists = []
      write(l)
    }
    blank = false
  }
  return root
}

export function inline(s) {
  const out = []
  let plain = ''
  const put = node => {
    if (plain) out.push(plain)
    plain = ''
    out.push(node)
  }
  for (let i = 0; i < s.length; ) {
    const c = s[i], n = run(s, i)
    if (c === '`') {
      const end = tick(s, i + n, n)
      if (end >= 0) {
        // `` `x` `` has the spaces so it can hold a backtick
        const code = s.slice(i + n, end)
        put({ kind: 'code', text: /^ .*\S.* $/.test(code) ? code.slice(1, -1) : code })
        i = end + n
        continue
      }
    } else if (c === '*' && n < 4 && /\S/.test(s[i + n] ?? ' ')) {
      const size = Math.min(n, 2)
      const end = size === 1 && /[\w*]/.test(s[i - 1] ?? ' ') ? -1 : star(s, i + size, size)
      if (end >= 0) {
        put({ kind: size === 2 ? 'strong' : 'em', parts: inline(s.slice(i + size, end)) })
        i = end + size
        continue
      }
    }
    plain += s.slice(i, i + n)
    i += n
  }
  if (plain) out.push(plain)
  return out
}

// how many of the same mark stand in a row
function run(s, i) {
  if (s[i] !== '*' && s[i] !== '`') return 1
  let n = 1
  while (s[i + n] === s[i]) n++
  return n
}

// the end of a code span that was opened with n backticks
function tick(s, i, n) {
  while ((i = s.indexOf('`', i)) >= 0) {
    const have = run(s, i)
    if (have === n) return i
    i += have
  }
  return -1
}

// the end of *this* (size 1) or **this** (size 2). what's in code spans doesn't count
function star(s, from, size) {
  for (let i = from; i < s.length; ) {
    const n = run(s, i)
    if (s[i] === '`') {
      const end = tick(s, i + n, n)
      i = end < 0 ? i + n : end + n
    } else if (s[i] === '*') {
      // three in a row close both, the inner one first
      const fits = size === 2 ? n === 2 || n === 3 : n !== 2 && n < 4
      if (fits && i > from && /\S/.test(s[i - 1]) && (size === 2 || !/\w/.test(s[i + n] ?? ' '))) return i + n - size
      i += n
    } else i++
  }
  return -1
}
