// engine.wasm on the page's own thread with the tokenizer and no model, for the token viewer and
// for the chat, which has to know if a message fits before it sends it. both files are 140 KB
let loaded = null

export const tokenizer = () => (loaded ??= load().catch(err => { loaded = null; throw err }))

async function load() {
  const get = async f => {
    const r = await fetch(f)
    if (!r.ok) throw new Error(`${f}: ${r.status}`)
    return r.arrayBuffer()
  }
  const [wasm, merges] = await Promise.all(['/engine.wasm', '/tokenizer.bin'].map(get))
  const mem = new WebAssembly.Memory({ initial: 64, maximum: 256, shared: true })
  const e = (await WebAssembly.instantiate(wasm, { env: { mem } })).instance.exports
  const file = e.alloc(merges.byteLength)
  new Uint8Array(mem.buffer, file, merges.byteLength).set(new Uint8Array(merges))
  if (e.tok_load(file, merges.byteLength) !== 1) throw new Error("that isn't a tokenizer")
  return { e, mem }
}
