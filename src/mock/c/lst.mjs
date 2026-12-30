// reads a listing nasm wrote (lst/hello.lst, made with -l) and cuts every instruction's bytes into their parts
import text from './hello.lst?raw'
// prefix, opcode, operands. by hand, from the manual, for the instructions in hello.asm
const parts = { '4883EC28': [1, 1], B9F5FFFFFF: [0, 1], 'E8(00000000)': [0, 1], '4889C1': [1, 1], '488D15(00000000)': [1, 1], '41B831000000': [1, 1], '4C8D0D(00000000)': [1, 1], '48C744242000000000': [1, 1], '31C9': [0, 1] }
const lines = text.replace(/\r/g, '').split('\n').filter(l => /^ *\d+ /.test(l)).map(l => {
  const n = +l.slice(0, 6), adr = l.slice(7, 15).trim(), hex = l.slice(16, 40).trim(), src = l.slice(40)
  const [, code, note] = /^(.*?)(;.*)?$/.exec(src)
  const cut = parts[hex]
  return { n, adr, hex, pre: cut ? hex.slice(0, cut[0] * 2) : '', op: cut ? hex.slice(cut[0] * 2, (cut[0] + cut[1]) * 2) : '', rest: cut ? hex.slice((cut[0] + cut[1]) * 2) : hex, code: code.trimEnd(), note: note ?? '' }
})
export const listing = (from, to) => lines.filter(l => l.n >= from && l.n <= to)

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
// registers get the colour of the processor they are in, like everywhere on the site
export const paint = s => esc(s)
  .replace(/\b(r[a-d]x|e[a-d]x|r[sd]i|r[sb]p|r\d+d?|xmm\d+)\b/g, '<i>$1</i>')
  .replace(/^(\s*)(sub|mov|call|lea|xor|global|section)\b/, '$1<b>$2</b>')
  .replace(/^(\w+):/, '<strong>$1:</strong>')
