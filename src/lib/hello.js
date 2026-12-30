// test/hello.asm, the first program of the project, for the opening of the home page: every
// line with its bytes, the text it prints, and what each byte says
import data from '../data/excerpts.json'
import { read } from './bytes.js'

const cut = id => data.excerpts.find(e => e.id === id)
const e = cut('hello')
export const code = e.code.split('\n').map((src, i) => ({ src: src.split(';')[0].trim(), ...read(e.bytes[i]) }))
export const message = read(cut('hello-text').bytes[0]).bytes.map(b => b.hex)

export const kinds = { prefix: 'Prefix', opcode: 'Opcode', modrm: 'ModRM', disp: 'Displacement', imm: 'Immediate' }

// instruction by instruction, checked against the encodings by Readout.astro.
// [bytes, kind, what they say]
export const explain = [
  { why: '32 bytes of shadow space for the calls, plus 8 to get rsp back to a multiple of 16.',
    parts: [[1, 'prefix', '64 bits'], [1, 'opcode', 'arithmetic with a one-byte constant'], [1, 'modrm', 'subtract, from rsp'], [1, 'imm', '40']] },
  { why: 'Asks for the console’s output handle.',
    parts: [[1, 'opcode', 'mov into ecx'], [4, 'imm', '-11, low byte first']] },
  { why: 'Returns the console’s output handle in rax.',
    parts: [[1, 'opcode', 'call'], [4, 'disp', 'how far away it is, for the linker to fill in']] },
  { why: 'The handle is WriteFile’s first argument.',
    parts: [[1, 'prefix', '64 bits'], [1, 'opcode', 'mov'], [1, 'modrm', 'from rax to rcx']] },
  { why: 'The address of the text, the second argument.',
    parts: [[1, 'prefix', '64 bits'], [1, 'opcode', 'lea'], [1, 'modrm', 'into rdx, relative to rip'], [4, 'disp', 'the distance to msg, for the linker to fill in']] },
  { why: 'The length of the text, the third argument.',
    parts: [[1, 'prefix', 'one of r8 to r15'], [1, 'opcode', 'mov into r8d'], [4, 'imm', '49, low byte first']] },
  { why: 'Where WriteFile stores how many bytes it wrote.',
    parts: [[1, 'prefix', '64 bits, and one of r8 to r15'], [1, 'opcode', 'lea'], [1, 'modrm', 'into r9, relative to rip'], [4, 'disp', 'the distance to written, for the linker to fill in']] },
  { why: 'The fifth argument goes on the stack, above the shadow space.',
    parts: [[1, 'prefix', '64 bits'], [1, 'opcode', 'mov a constant into memory'], [2, 'modrm', 'at rsp plus'], [1, 'disp', '32'], [4, 'imm', '0']] },
  { why: 'Prints the text.',
    parts: [[1, 'opcode', 'call'], [4, 'disp', 'how far away it is, for the linker to fill in']] },
  { why: 'Exit code 0.',
    parts: [[1, 'opcode', 'xor'], [1, 'modrm', 'ecx with itself']] },
  { why: 'Ends the program, because there is nothing to return to.',
    parts: [[1, 'opcode', 'call'], [4, 'disp', 'how far away it is, for the linker to fill in']] },
]
