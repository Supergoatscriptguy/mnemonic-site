// every chapter, in reading order. the title is only written here: the menu, the lists,
// the pager and the page itself all take it from this file.
// `folder` is what the chapter is about, `size` its line count on the public main branch
export const groups = [
  {
    name: 'Getting started',
    chapters: [
      { slug: 'toolchain', title: 'The toolchain', folder: 'build.bat', summary: 'NASM, the linker, a build script, and a hello world with no C runtime behind it.' },
      { slug: 'library', title: 'The shared library', folder: 'lib', size: '2,774 lines of NASM', summary: 'Files, memory, printing floats, timers, random numbers, threads and a progress bar.' },
    ],
  },
  {
    name: 'The data',
    chapters: [
      { slug: 'data', title: 'The data pipeline', folder: 'data', size: '5,345 lines of NASM', summary: 'Reading Parquet files, with their snappy and zstd compression, to get the training text out.' },
      { slug: 'tokenizer', title: 'The tokenizer', folder: 'tokenizer', size: '4,175 lines of NASM', summary: 'Byte-level BPE, trained on a sample of the data and then run over all of it.' },
    ],
  },
  {
    name: 'The GPU',
    chapters: [
      { slug: 'gpu', title: 'Talking to the GPU', folder: 'gpu', size: '2,304 lines of NASM and 2,358 of PTX', summary: 'Calling the CUDA driver from assembly, the first PTX kernels, and tensor core matmuls.' },
      { slug: 'transformer', title: 'A transformer in PTX', folder: 'model', size: '2,502 lines of NASM and 3,084 of PTX', summary: 'The forward and backward passes, gradient checks, and flash attention.' },
      { slug: 'faster-training', title: 'Faster training, and FP8', folder: 'gpu', size: '2,304 lines of NASM and 2,358 of PTX', summary: 'A profiler, a second CUDA stream, and 8-bit floats on the tensor cores.' },
    ],
  },
  {
    name: 'Training',
    chapters: [
      { slug: 'pretraining', title: 'Pretraining', folder: 'train', size: '3,752 lines of NASM', summary: 'Three runs on one RTX 5070 Ti, from 19 hours to eight days, and what went wrong in them.' },
      { slug: 'chat-tuning', title: 'Teaching it to chat', folder: 'train', size: '3,752 lines of NASM', summary: 'Fine-tuning on conversations, giving it an identity, and two bugs that made it look dumb.' },
    ],
  },
  {
    name: 'Running it',
    chapters: [
      { slug: 'quantization', title: 'Quantization and Ollama', folder: 'chat', size: '4,029 lines of NASM', summary: 'Shrinking the weights to 8 and 4 bits, what that costs, and exporting to GGUF.' },
      { slug: 'cpu-engine', title: 'The CPU engine', folder: 'chat', size: '4,029 lines of NASM', summary: 'AVX2 and VNNI matrix code, a KV cache, a thread pool that spins, and the console chat.' },
      { slug: 'browser-engine', title: 'The browser engine', folder: 'site', size: '1,285 lines of WebAssembly text', summary: 'The same engine written again in WebAssembly, which is what runs the chat page.' },
    ],
  },
]

export const chapters = groups.flatMap(g => g.chapters)
