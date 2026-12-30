// nasm's own listing of a program (nasm -l), and what each byte in it is
import text from './hello.lst?raw'

// splits an instruction into prefix, opcode, modrm (with sib), displacement and immediate.
// the lengths come from the listing, so this only has to know which opcodes have a modrm
const plain = op => op < 0x40 ? (op & 7) > 3 : (op >= 0x40 && op < 0x60) || (op >= 0x70 && op < 0x80) || (op >= 0xa0 && op < 0xc0) || [0x68, 0x6a, 0x90, 0x98, 0x99, 0xc2, 0xc3, 0xc9, 0xcc, 0xe8, 0xe9, 0xeb].includes(op)
const plain0f = op => (op >= 0x80 && op < 0x90) || (op >= 0xc8 && op < 0xd0) || [0x05, 0x0b, 0x31, 0x77, 0xa2].includes(op)
const jumps = op => op === 0xe8 || op === 0xe9 || op === 0xeb || (op >= 0x70 && op < 0x80)

export function split(field) {
  const bytes = []
  for (const m of field.matchAll(/\(([^)]*)\)|([0-9A-F]{2})/g))
    for (const hex of (m[1] ?? m[2]).match(/../g)) bytes.push({ hex, v: parseInt(hex, 16), hole: m[1] !== undefined })
  let i = 0
  const mark = (kind, count = 1) => { while (count-- > 0 && i < bytes.length) bytes[i++].kind = kind }
  while ([0x66, 0xf2, 0xf3, 0xf0, 0x2e, 0x65].includes(bytes[i].v)) mark('prefix')
  let map = 0
  if (bytes[i].v === 0xc5 || bytes[i].v === 0xc4) { mark('prefix', bytes[i].v === 0xc5 ? 2 : 3); map = 1 }
  else if ((bytes[i].v & 0xf0) === 0x40) mark('prefix')
  if (!map && bytes[i].v === 0x0f) { map = 1; mark('opcode'); if (bytes[i].v === 0x38 || bytes[i].v === 0x3a) { mark('opcode'); map = 2 } }
  const op = bytes[i].v
  mark('opcode')
  if (!(map === 0 ? plain(op) : map === 1 && plain0f(op))) {
    const mod = bytes[i].v >> 6, rm = bytes[i].v & 7
    mark('modrm')
    const base = mod < 3 && rm === 4 ? bytes[i].v & 7 : -1
    if (base >= 0) mark('modrm')
    mark('disp', mod === 1 ? 1 : mod === 2 || (mod === 0 && (rm === 5 || base === 5)) ? 4 : 0)
  } else if (map === 0 ? jumps(op) : op < 0x90) mark('disp', 4)
  mark('imm', 15)
  return bytes
}

const lines = []
for (const l of text.split(/\r?\n/)) {
  const no = +l.slice(0, 6), field = l.slice(16, 40).trim()
  if (!no) continue
  const last = lines.at(-1)
  if (last?.no === no) last.field = last.field.replace(/-$/, '') + field
  else lines.push({ no, addr: l.slice(7, 15).trim(), field, src: l.slice(40) })
}

const start = lines.findIndex(l => l.src.startsWith('start:'))
export const code = lines.slice(start).filter(l => l.no).map(l => ({ ...l, bytes: l.field ? split(l.field) : [] }))
export const message = lines.find(l => l.src.startsWith('msg ')).field.match(/../g)
