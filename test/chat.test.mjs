// the chat page without a browser: node --test
// the engine here is a stand-in whose tokens are bytes and whose replies are given, under the
// real Session, so what the page shows can be held against what the model was really fed
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inline, markdown } from '../src/chat/markdown.js'
import { createChat, lineAt, meter } from '../src/chat/state.js'
import { byId, models, rows } from '../src/chat/models.js'
import * as real from '../src/chat/chat-session.js'
import { measure } from '../src/chat/measure.js'

const BOS = 32752, END = 32756
const names = { [BOS]: '<bos>', 32753: '<user>', 32754: '<bot>', [END]: '<end>' }

let store
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } }
globalThis.crossOriginIsolated = true
beforeEach(() => { store = {} })

function engine(ctx) {
  const mem = { buffer: new ArrayBuffer(4 << 20) }, bytes = new Uint8Array(mem.buffer)
  for (let i = 0; i < 256; i++) bytes[i] = i
  let top = 256, pos = 0
  const e = {
    replies: [], left: null, fed: [],
    alloc: n => (top += n + 7 & ~7) - (n + 7 & ~7),
    eng_get: i => ({ 7: ctx, 12: pos })[i],
    eng_reset: () => { pos = 0 },
    eng_rewind: n => { pos = Math.min(pos, n) },
    eng_step: t => { assert(pos < ctx, 'past the end of the context'); e.fed.push(t); pos++ },
    samp_penalize() {},
    samp_pick: () => { e.left ??= [...new TextEncoder().encode(e.replies.shift() ?? 'ok'), END]; const t = e.left.shift(); if (t === END) e.left = null; return t },
    tok_bytes: t => t, tok_len: () => 1,
    tok_encode: (p, n, out) => { new Uint16Array(mem.buffer, out, n).set(bytes.subarray(p, p + n)); return n },
  }
  return { e, mem }
}

// chat-session.js with that engine and no workers. hook(event) runs in the middle of a send
function standIn(ctx = 400) {
  const api = { ...real, kept: new Set(), opened: 0, hook() {}, isCached: async m => api.kept.has(m.url), forget: async m => { api.kept.delete(m.url) },
    prune: async list => { for (const u of api.kept) if (!list.some(m => m.url === u)) api.kept.delete(u) },
    async open({ model, threads, progress, signal }) {
      api.opened++
      if (api.fail) throw Object.assign(new Error('no'), { code: api.fail })
      if (api.wait) await new Promise((_, no) => signal.addEventListener('abort', () => no(Object.assign(new Error('closed'), { code: 'closed' }))))
      progress(model.bytes, model.bytes, api.kept.has(model.url))
      api.kept.add(model.url)
      const { e, mem } = engine(ctx), s = new real.Session(e, mem)
      Object.assign(api, { e, s })
      let stop = false, closed = false, sending = false, queue = Promise.resolve()
      const call = f => { const p = queue.then(() => { if (closed) throw Object.assign(new Error('closed'), { code: 'closed' }); return f() }); queue = p.catch(() => {}); return p }
      return { info: { ctx }, threads, memory: 1e8,
        send(text, opts, on) {
          assert(!sending, 'two sends at once'); sending = true; stop = false; api.opts = opts
          return call(() => {
            if (api.crash) throw Object.assign(new Error('boom'), { code: 'engine' })
            const r = s.send(text, opts, Object.fromEntries(Object.entries(on).map(([k, f]) => [k, (...a) => { f(...a); api.hook(k, ...a) }])), () => stop)
            if (closed) throw Object.assign(new Error('closed'), { code: 'closed' })
            return r
          }).finally(() => { sending = false })
        },
        stop() { if (sending) stop = true },
        reset() { this.stop(); return call(() => s.reset()) },
        setThreads: async n => n,
        close() { closed = stop = true } }
    } }
  return api
}

async function ready(ctx, before = () => {}) {
  const api = standIn(ctx)
  before(api)
  const chat = createChat({ api, workers: null })
  chat.mount()
  await chat.start()
  assert.equal(chat.get().phase, 'live')
  return { api, chat }
}

const inModel = api => api.s.hist.map(t => names[t] ?? String.fromCharCode(t)).join('')
// the same thing put together from what the page shows below its line
const onPage = ({ turns }) => {
  const at = lineAt(turns) ?? 0
  assert(turns.slice(0, at).every(t => !t.known), 'something above the line is still known')
  return '<bos>' + turns.slice(at).filter(t => t.state !== 'unread').map(t => {
    const text = t.cut ? t.text.slice(0, t.cut.from) + '\n...\n' + t.text.slice(t.cut.to) : t.text
    return `<user>${text}<end><bot>${t.reply}<end>`
  }).join('')
}
const agree = ({ api, chat }) => assert.equal(onPage(chat.get()), inModel(api))

test('each message on its own: the line is always above the last one', async () => {
  const c = await ready()
  for (const q of ['one', 'two', 'three']) { await c.chat.send(q); agree(c) }
  assert.equal(lineAt(c.chat.get().turns), 2)
})

test('memory switched on in the middle keeps the last exchange and no more', async () => {
  const c = await ready()
  for (const q of ['one', 'two', 'three']) await c.chat.send(q)
  c.chat.set('remember', true)
  await c.chat.send('four')
  agree(c)
  assert.equal(lineAt(c.chat.get().turns), 2)
  c.chat.set('remember', false)
  await c.chat.send('five')
  agree(c)
  assert.equal(lineAt(c.chat.get().turns), 4)
})

test('a full context loses the oldest exchanges, and the page says so', async () => {
  const c = await ready(400)
  c.chat.set('remember', true)
  let forgot = 0
  for (let i = 0; i < 12; i++) {
    c.api.e.replies.push(`answer ${i} `.repeat(5))
    await c.chat.send(`question ${i}`)
    agree(c)
    if (c.chat.get().forgot) forgot++
  }
  const { turns } = c.chat.get(), at = lineAt(turns)
  assert(forgot > 0 && at > 0 && at < 11, `the line is at ${at}`)
})

test('stopped while reading: the message is marked, and the model never had it', async () => {
  for (const remember of [false, true]) {
    const c = await ready()
    c.chat.set('remember', remember)
    await c.chat.send('one')
    c.api.hook = (what, done) => { if (what === 'reading' && done === 3) c.chat.stop() }
    await c.chat.send('a message that gets stopped')
    const t = c.chat.get().turns.at(-1)
    assert.deepEqual([t.state, t.known, t.reply, c.chat.get().busy], ['unread', false, '', false])
    agree(c)
    c.api.hook = () => {}
    await c.chat.send('two')
    agree(c)
    assert.equal(c.chat.get().turns.filter(t => t.known).length, remember ? 2 : 1)
  }
})

test('stopped right after sending', async () => {
  const c = await ready()
  const p = c.chat.send('one')
  c.chat.stop()
  await p
  assert.equal(c.chat.get().turns[0].state, 'unread')
  agree(c)
})

test('a reply that was stopped or cut off is in the memory as it stands on the page', async () => {
  const c = await ready()
  c.chat.set('remember', true)
  c.api.e.replies.push('a long answer that goes on')
  c.api.hook = (what, _, n) => { if (what === 'token' && n === 6) c.chat.stop() }
  await c.chat.send('one')
  assert.deepEqual([c.chat.get().turns[0].state, c.chat.get().turns[0].reply], ['stopped', 'a long'])
  agree(c)
  c.api.hook = () => {}
  c.api.e.left = null
  c.api.e.replies.push('x'.repeat(150))
  c.chat.set('max', 100)
  await c.chat.send('two')
  assert.deepEqual([c.chat.get().turns[1].state, c.chat.get().turns[1].n], ['max', 100])
  agree(c)
})

test('a message that is too long: what was left out is known, and the rest is what was read', async () => {
  const c = await ready(400)
  await c.chat.send('Here is a page. ' + 'words and more words. '.repeat(40) + 'What is the last thing?')
  const t = c.chat.get().turns[0]
  assert(t.cut.from > 0 && t.cut.to > t.cut.from)
  assert(inModel(c.api).includes('What is the last thing?<end>'))
  agree(c)
})

test('a message that is too long is only sent when somebody says so', async () => {
  const c = await ready(400), text = 'words and more words. '.repeat(40)
  const chat = createChat({ api: c.api, workers: null, measure: async t => (t.length > 199 ? { tokens: t.length, room: 199, lost: t.length - 199 } : null) })
  chat.mount()
  await chat.start()
  assert.equal(await chat.tooLong(text), true)
  assert.deepEqual([chat.get().long.text, chat.get().long.tokens, chat.get().turns.length], [text.trim(), 879, 0])
  assert.equal(await chat.tooLong('a short one'), false)
  assert.equal(chat.get().long, null)
  await chat.tooLong(text)
  await chat.send(text)
  assert.deepEqual([chat.get().long, chat.get().turns.length], [null, 1])
  assert(chat.get().turns[0].cut)
})

test('how long a message is, with the real tokenizer', async () => {
  const mem = new WebAssembly.Memory({ initial: 64, maximum: 256, shared: true })
  const e = new WebAssembly.Instance(new WebAssembly.Module(readFileSync('public/engine.wasm')), { env: { mem } }).exports
  const merges = readFileSync('public/tokenizer.bin'), at = e.alloc(merges.length)
  new Uint8Array(mem.buffer, at, merges.length).set(merges)
  assert.equal(e.tok_load(at, merges.length), 1)
  const load = async () => ({ e, mem }), line = 'The keeper climbed the stairs to light the lamp. '
  assert.equal(await measure('Hi!', 2048, load), null)
  assert.equal(await measure(line.repeat(60), 2048, load), null)
  const over = await measure(line.repeat(200), 2048, load)
  assert.equal(over.room, 1023)
  assert(over.tokens > 1900 && over.tokens < 2300 && over.lost > 4000, JSON.stringify(over))
  assert((await measure(line.repeat(200), 1024, load)).lost > over.lost)
  const huge = await measure(line.repeat(20000), 2048, load)
  assert(Math.abs(huge.tokens / over.tokens - 100) < 2, JSON.stringify(huge))
})

test('a download that never starts is noticed', async t => {
  const api = standIn(), chat = createChat({ api, workers: null })
  chat.mount()
  api.wait = true
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  t.mock.timers.enable({ apis: ['setInterval'] })
  const p = chat.start()
  now += 1000
  t.mock.timers.tick(1000)
  assert.deepEqual([chat.get().load.got, chat.get().load.quiet], [0, false])
  now += 3000
  t.mock.timers.tick(3000)
  assert.deepEqual([chat.get().load.got, chat.get().load.quiet], [0, true])
  chat.cancel()
  await p
})

test('a new chat in the middle of a reply', async () => {
  const c = await ready()
  let anew
  c.api.e.replies.push('a long answer that goes on')
  c.api.hook = (what, _, n) => { if (what === 'token' && n === 4) anew = c.chat.clear() }
  await c.chat.send('one')
  await anew
  assert.deepEqual([c.chat.get().turns.length, c.chat.get().busy, c.chat.get().used], [0, false, 0])
  assert.equal(inModel(c.api), '<bos>')
  c.api.hook = () => {}
  c.api.e.left = null
  await c.chat.send('two')
  agree(c)
})

test('switching models: the conversation stays, all of it above the line', async () => {
  const c = await ready()
  c.chat.set('remember', true)
  await c.chat.send('one')
  await c.chat.send('two')
  c.chat.unload()
  let s = c.chat.get()
  assert.deepEqual([s.phase, s.turns.length, lineAt(s.turns), s.live], ['idle', 2, 2, null])
  c.chat.pick('126m-int4')
  await c.chat.start()
  await c.chat.send('three')
  s = c.chat.get()
  agree(c)
  assert.deepEqual([lineAt(s.turns), s.turns[1].by, s.turns[2].by], [2, '300m-int8', '126m-int4'])
})

test('unloaded in the middle of a reply', async () => {
  const c = await ready()
  c.api.e.replies.push('a long answer that goes on')
  c.api.hook = (what, _, n) => { if (what === 'token' && n === 4) c.chat.unload() }
  await c.chat.send('one')
  const s = c.chat.get()
  assert.deepEqual([s.phase, s.busy, s.error, s.turns[0].state, s.turns[0].known], ['idle', false, null, 'closed', false])
  c.api.hook = () => {}
  await c.chat.start()
  await c.chat.send('two')
  agree(c)
})

test('the engine breaks: back to the list of models, with the reason, and it can start again', async () => {
  const c = await ready()
  await c.chat.send('one')
  c.api.crash = true
  await c.chat.send('two')
  assert.deepEqual([c.chat.get().phase, c.chat.get().error.code, c.chat.get().busy, c.chat.get().turns.length], ['idle', 'engine', false, 2])
  c.api.crash = false
  await c.chat.start()
  assert.deepEqual([c.chat.get().phase, c.chat.get().error], ['live', null])
})

test('only one message at a time, and no empty ones', async () => {
  const c = await ready()
  const p = c.chat.send('one')
  assert.equal(await c.chat.send('two'), false)
  await p
  assert.equal(await c.chat.send('  \n'), false)
  assert.equal(c.chat.get().turns.length, 1)
})

test('cancel and a failed download both lead back to the list', async () => {
  const api = standIn(), chat = createChat({ api, workers: null })
  chat.mount()
  api.wait = true
  const p = chat.start()
  assert.equal(chat.get().phase, 'loading')
  chat.cancel()
  await p
  assert.deepEqual([chat.get().phase, chat.get().error], ['idle', null])
  api.wait = false
  api.fail = 'download'
  await chat.start()
  assert.deepEqual([chat.get().phase, chat.get().error.code], ['idle', 'download'])
})

test('only changed settings are saved, and the frozen ones of the old page go', async () => {
  store.mnemonic = JSON.stringify({ temp: 0.2, max: 400, multi: true, threads: 3 })
  const c = await ready()
  assert.equal('mnemonic' in store, false)
  const { temp, topp, rep, window, max } = c.chat.settings()
  assert.deepEqual({ temp, topp, rep, window, max }, real.defaults)
  const saved = () => JSON.parse(store['mnemonic-chat'])
  assert.deepEqual(saved(), { model: '300m-int8' })
  c.chat.set('temp', 0.3)
  assert.deepEqual(saved(), { model: '300m-int8', temp: 0.3 })
  await c.chat.send('one')
  assert.deepEqual(c.api.opts, { ...real.defaults, temp: 0.3 })
  c.chat.set('temp', real.defaults.temp)
  assert.deepEqual(saved(), { model: '300m-int8' })
  c.chat.set('max', 200)
  c.chat.set('remember', true)
  c.chat.reset()
  assert.deepEqual(saved(), { model: '300m-int8', remember: true })
})

test('nonsense in the saved settings is ignored', () => {
  for (const s of ['{"temp":9,"topp":"x","max":300,"model":"900b","remember":"yes"}', 'nope', 'null', '[]']) {
    store['mnemonic-chat'] = s
    const chat = createChat({ api: standIn(), workers: null })
    chat.mount()
    assert.deepEqual(chat.get().mine, s.includes('300') ? { max: 300 } : {})
  }
})

test('which model is picked first', () => {
  const first = (how, saved) => {
    store = saved ? { 'mnemonic-chat': JSON.stringify({ model: saved }) } : {}
    const chat = createChat({ api: standIn(), workers: null })
    chat.mount(how)
    return chat.get().pick
  }
  assert.equal(first(), '300m-int8')
  assert.equal(first({ small: true }), '126m-int8')
  assert.equal(first({ small: true }, '755m-int4'), '755m-int4')
  assert.equal(first({ wanted: '126m-int4' }, '755m-int4'), '126m-int4')
  assert.equal(first({ wanted: 'no-such' }), '300m-int8')
})

test('old copies go, and the page only says a file is here when it is', async () => {
  const api = standIn(), at = 'https://huggingface.co/SuperGoatScriptGuy/Mnemonic/resolve/main/'
  api.kept = new Set([at + 'mnemonic-q4.mnm', at + 'mnemonic-q8.mnm', at + 'gone.mnm'])
  const chat = createChat({ api, workers: null }), soon = () => new Promise(r => setTimeout(r, 5))
  chat.mount()
  await soon()
  assert.deepEqual(chat.get().kept, ['126m-int8'])
  chat.pick('126m-int8')
  await chat.forgetFile()
  await soon()
  assert.deepEqual(chat.get().kept, [])
})

test('the list of models', () => {
  assert.equal(models.length, 6)
  assert.deepEqual(rows.map(r => r.files.map(f => f.id)), [['300m-int8', '300m-int4'], ['755m-int8', '755m-int4'], ['126m-int8', '126m-int4']])
  assert(byId('300m-int4').url.endsWith('mnemonic-300m-q4.mnm?v=2') && byId('300m-int8').url.endsWith('mnemonic-300m-q8.mnm'))
})

test('the speed falls to nothing when nothing arrives', () => {
  const speed = meter(100e6)
  let r
  for (let t = 0; t <= 5000; t += 100) r = speed(t * 1e4, t)
  assert(Math.abs(r.rate - 1e7) < 1 && Math.abs(r.left - 5) < 0.01)
  for (let t = 6000; t <= 11000; t += 1000) r = speed(5e7, t)
  assert.deepEqual(r, { rate: 0, left: null })
})

// ---- markdown

const code = text => ({ kind: 'code', text }), strong = (...parts) => ({ kind: 'strong', parts }), em = (...parts) => ({ kind: 'em', parts })

test('asterisks inside inline code stay', () => {
  assert.deepEqual(inline('`2 ** 3` is 8 and `3 ** 2` is 9'), [code('2 ** 3'), ' is 8 and ', code('3 ** 2'), ' is 9'])
  assert.deepEqual(inline('`*args` and `**kwargs`'), [code('*args'), ' and ', code('**kwargs')])
  assert.deepEqual(inline('**Using the `**` operator:** do'), [strong('Using the ', code('**'), ' operator:'), ' do'])
  assert.deepEqual(inline('*a `*` b*'), [em('a ', code('*'), ' b')])
})

test('bold, italics, and what only looks like them', () => {
  assert.deepEqual(inline('a **b** c *d* e'), ['a ', strong('b'), ' c ', em('d'), ' e'])
  assert.deepEqual(inline('***both***'), [strong(em('both'))])
  assert.deepEqual(inline('*a **b** c*'), [em('a ', strong('b'), ' c')])
  for (const s of ['2 * 3 * 4', '2 ** 3 and 3 ** 2', '5*3*2', 'a *half', '**open', '*args and *rest', '****', '`open', 'snake_case_name', '** Rayleigh scattering**'])
    assert.deepEqual(inline(s), [s])
  assert.deepEqual(inline('`` a`b ``'), [code('a`b')])
})

test('fences', () => {
  assert.deepEqual(markdown('```print(1)```\nAnd then *text*.'), [code('print(1)'), { kind: 'p', lines: [['And then ', em('text'), '.']] }])
  assert.deepEqual(markdown('```python\nx = 1\n\ny = 2\n```\nafter'), [code('x = 1\n\ny = 2'), { kind: 'p', lines: [['after']] }])
  assert.deepEqual(markdown('```python\nx = `1`'), [code('x = `1`')])
  assert.deepEqual(markdown('```\nx = 1```\nafter'), [code('x = 1'), { kind: 'p', lines: [['after']] }])
  assert.deepEqual(markdown('```print(1)\nprint(2)\n```'), [code('print(1)\nprint(2)')])
  assert.deepEqual(markdown('<script>alert(1)</script>'), [{ kind: 'p', lines: [['<script>alert(1)</script>']] }])
})

test('lists', () => {
  const p = (...lines) => ({ kind: 'p', lines: lines.map(l => [l]) }), ul = (...items) => ({ kind: 'list', start: null, items }), ol = (start, ...items) => ({ kind: 'list', start, items })
  assert.deepEqual(markdown('1. a\n2. b\n\n3. c'), [ol(1, [p('a')], [p('b')], [p('c')])])
  assert.deepEqual(markdown('1. a\n   - x\n   - y\n2. b'), [ol(1, [p('a'), ul([p('x')], [p('y')])], [p('b')])])
  assert.deepEqual(markdown('- a\nmore\n\nnot in it'), [ul([p('a', 'more')]), p('not in it')])
  assert.deepEqual(markdown('1. a\n\ntext\n\n2. b'), [ol(1, [p('a')]), p('text'), ol(2, [p('b')])])
  assert.deepEqual(markdown('## Title\n**x** y\nz'), [{ kind: 'h', line: ['Title'] }, { kind: 'p', lines: [[strong('x'), ' y'], ['z']] }])
  assert.deepEqual(markdown('In\n1969. That was it'), [p('In', '1969. That was it')])
})
