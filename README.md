# mnemonic-site

The website for [Mnemonic](https://github.com/Supergoatscriptguy/Mnemonic), a chat model written in assembly. It has a
page that runs the model in your browser, a page about the released models, a short tour, and twelve chapters about how
it was built.

The model and everything that made it live in the main repo, all in assembly. This repo is only the website, built
with Astro and React.

## Running it

```
npm install
npm run dev
npm run build
npm run check
npm test
```

`build` first runs `scripts/check.mjs`, which stops it if the old addresses in `vercel.json` and
`src/data/redirects.json` disagree, a page asks for a code excerpt that doesn't exist, or a file is missing from
`public/`. `check` goes through the built pages for broken links and leftovers. `test` runs the chat page's logic
without a browser or a model.

The chat needs its page to be cross-origin isolated, since its threads share memory. `astro dev` and `astro preview`
send the right headers (see `astro.config.mjs`), and so does Vercel (see `vercel.json`).

## What comes from the main repo

Both scripts read a checkout of it next to this one.

- `npm run sync-engine` copies `engine.wasm`, a WebAssembly engine built from `site/engine.wat`, the two scripts that
  drive it (`chat-session.js` and `chat-worker.js`, into `src/chat/`) and the tokenizer. `tokenizer.bin` has to stay at
  that address, the main repo's README links to it.
- `npm run sync-excerpts` cuts the code excerpts out of the public main branch and writes them, with the commit, to
  `src/data/excerpts.json`. The list of what to cut is in the script. The machine code beside the NASM excerpts comes from
  NASM's own listing of those files, so the script needs NASM where the main repo's build looks for it.

The models are downloaded from [Hugging Face](https://huggingface.co/SuperGoatScriptGuy/Mnemonic) when someone
presses the button, not before.
