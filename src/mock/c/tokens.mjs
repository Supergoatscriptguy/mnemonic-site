// the ids a text has for the model, from the site's own tokenizer (engine.wasm), when the site is built
import { readFileSync } from 'node:fs'
const mem = new WebAssembly.Memory({ initial: 64, maximum: 256, shared: true })
const e = (await WebAssembly.instantiate(readFileSync('public/engine.wasm'), { env: { mem } })).instance.exports
const merges = readFileSync('public/tokenizer.bin'), file = e.alloc(merges.length)
new Uint8Array(mem.buffer, file, merges.length).set(merges)
if (e.tok_load(file, merges.length) !== 1) throw new Error('tokenizer.bin')
const io = e.alloc(1 << 16), out = io + (1 << 14)
export function tokens(s) {
  const b = new TextEncoder().encode(s)
  new Uint8Array(mem.buffer, io, b.length).set(b)
  return [...new Uint16Array(mem.buffer, out, e.tok_encode(io, b.length, out))].map(t => ({
    id: t, hex: t.toString(16).toUpperCase().padStart(4, '0'), s: Buffer.from(new Uint8Array(mem.buffer, e.tok_bytes(t), e.tok_len(t))).toString() }))
}
