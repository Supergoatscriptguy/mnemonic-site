// everything the chat page knows, without the page: which model is picked, loading or live,
// the conversation, and how much of it the model still has. Chat.jsx draws get() and its
// buttons call the rest. nothing here touches the dom, so test/chat.test.mjs can drive it
import * as session from './chat-session.js'
import { measure as onPage } from './measure.js'
import { byId, models } from './models.js'

const KEY = 'mnemonic-chat'

export const limits = { temp: [0, 1.5], topp: [0.1, 1], rep: [1, 1.3], max: [100, 1000], threads: [1, 256] }

// a function with one simd instruction in it
const SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]
const able = () =>
  globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined' && WebAssembly.validate(new Uint8Array(SIMD))

// api = chat-session.js, or a stand-in. workers makes one of the engine's workers
export function createChat({ workers, api = session, measure = onPage, engine = '/engine.wasm', tokenizer = '/tokenizer.bin' }) {
  let state = {
    phase: 'idle',       // idle, loading, live
    able: true,          // can this browser run it at all
    pick: models[0].id,
    kept: [],            // ids of the models in the browser's cache
    load: null,          // { id, got, total, cached, rate, left, quiet }
    error: null,         // { code, id }
    live: null,          // { id, threads, memory, ctx }
    turns: [],           // one message and its reply each, see send()
    forgot: false,       // the last thing that made the model forget was a full context
    busy: false,
    long: null,          // { text, tokens, room, lost }, a message that wasn't sent because it doesn't fit
    used: 0,             // tokens of the context in use
    mine: {},            // the settings somebody changed. only those are saved
  }
  let chat = null, abort = null, turnIds = 0

  // tokens come faster than a page needs drawing, so those only show up 25 times a second
  const listeners = new Set()
  let timer = 0
  function tell() {
    clearTimeout(timer)
    timer = 0
    listeners.forEach(f => f())
  }
  function update(change, soon) {
    state = { ...state, ...change }
    if (!soon) tell()
    else timer ||= setTimeout(tell, 40)
  }
  const patch = (id, change, soon) => update({ turns: state.turns.map(t => (t.id === id ? { ...t, ...change } : t)) }, soon)

  // ---- settings

  const defaults = () => ({ ...api.defaults, threads: api.goodThreads(), remember: false })
  const settings = () => ({ ...defaults(), ...state.mine })
  function save(mine) {
    update({ mine })
    try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch {}
  }
  function set(key, value) {
    const { [key]: _, ...mine } = state.mine
    save(value === defaults()[key] ? mine : { ...mine, [key]: value })
    if (key === 'threads') threads()
  }
  function reset() {
    const { remember, model } = state.mine
    save({ ...(remember && { remember }), ...(model && { model }) })
    threads()
  }
  // the engine changes over after the reply that's going on, and says what it got
  function threads() {
    chat?.setThreads(settings().threads).then(n => state.live && update({ live: { ...state.live, threads: n } }), () => {})
  }
  function restore() {
    let got = {}
    try {
      localStorage.removeItem('mnemonic')       // the old page froze its defaults in there
      got = JSON.parse(localStorage.getItem(KEY)) ?? {}
    } catch {}
    const mine = {}
    for (const [k, [min, max]] of Object.entries(limits)) if (got[k] >= min && got[k] <= max) mine[k] = +got[k]
    if (mine.threads) mine.threads = Math.min(mine.threads, api.cores())
    if (got.remember === true) mine.remember = true
    if (byId(got.model)) mine.model = got.model
    return mine
  }

  // ---- the model

  async function look() {
    const have = await Promise.all(models.map(m => api.isCached(m)))
    update({ kept: models.filter((_, i) => have[i]).map(m => m.id) })
  }

  // the browser's half of the beginning. wanted = a model's id from the address
  function mount({ wanted, small } = {}) {
    const mine = restore()
    const pick = [wanted, mine.model, small && '126m-int8'].find(byId) ?? models[0].id
    update({ mine, pick, able: able() })
    api.prune(models).then(look)
  }

  async function start() {
    if (state.phase !== 'idle') return
    const { id, url, bytes, ctx } = byId(state.pick), ctl = (abort = new AbortController())
    const speed = meter(bytes)
    let got = 0, cached = state.kept.includes(id), last = performance.now()
    const show = () => {
      const now = performance.now()
      update({ load: { id, got, total: bytes, cached, quiet: now - last > 3000, ...speed(got, now) } })
    }
    update({ phase: 'loading', error: null, load: { id, got, total: bytes, cached, rate: 0, left: null, quiet: false } })
    const tick = setInterval(show, 1000)        // so the page notices when nothing arrives
    try {
      chat = await api.open({
        worker: workers, engine, tokenizer, model: { url, bytes }, threads: settings().threads, signal: ctl.signal,
        progress: (n, _, c) => { if (n > got) last = performance.now(); got = n; cached = c; show() },
      })
      save({ ...state.mine, model: id })
      update({ phase: 'live', load: null, live: { id, threads: chat.threads, memory: chat.memory, ctx: chat.info?.ctx ?? ctx }, used: 0 })
    } catch (err) {
      update({ phase: 'idle', load: null, error: ctl.signal.aborted ? null : { code: err.code, id } })
    }
    clearInterval(tick)
    look()
  }

  const cancel = () => state.phase === 'loading' && abort.abort()

  // the workers go and the memory with them. the conversation stays to be read
  function unload(error = null) {
    const c = chat
    chat = null
    update({ phase: 'idle', live: null, error, forgot: false, long: null, used: 0, turns: state.turns.map(gone) })
    c?.close()
    look()
  }

  async function forgetFile() {
    await api.forget(byId(state.pick))
    look()
  }

  // ---- the conversation

  // a turn: { id, by, text, cut, state, known, read, again, reply, n, rate }
  //   state   reading, writing, then how it ended: done, max, context, stopped, unread
  //           (stopped before the model had read it), closed (the model was unloaded)
  //   known   the model still has it
  //   again   a full context was trimmed for it, so what's left gets read again
  const gone = t => (t.known ? { ...t, known: false } : t)

  // a message that's too long isn't sent: this says true, get().long says by how much, and send()
  // would leave out its middle
  async function tooLong(message) {
    const text = message.trim(), c = chat
    if (!text || !c) return false
    const over = await measure(text, state.live.ctx).catch(() => null)
    if (chat !== c) return true                    // unloaded in the meantime
    if (over || state.long) update({ long: over && { text, ...over } })
    return !!over
  }

  async function send(message) {
    const text = message.trim(), c = chat
    if (!text || !c || state.busy) return false
    const id = ++turnIds, { remember, temp, topp, rep, window, max } = settings()
    const turn = { id, by: state.live.id, text, cut: null, state: 'reading', known: true, read: null, again: false, reply: '', n: 0, rate: 0 }
    // no waiting for the reset: the worker does things in order, and stop() has to work from here on
    if (!remember) c.reset().catch(() => {})
    update({ busy: true, long: null, turns: [...(remember ? state.turns : state.turns.map(gone)), turn], ...(!remember && { forgot: false }) })
    try {
      const r = await c.send(text, { temp, topp, rep, window, max }, {
        cut: cut => patch(id, { cut }),
        trimmed: ({ kept }) => {
          update({ turns: known(state.turns, kept, id), forgot: true })
          patch(id, { again: kept > 0 })
        },
        reading: (done, total) => patch(id, { read: [done, total] }, true),
        token: (piece, n, secs) => {
          const t = state.turns.find(t => t.id === id)
          if (t) patch(id, { state: 'writing', reply: t.reply + piece, n, rate: n / secs }, true)
        },
      })
      if (state.turns.some(t => t.id === id)) {     // not if there's a new chat by now
        patch(id, { state: r.end, n: r.tokens, rate: r.rate }, true)
        update({ busy: false, used: r.used, turns: known(state.turns, r.exchanges) })
      }
    } catch (err) {
      const t = state.turns.find(t => t.id === id)
      patch(id, { state: t?.n ? 'closed' : 'unread' })
      // the engine closes itself after an error
      if (chat === c) unload({ code: err.code, id: turn.by })
    }
    if (state.busy) update({ busy: false })
    return true
  }

  // the model has the last n exchanges. one it never got to read isn't among them.
  // skip = the turn that's being sent, which is on top of the n
  function known(turns, n, skip) {
    const out = turns.slice()
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].id === skip) continue
      const has = out[i].state !== 'unread' && n > 0
      if (has) n--
      if (out[i].known !== has) out[i] = { ...out[i], known: has }
    }
    return out
  }

  const stop = () => chat?.stop()

  // a reply that's being written ends first
  async function clear() {
    update({ turns: [], forgot: false, used: 0 })
    await chat?.reset().catch(() => {})
  }

  return {
    get: () => state,
    subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
    pick: id => update({ pick: id, error: null }),
    defaults, settings, set, reset, mount, start, cancel, unload: () => unload(), forgetFile, tooLong, send, stop, clear,
  }
}

// above which turn the line goes that says how far back the model can see. null = no line
export function lineAt(turns) {
  const first = turns.findIndex(t => t.known)
  return !turns.length || first === 0 ? null : first < 0 ? turns.length : first
}

// bytes a second over the last few seconds, and the seconds that are left
export function meter(total) {
  const seen = []
  return (got, now) => {
    seen.push([now, got])
    while (seen.length > 2 && now - seen[0][0] > 4000) seen.shift()
    const [then, had] = seen[0], rate = now - then > 300 ? ((got - had) / (now - then)) * 1000 : 0
    return { rate, left: rate ? (total - got) / rate : null }
  }
}
