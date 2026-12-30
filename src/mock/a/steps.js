// hello.asm, one instruction at a time. trace.json is what a small debugger saw while the
// real program ran: seven registers and seven stack slots before every instruction.
// the page is drawn from this when it's built, and scene.js uses it again for the Step button
import trace from './trace.json' with { type: 'json' }

export const regs = ['rax', 'rcx', 'rdx', 'r8', 'r9', 'rsp', 'rip']
export const slots = ['15FF58', '15FF50', '15FF48', '15FF40', '15FF38', '15FF30', '15FF28']

// .data and .bss as they lie in memory, 56 bytes from 140003000. the last four are `written`
export const text = 'Mnemonic online. x86-64, no CRT, just kernel32.\r\n'
export const memory = Array.from({ length: 56 }, (_, i) => text.charCodeAt(i) || 0)
export const base = 0x140003000
export const written = 0x34

export const hex = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, '0')
export const char = b => (b > 32 && b < 127 ? String.fromCharCode(b) : '')

const all = [0, 49]
export const steps = [
  { at: '140001000', bytes: '48 83 EC 28', op: 'sub', args: 'rsp, 40', stack: 5, reg: 'rsp',
    say: 'Room on the stack: 32 bytes of shadow space, and 8 to get rsp back to a multiple of 16.' },
  { at: '140001004', bytes: 'B9 F5 FF FF FF', op: 'mov', args: 'ecx, -11', reg: 'rcx',
    say: '−11 asks for the console’s output. Writing ecx also zeroes the top half of rcx.' },
  { at: '140001009', bytes: 'E8 2C 00 00 00', op: 'call', args: 'GetStdHandle', reg: 'rax',
    say: 'Windows returns the console’s output handle in rax.' },
  { at: '14000100E', bytes: '48 89 C1', op: 'mov', args: 'rcx, rax', reg: 'rcx',
    say: 'The handle is the first argument for WriteFile.' },
  { at: '140001011', bytes: '48 8D 15 E8 1F 00 00', op: 'lea', args: 'rdx, [msg]', reg: 'rdx', mem: [0, 1],
    say: 'The second argument. rdx now holds the address of the text, and the text starts with the name.' },
  { at: '140001018', bytes: '41 B8 31 00 00 00', op: 'mov', args: 'r8d, msglen', reg: 'r8', mem: all, soft: true,
    say: 'The third is the length: 49 bytes, which is 31 in hex.' },
  { at: '14000101E', bytes: '4C 8D 0D 0F 20 00 00', op: 'lea', args: 'r9, [written]', reg: 'r9', mem: [written, written + 4],
    say: 'The fourth is where WriteFile stores how many bytes it wrote.' },
  { at: '140001025', bytes: '48 C7 44 24 20 00 00 00 00', op: 'mov', args: 'qword [rsp+32], 0', stack: 1,
    say: 'The fifth goes on the stack, right above the shadow space.' },
  { at: '14000102E', bytes: 'E8 0D 00 00 00', op: 'call', args: 'WriteFile', mem: all, wrote: true,
    say: 'The text is on the screen, and written says 31. rcx, rdx, r8 and r9 are gone, as they may be after any call.' },
  { at: '140001033', bytes: '31 C9', op: 'xor', args: 'ecx, ecx', reg: 'rcx',
    say: 'Exit code 0. rcx was 0 already.' },
  { at: '140001035', bytes: 'E8 0C 00 00 00', op: 'call', args: 'ExitProcess',
    say: 'The program ends here, because there is nothing to return to.' },
]

export const first = 4

// everything the sheets show after instruction n has run
export function after(n) {
  const was = trace[n], now = trace[n + 1] ?? trace[n], s = steps[n]
  const reg = regs.map((name, i) => ({ name, value: now.r[i], lit: name === s.reg || (name !== 'rip' && now.r[i] !== was.r[i]) }))
  const rsp = now.r[5]
  const stack = slots.map((a, i) => ({ at: a, value: now.s[i], lit: i === s.stack || now.s[i] !== was.s[i], top: rsp.endsWith(a) }))
  const [from, to] = s.mem ?? [0, 0]
  const mem = memory.map((b, i) => {
    const w = s.wrote || n > 8
    return { value: w && i === written ? 49 : b, lit: (i >= from && i < to) || (s.wrote && i >= written && i < written + 4) }
  })
  return { reg, stack, mem, rip: steps[n + 1]?.at }
}
