// cuts every code excerpt of the site out of the Mnemonic repo next door, at one commit of
// its public main branch, so the code on a page and the link under it can't disagree.
// add or move an excerpt in the list below, run it, and look at what it prints.
// the bytes beside the nasm code are nasm's own: it assembles a copy of the files as they are
// at that commit, in node_modules/.cache, and listing.mjs reads what it lists
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { bytes, list as assemble, unpack } from './listing.mjs'

const repo = fileURLToPath(new URL('../../Mnemonic/', import.meta.url))
const out = new URL('../src/data/excerpts.json', import.meta.url)
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { maxBuffer: 1 << 26 }).toString()
// give a commit to cut from another one: node scripts/sync-excerpts.mjs <commit>
const commit = git('rev-parse', process.argv[2] ?? 'origin/main').trim()
const copy = fileURLToPath(new URL('../node_modules/.cache/source', import.meta.url))
unpack(repo, commit, copy)

// id, page, file, first line, last line, language
const list = [
  ['hello-text', 'home', 'test/hello.asm', 10, 10, 'nasm'],
  ['hello', 'toolchain', 'test/hello.asm', 18, 32, 'nasm'],
  ['build-uses', 'toolchain', 'build.bat', 33, 49, 'bat'],
  ['div10', 'library', 'lib/fmt.asm', 56, 69, 'nasm'],
  ['progress-cells', 'library', 'lib/progress.asm', 127, 142, 'nasm'],
  ['ctrlc', 'library', 'lib/ctrlc.asm', 27, 42, 'nasm'],
  ['pq-open', 'data', 'data/parquet.asm', 569, 580, 'nasm'],
  ['getbits', 'data', 'data/zstd.asm', 91, 103, 'nasm'],
  ['pq-clear', 'data', 'data/parquet.asm', 553, 558, 'nasm'],
  ['split-tests', 'tokenizer', 'test/tok.asm', 105, 114, 'nasm'],
  ['bpe-scan', 'tokenizer', 'tokenizer/bpe.asm', 950, 965, 'nasm'],
  ['memeq', 'tokenizer', 'tokenizer/pretok.asm', 424, 431, 'nasm'],
  ['cuda-funcs', 'gpu', 'gpu/cuda.asm', 16, 28, 'nasm'],
  ['cu-macro', 'gpu', 'gpu/cuda.inc', 20, 33, 'nasm'],
  ['gemm-mma1', 'gpu', 'gpu/gemm.ptx', 119, 134, 'ptx'],
  ['mma-sync', 'home', 'gpu/gemm.ptx', 128, 129, 'ptx'],
  ['layer-fwd', 'transformer', 'model/model.asm', 2135, 2145, 'nasm'],
  ['flash-pv', 'transformer', 'model/attn.ptx', 842, 849, 'ptx'],
  ['step-loop', 'transformer', 'train/train.asm', 1128, 1138, 'nasm'],
  ['two-streams', 'faster-training', 'model/model.asm', 2326, 2334, 'nasm'],
  ['adam16', 'tour', 'model/ops.ptx', 1265, 1274, 'ptx'],
  ['ckpt-rename', 'pretraining', 'train/ckpt.asm', 103, 113, 'nasm'],
  ['nan-max', 'pretraining', 'test/gpu.asm', 596, 606, 'nasm'],
  ['pack-plus', 'chat-tuning', 'train/chatpack.asm', 1127, 1139, 'nasm'],
  ['sampler-fix', 'chat-tuning', 'train/train.asm', 2130, 2144, 'nasm'],
  ['mnm-format', 'quantization', 'chat/model.inc', 11, 19, 'nasm'],
  ['q4-unpack', 'quantization', 'chat/kernels.asm', 263, 266, 'nasm'],
  ['q4-fit', 'quantization', 'chat/quant.asm', 247, 257, 'nasm'],
  ['dot-paths', 'cpu-engine', 'chat/kernels.asm', 81, 96, 'nasm'],
  ['ticket', 'cpu-engine', 'lib/thread.asm', 145, 158, 'nasm'],
  ['att-keys', 'cpu-engine', 'chat/engine.asm', 562, 569, 'nasm'],
  ['helper-loop', 'browser-engine', 'site/engine.wat', 148, 162, 'wat'],
  ['wasm-dot', 'browser-engine', 'site/engine.wat', 986, 995, 'wat'],
  ['pad-rows', 'browser-engine', 'chat/engine.asm', 238, 244, 'nasm'],
]
const files = {}, listings = {}
const res = list.map(([id, page, file, a, b, lang]) => {
  const src = files[file] ??= git('show', `${commit}:${file}`).split(/\r?\n/)
  let code = src.slice(a - 1, b).map(l => l.replace(/\s+$/, ''))
  // an include file isn't assembled by itself
  const made = file.endsWith('.asm') ? bytes(listings[file] ??= assemble(copy, file), a, b, code) : null
  const pad = Math.min(...code.filter(Boolean).map(l => l.match(/^ */)[0].length))
  code = code.map(l => l.slice(pad))
  const wide = Math.max(...code.map(l => l.length))
  console.log(id.padEnd(15), `${file}#L${a}-L${b}`.padEnd(38), `${wide} wide`.padEnd(8), made ? 'bytes' : '     ', '|', code[0].slice(0, 50), '...', code.at(-1).slice(0, 50))
  return { id, chapter: page, file, from: a, to: b, lang, code: code.join('\n'), ...(made && { bytes: made }) }
})
writeFileSync(out, JSON.stringify({ commit, excerpts: res }, null, 1))
console.log(commit, `${res.length} excerpts, ${res.filter(e => e.lang === 'nasm').length} of nasm, ${res.filter(e => e.bytes).length} with bytes`)
