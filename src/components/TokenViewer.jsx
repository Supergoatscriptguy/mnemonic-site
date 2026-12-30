// text, and the tokens it becomes. the tokenizer is the one in engine.wasm, on this thread and
// without a model. both files (140 KB) load when somebody puts the cursor in the box
import { useEffect, useRef, useState } from 'react'
import { tokenizer } from '../lib/tokenizer.js'
import './token-viewer.css'

const LIMIT = 2000
const first = { text: 'Mnemonic', tokens: [['M', 77], ['nem', 30177], ['onic', 4734]] }

async function load() {
  const { e, mem } = await tokenizer()
  const bytes = (at, n) => new Uint8Array(mem.buffer, at, n)
  const io = e.alloc(1 << 16)
  const out = io + (1 << 14) // the longest text here is 8,000 bytes
  return s => {
    const b = new TextEncoder().encode(s)
    bytes(io, b.length).set(b)
    const ids = [...new Uint16Array(mem.buffer, out, e.tok_encode(io, b.length, out))]
    return ids.map(t => [show(bytes(e.tok_bytes(t), e.tok_len(t)).slice()), t])
  }
}

// a token can stop in the middle of a character, and then only its bytes can be shown
function show(b) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b)
  } catch {
    return [...b].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' ')
  }
}

const seen = s => s.replaceAll(' ', '·').replaceAll('\n', '↵').replaceAll('\t', '→')
const many = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

export default function TokenViewer() {
  const [text, setText] = useState(first.text)
  const [tokens, setTokens] = useState(first.tokens)
  // off: no script yet, or the browser won't share memory with this page
  const [state, setState] = useState('off')
  const encode = useRef(null)
  const latest = useRef(first.text)

  useEffect(() => {
    setState(window.crossOriginIsolated ? 'ready' : 'static')
  }, [])

  async function start() {
    if (encode.current || state === 'loading' || state === 'static') return
    setState('loading')
    try {
      encode.current = await load()
      setTokens(encode.current(latest.current))
      setState('ready')
    } catch {
      setState('failed')
    }
  }

  function type(s) {
    latest.current = s
    setText(s)
    if (encode.current) setTokens(encode.current(s))
    else start()
  }

  const count = `${many(tokens.length, 'token')} for ${many([...text].length, 'character')}`
  const status = {
    loading: 'Loading the tokenizer, 140 KB.',
    failed: 'The tokenizer didn’t load. Click in the box to try again.',
    static: `${count}. This browser can’t run the tokenizer here, so this is only an example.`,
  }[state] ?? count + (text.length >= LIMIT ? '. The box stops at 2,000 characters.' : '.')

  return (
    <div className="tokens">
      <div className="slab">
        <label htmlFor="token-text">Type something, and see how the tokenizer cuts it up.</label>
        <textarea
          id="token-text"
          className="field"
          rows={2}
          maxLength={LIMIT}
          spellCheck={false}
          value={text}
          readOnly={state === 'off' || state === 'static'}
          onFocus={start}
          onChange={e => type(e.target.value)}
        />
      </div>
      <ol aria-label="Tokens">
        {tokens.map(([s, id], i) => <li key={i} className={i % 2 ? 'disp' : 'imm'}><code>{seen(s)}</code><span>{id}</span></li>)}
      </ol>
      <p className="muted" role="status">{status}</p>
    </div>
  )
}
