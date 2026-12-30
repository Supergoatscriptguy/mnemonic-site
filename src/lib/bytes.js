// a line's machine code out of data/excerpts.json, which scripts/listing.mjs wrote:
// "0000 p48 o83 mEC i28", "25D3 =105" or nothing
const kinds = { p: 'prefix', o: 'opcode', m: 'modrm', d: 'disp', i: 'imm' }

export function read(s) {
  if (!s) return { at: '', bytes: [] }
  const [at, ...rest] = s.split(' ')
  if (rest[0][0] === '=') return { at, bytes: [], made: +rest[0].slice(1) }
  return {
    at: at === '-' ? '' : at,
    bytes: rest.map(b => ({ hex: b.slice(1), kind: kinds[b[0].toLowerCase()], hole: b[0] < 'a' })),
  }
}
