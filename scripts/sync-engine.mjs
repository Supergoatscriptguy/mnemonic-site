// copies the browser engine and the tokenizer from the Mnemonic repo next door, or from another
// checkout of it: node scripts/sync-engine.mjs <folder>
// engine.wasm is built there from site\engine.wat (.\build.bat site\engine), and
// chat-session.js is what the chat page (src/chat) runs it with
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('..', import.meta.url))
const repo = resolve(process.argv[2] ?? join(here, '../Mnemonic'))
const files = [
  ['site/engine.wasm', 'public/engine.wasm'],
  ['site/chat-session.js', 'src/chat/chat-session.js'],
  ['site/chat-worker.js', 'src/chat/chat-worker.js'],
  ['datasets/tokenizer.bin', 'public/tokenizer.bin'],
]

// an engine from before the repetition penalty would build fine and then break the chat
const wrong = files.map(([from]) => from).filter(f => !existsSync(join(repo, f))).map(f => `${f} isn't there`)
if (existsSync(join(repo, files[0][0]))) {
  const has = WebAssembly.Module.exports(new WebAssembly.Module(readFileSync(join(repo, files[0][0])))).map(e => e.name)
  for (const f of ['samp_penalize', 'eng_rewind']) if (!has.includes(f)) wrong.push(`engine.wasm has no ${f}, it's older than the chat page`)
}
if (wrong.length) {
  console.error(`nothing copied from ${repo}:\n` + wrong.join('\n'))
  process.exit(1)
}
for (const [from, to] of files) {
  copyFileSync(join(repo, from), join(here, to))
  console.log(`${to}  ${statSync(join(repo, from)).size} bytes`)
}
