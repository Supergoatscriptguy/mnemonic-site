// takes the bytes of one instruction apart: prefix, opcode, modrm (with its sib byte),
// displacement and immediate. `field` is how nasm lists them, 488D15(00000000), with the
// addresses the linker still has to fill in between brackets.
// the parts have to come out exactly as long as the instruction. an opcode that isn't
// handled right stops the script that way, instead of putting a wrong color on a page

const one = op => op < 0x40 ? (op & 7) < 4
  : [0x63, 0x69, 0x6b, 0xc0, 0xc1, 0xc6, 0xc7, 0xf6, 0xf7, 0xfe, 0xff].includes(op)
    || (op >= 0x80 && op < 0x90) || (op >= 0xd0 && op < 0xd4) || (op >= 0xd8 && op < 0xe0)
const two = op => !((op >= 0x80 && op < 0x90) || (op >= 0xc8 && op < 0xd0) || (op >= 0x30 && op < 0x36) || [0x05, 0x0b, 0x77, 0xa2].includes(op))

function immediate(map, op, reg, short, wide) {
  const full = short ? 2 : 4
  if (map === 3) return 1
  if (map === 1) return (op >= 0x70 && op < 0x74) || [0xa4, 0xac, 0xba, 0xc2, 0xc4, 0xc5, 0xc6].includes(op) ? 1 : 0
  if (map) return 0
  if (op < 0x40) return (op & 7) === 4 ? 1 : (op & 7) === 5 ? full : 0
  if ([0x6a, 0x6b, 0x80, 0x83, 0xa8, 0xc0, 0xc1, 0xc6].includes(op) || (op & 0xf8) === 0xb0) return 1
  if ([0x68, 0x69, 0x81, 0xa9, 0xc7].includes(op)) return full
  if ((op & 0xf8) === 0xb8) return wide ? 8 : full
  if (op === 0xc2) return 2
  if ((op === 0xf6 || op === 0xf7) && reg < 2) return op === 0xf6 ? 1 : full
  return 0
}

const jump = (map, op) => map === 0
  ? ((op >= 0x70 && op < 0x80) || op === 0xeb || (op >= 0xe0 && op < 0xe4) ? 1 : op === 0xe8 || op === 0xe9 ? 4 : 0)
  : map === 1 && op >= 0x80 && op < 0x90 ? 4 : 0

const read = field => [...field.matchAll(/[([]([0-9A-F]+)[)\]]|([0-9A-F]{2})/g)]
  .flatMap(m => (m[1] ?? m[2]).match(/../g).map(hex => ({ hex, hole: m[1] !== undefined })))

export function split(field) {
  const bytes = read(field)
  const v = k => parseInt(bytes[k]?.hex ?? '0', 16)
  let i = 0
  const mark = (kind, n = 1) => { while (n-- > 0) { if (!bytes[i]) throw new Error(`${field} is too short`); bytes[i++].kind = kind } }

  let short = false, wide = false, map = 0
  while ([0x66, 0xf2, 0xf3, 0xf0, 0x2e, 0x36, 0x3e, 0x26, 0x64, 0x65].includes(v(i))) { short ||= v(i) === 0x66; mark('prefix') }
  if (v(i) === 0xc5) { mark('prefix', 2); map = 1 }
  else if (v(i) === 0xc4) { map = v(i + 1) & 31; mark('prefix', 3) }
  else if (v(i) === 0x62) { map = v(i + 1) & 7; mark('prefix', 4) }
  else {
    if ((v(i) & 0xf0) === 0x40) { wide = !!(v(i) & 8); mark('prefix') }
    if (v(i) === 0x0f) {
      mark('opcode'); map = 1
      if (v(i) === 0x38 || v(i) === 0x3a) { map = v(i) === 0x38 ? 2 : 3; mark('opcode') }
    }
  }
  const op = v(i)
  mark('opcode')

  let reg = 0
  if (map === 0 ? one(op) : map === 1 ? two(op) : true) {
    const mod = v(i) >> 6, rm = v(i) & 7
    reg = (v(i) >> 3) & 7
    mark('modrm')
    const base = mod < 3 && rm === 4 ? v(i) & 7 : -1
    if (base >= 0) mark('modrm')
    mark('disp', mod === 1 ? 1 : mod === 2 || (mod === 0 && (rm === 5 || base === 5)) ? 4 : 0)
  } else mark('disp', jump(map, op))
  mark('imm', immediate(map, op, reg, short, wide))
  if (i !== bytes.length) throw new Error(`${field}: ${i} bytes explained, ${bytes.length} there`)
  return bytes
}

// data is all value
export const data = field => read(field).map(b => ({ ...b, kind: 'imm' }))
