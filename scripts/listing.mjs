// assembles a copy of the source with nasm and reads its listing, for the bytes that stand
// beside the code on the site
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { data, split } from './x86.mjs'

const nasm = join(process.env.LOCALAPPDATA ?? '', 'bin/NASM/nasm.exe')

// the whole source at that commit goes into `dir`, since the files include each other
export function unpack(repo, commit, dir) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const tar = execFileSync('git', ['-C', repo, 'archive', '--format=tar', commit, '--', '*.asm', '*.inc', '*.ptx'], { maxBuffer: 1 << 28 })
  execFileSync('tar', ['-xf', '-'], { cwd: dir, input: tar })
}

// every line of the file: { no, at, field, src, made }. `made` is what a macro on it turned
// into. a line that comes from somewhere else has <1> or more in front of its text
export function list(dir, file) {
  const out = file.replace(/\W/g, '_')
  execFileSync(nasm, ['-f', 'win64', '-I', 'lib/', '-l', `${out}.lst`, '-o', `${out}.obj`, file], { cwd: dir })
  const lines = [], elsewhere = []
  let section = ''
  for (const l of readFileSync(join(dir, `${out}.lst`), 'latin1').split(/\r?\n/)) {
    const no = +l.slice(0, 6), at = l.slice(7, 15).trim(), field = l.slice(16, 35).trim(), src = l.slice(40).trimEnd()
    if (!no) continue
    const from = /^<\d+>/.test(l.slice(36, 40)) ? elsewhere : lines
    const last = from.at(-1)
    if (last?.no === no && last.field.endsWith('-')) { last.field = last.field.slice(0, -1) + field; continue }
    section = /^\s*section\s+(\S+)/.exec(src)?.[1] ?? section
    const line = { no, at, field: /^[-0-9A-F()[\]]+$/.test(field) ? field : '', src, section, made: [] }
    from.push(line)
    if (from === elsewhere) lines.at(-1)?.made.push(line)
  }
  return { lines, elsewhere }
}

const size = field => (field.match(/[0-9A-F]{2}/g) ?? []).length
const letters = { prefix: 'p', opcode: 'o', modrm: 'm', disp: 'd', imm: 'i' }
const write = l => (/^\s*(\w+:?\s+)?(times\s.*)?d[bwdqto]\s/.test(l.src) ? data : split)(l.field)
  .map(b => (b.hole ? letters[b.kind].toUpperCase() : letters[b.kind]) + b.hex).join(' ')

// the lines from a to b as strings, read again by src/lib/bytes.js:
//   0000 p48 o83 mEC i28     its address in the section, then the bytes. a capital is a byte the linker fills in
//   25D3 =105                a macro that became 105 bytes
//   - p49 o29 mC9            inside a macro, if all of it comes out the same in every use
// or null if none of them has bytes
export function bytes({ lines, elsewhere }, a, b, code) {
  const res = [], hex = n => n.toString(16).toUpperCase().padStart(4, '0')
  let next = null, varies = false
  for (let no = a; no <= b; no++) {
    const l = lines.find(l => l.no === no)
    if (l.src !== code[no - a]) throw new Error(`line ${no} of the listing isn't the one in the file: ${l.src}`)
    const made = l.made.filter(m => m.field && m.section === l.section)
    if (l.field) {
      const at = parseInt(l.at, 16)
      if (next !== null && at !== next) throw new Error(`line ${no} should be at ${hex(next)}, not ${l.at}`)
      next = at + size(l.field)
      res.push(`${hex(at)} ${write(l)}`)
    } else if (made.length && !/^\s*%/.test(l.src)) {
      const at = parseInt(made[0].at, 16), n = made.reduce((n, m) => n + size(m.field), 0)
      if (next !== null && at !== next) throw new Error(`line ${no} should be at ${hex(next)}, not ${made[0].at}`)
      next = at + n
      res.push(`${hex(at)} =${n}`)
    } else {
      const uses = new Set(elsewhere.filter(m => m.no === no && m.src.trim() === l.src.trim() && m.field).map(m => write(m)))
      varies ||= uses.size > 1
      res.push(uses.size === 1 ? `- ${[...uses][0]}` : '')
    }
  }
  if (varies) return null
  return res.some(s => / [a-z]/i.test(s)) ? res : null
}
