// the chat page. state.js knows everything, this only draws it. the page is one long
// column: what was said, then whatever comes next, a message box or the list of models
import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { byId, rows } from './models.js'
import { cores } from './chat-session.js'
import { createChat, limits, lineAt } from './state.js'
import Reply from './Reply.jsx'
import './chat.css'

const workers = () => new Worker(new URL('./chat-worker.js', import.meta.url), { type: 'module' })
const examples = ['Hi! Who are you?', 'What is photosynthesis?', 'Give me three tips for studying.', 'Write a short poem about the ocean.']

const num = n => Math.round(n).toLocaleString('en-US')
const mb = n => num(n / 1e6)
const about = n => { const p = 10 ** Math.max(0, String(n).length - 2); return num(Math.round(n / p) * p) }
const title = id => `${byId(id).model}, ${byId(id).weights}`
const typing = () => matchMedia('(pointer: fine)').matches    // focus would open a phone's keyboard

export default function Chat() {
  const [chat] = useState(() => createChat({ workers }))
  const s = useSyncExternalStore(chat.subscribe, chat.get, chat.get)
  const box = useRef(null), follow = useRef(true), was = useRef(s.phase)
  const [text, setText] = useState('')
  const { phase, turns, busy } = s

  useEffect(() => {
    chat.mount({ wanted: new URLSearchParams(location.search).get('model'), small: matchMedia('(max-width: 720px) and (pointer: coarse)').matches })
    return chat.unload
  }, [])

  useEffect(() => {
    const scrolled = () => { follow.current = innerHeight + scrollY > document.documentElement.scrollHeight - 80 }
    const esc = ev => { if (ev.key === 'Escape') chat.stop() }
    addEventListener('scroll', scrolled, { passive: true })
    addEventListener('keydown', esc)
    return () => { removeEventListener('scroll', scrolled); removeEventListener('keydown', esc) }
  }, [])

  // stay at the end while a reply grows, unless somebody scrolled up to read
  useLayoutEffect(() => {
    if (phase === 'live' && turns.length && follow.current) scrollTo(0, document.documentElement.scrollHeight)
  }, [turns, busy, phase])

  useEffect(() => {
    if (phase === 'live' && !busy && typing() && (was.current !== 'live' || !document.activeElement?.closest('.settings, .memory'))) box.current?.focus({ preventScroll: true })
    // after an unload the list of models comes in below the conversation
    if (phase === 'idle' && was.current === 'live') document.getElementById('pick')?.focus()
    was.current = phase
  }, [phase, busy])

  // a message that doesn't fit stays in the box, until `anyway` sends it without its middle
  async function send(q, anyway) {
    if (busy || !q.trim() || (!anyway && await chat.tooLong(q))) return
    follow.current = true
    setText('')
    chat.send(q)
  }

  const at = lineAt(turns), names = new Set(turns.map(t => t.by)).size > 1
  const line = <p className="line"><span>{phase !== 'live' ? 'The model was unloaded. The next one can’t see anything above this line.'
    : s.forgot ? 'The conversation got too long, so the model forgot everything above this line.'
    : 'The model can’t see anything above this line.'}</span></p>

  return (
    <div className="chat">
      <div className="sheet">
        <div className="doc">
          <h1>Chat with Mnemonic</h1>
          {phase !== 'live' && !turns.length && (
            <p className="lead">
              The model runs on your own computer, inside this page. Nothing you type is sent anywhere. It has to download
              first, once, and nothing downloads until you press the button. After that your browser keeps the file.
            </p>
          )}
          {phase === 'live' && !turns.length && <Empty ask={send} />}
        </div>
        {turns.length > 0 && (
          <div className="talk">
            {turns.map((t, i) => (
              <Fragment key={t.id}>
                {i === at && line}
                <Turn t={t} name={names} back={text ? null : setText} />
              </Fragment>
            ))}
            {at === turns.length && line}
          </div>
        )}
        {phase !== 'live' && (
          <div className="doc below">
            {phase === 'idle' ? <Pick chat={chat} s={s} /> : <Loading s={s} cancel={chat.cancel} />}
            {!turns.length && <Expect />}
          </div>
        )}
      </div>
      {phase === 'live' && (
        <div className="strip">
          <form className="ask" onSubmit={ev => { ev.preventDefault(); busy ? chat.stop() : send(text) }}>
            {s.long && s.long.text === text.trim() && <TooLong {...s.long} send={() => send(text, true)} />}
            <div className="sheet row">
              <label className="who" htmlFor="say">You</label>
              <div className="words">
                <textarea
                  id="say" ref={box} rows={2} value={text} placeholder="Write a message" aria-describedby="keys"
                  onChange={ev => setText(ev.target.value)}
                  // while a reply is being written enter does nothing, so what's typed stays
                  onKeyDown={ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing) { ev.preventDefault(); send(text) } }}
                />
                <button className={busy ? 'btn stop' : 'btn'} disabled={!busy && !text.trim()}>{busy ? 'Stop' : 'Send'}</button>
              </div>
              <p className="aside" id="keys">Enter sends, Shift+Enter makes a new line, Escape stops the reply.</p>
            </div>
          </form>
          <Below chat={chat} s={s} />
        </div>
      )}
      <p className="vh" role="status">{spoken(s)}</p>
    </div>
  )
}

// what a screen reader hears: how things stand, not every token
function spoken({ phase, load, busy, turns, forgot }) {
  if (phase === 'loading') return load.got === load.total ? 'Starting the model' : load.cached ? 'Loading the model' : 'Downloading the model'
  const t = turns.at(-1)
  if (phase !== 'live') return ''
  if (!t) return 'The model is ready'
  if (busy) return (t.state === 'writing' ? 'Writing' : 'Reading your message') + (forgot ? '. The conversation got too long, so the model forgot the oldest messages' : '')
  return t.state === 'unread' ? 'Stopped, your message was not read' : `Reply finished, ${t.n} tokens`
}

const TooLong = ({ tokens, room, lost, send }) => (
  <div className="sheet row toolong" role="alert">
    <p>
      That’s about {about(tokens)} tokens, and this model can read {num(room)} at a time. You can shorten it, or{' '}
      <button type="button" className="link" onClick={send}>send it without the middle</button>, which leaves out {num(lost)} characters.
    </p>
  </div>
)

const Empty = ({ ask }) => (
  <>
    <p>Ask it something, or start with one of these.</p>
    <ul className="examples">{examples.map(e => <li key={e}><button type="button" className="link" onClick={() => ask(e)}>{e}</button></li>)}</ul>
    <p className="muted small-print">
      It’s a small model, so check anything that matters. Leaving or closing this page ends the conversation. The
      downloaded file stays.
    </p>
  </>
)

// ---- before a model runs

function Pick({ chat, s }) {
  const m = byId(s.pick), here = s.kept.includes(m.id), again = s.turns.length > 0
  // the button stays in sight above the table, and says what the table picks
  const go = s.able ? (
    <p className="go">
      <button type="button" className="btn" onClick={chat.start}>
        {here ? `Start the ${m.model}` : s.error?.code === 'download' ? `Try the ${m.model} again (${mb(m.bytes)} MB)` : `Download the ${m.model} and start (${mb(m.bytes)} MB)`}
      </button>
      {here && <button type="button" className="link" onClick={chat.forgetFile}>Delete the downloaded file</button>}
      {again && <button type="button" className="link" onClick={chat.clear}>Clear the conversation</button>}
    </p>
  ) : <Unable />
  return (
    <div className="choose">
      {s.error && <Problem error={s.error} />}
      {!again && go}
      <h2 id="pick" tabIndex={-1}>{again ? 'Pick a model to continue' : 'Or pick another'}</h2>
      {again && go}
      <p>
        Each comes in two versions. The smaller one keeps its weights in 4 bits instead of 8, so it’s a quicker download
        and its answers are slightly worse.
      </p>
      <div className="wide">
        <table className="pick">
          <colgroup><col className="name" /><col /><col className="file" /><col className="file" /></colgroup>
          <thead className="vh"><tr><th>Model</th><th>What it’s like</th><th>Better</th><th>Smaller</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                <td className="about">{r.about}</td>
                {r.files.map(f => (
                  <td key={f.id} className="file">
                    <label>
                      <input type="radio" name="model" checked={f.id === s.pick} onChange={() => chat.pick(f.id)} />
                      <span className="vh">{f.model}, </span>
                      <span>{f.weights === 'int8' ? 'Better' : 'Smaller'}, <b>{mb(f.bytes)} MB</b></span>
                      <span className="more">{f.weights}, {f.memoryMB} MB of memory{s.kept.includes(f.id) && <><br />Already on this computer</>}</span>
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const Unable = () => (
  <div className="problem">
    <p>
      This browser can’t run the engine. It needs Chrome or Edge 91, Firefox 114 or Safari 16.4, or a newer version of
      one of them.
    </p>
    <p>Ollama works without a browser. This runs the 755M there, an 803 MB download: <code>ollama run supergoatscriptguy/mnemonic</code></p>
  </div>
)

function Problem({ error: { code, id } }) {
  const m = byId(id)
  if (code === 'isolation' || code === 'simd') return <Unable />
  return (
    <p className="problem" role="alert">
      {code === 'download' ? 'The download was interrupted, so it has to start over.'
        : code === 'memory' ? `There wasn’t enough memory. The ${m.model} needs about ${m.memoryMB} MB in ${m.weights}. Closing other tabs can help, and so can a smaller model.`
        : code === 'model' ? 'The file that arrived isn’t one the engine can read. Delete it if it was kept, and try again.'
        : 'Something went wrong in the engine and the model had to stop. You can start it again, but it has forgotten the conversation.'}
    </p>
  )
}

function Loading({ s: { load, turns }, cancel }) {
  const { id, got, total, cached, rate, left, quiet } = load
  const time = left > 90 ? `${num(left / 60)} minutes` : left > 1.5 ? `${num(left)} seconds` : '1 second'
  return (
    <>
      <h2>{cached ? 'Loading' : 'Downloading'} the {byId(id).model} in {byId(id).weights}</h2>
      <div className="bar" role="progressbar" aria-label="Loading the model" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor((100 * got) / total)}>
        <div style={{ width: `${(100 * got) / total}%` }} />
      </div>
      <p className="numbers">
        {got === total ? 'Starting the engine.'
          : `${mb(got)} of ${mb(total)} MB` + (cached ? ', from your browser’s copy'
            : rate > 1e5 ? `, ${rate < 1e7 ? (rate / 1e6).toFixed(1) : mb(rate)} MB a second, about ${time} left`
            : quiet ? (got ? ', nothing is arriving right now' : ', nothing has arrived yet') + '. You can wait, or cancel and try again.' : '')}
      </p>
      <p><button type="button" className="link" onClick={cancel}>Cancel</button></p>
      {turns.length > 0 && <p className="muted">It won’t know anything about the conversation above.</p>}
    </>
  )
}

const Expect = () => (
  <>
    <h2>What to expect</h2>
    <p>
      This is a small model, many times smaller than the ones you probably know. It’s good for small talk, short
      explanations, lists, a poem, a few lines of code. It gets facts and dates wrong and sounds just as sure of itself,
      and it can’t do arithmetic. It does better with one question at a time than in a long conversation. It only knows
      English, it can’t look anything up, and nothing filters what it says.
    </p>
    <p>
      When I checked 589 replies of the 755M, a bit under half held up. I haven’t counted for the smaller ones.
    </p>
    <p>
      What runs in this page is a WebAssembly engine, described in <a href="/chapters/browser-engine">The browser
      engine</a>. For Ollama and the command line, see <a href="/models">the models</a>.
    </p>
  </>
)

// ---- the conversation

const Turn = memo(function Turn({ t, name, back }) {
  const lost = t.cut && t.cut.to - t.cut.from
  return (
    <article className={t.known ? 'turn' : 'turn gone'}>
      <div className="row said">
        <b className="who">You</b>
        <Said t={t} lost={lost} />
        {lost > 0 && <p className="aside">This model reads at most {num((byId(t.by).ctx >> 1) - 1)} tokens at a time, so {num(lost)} characters in the middle were left out.</p>}
      </div>
      <div className="row">
        <b className="who">{(t.reply || t.state === 'reading') && 'Mnemonic'}</b>
        <div className="words">
          {t.reply && <Reply text={t.reply} />}
          {t.state === 'reading' && (
            <p className="late muted">
              {t.again ? 'Reading your message and what’s left of the conversation' : 'Reading your message'}
              {t.read && `, ${num(t.read[0])} of ${num(t.read[1])} tokens`}
            </p>
          )}
          {t.state === 'unread' && (
            <p className="muted">
              You stopped this before the model had read it, so it isn’t part of the conversation.{' '}
              {back && <button type="button" className="link" onClick={() => back(t.text)}>Put it back in the box</button>}
            </p>
          )}
          {t.state === 'done' && !t.reply.trim() && <p className="muted">The model ended its reply without writing anything.</p>}
        </div>
        <p className="aside">
          {name && <>{title(t.by)}<br /></>}
          {t.state === 'writing' ? t.n > 4 && `${num(t.rate)} tokens a second`
            : t.n > 0 && `${num(t.n)} token${t.n === 1 ? '' : 's'}${t.rate ? `, ${num(t.rate)} a second` : ''}`}
          {ends[t.state] && <><br />{ends[t.state]}</>}
        </p>
      </div>
    </article>
  )
})

const ends = {
  stopped: 'Stopped',
  max: 'Cut off at the longest reply allowed, which you can change in the settings',
  context: 'Cut off because the model’s context is full',
  closed: 'Cut off when the model was unloaded',
}

// a pasted page would push everything else away, so it starts folded
function Said({ t: { text, cut }, lost }) {
  const long = text.length > 1200, [open, setOpen] = useState(false)
  return (
    <div className="words">
      <div className={long && !open ? 'text fold' : 'text'}>
        {cut ? <>{text.slice(0, cut.from)}<span className="hole">{num(lost)} characters left out</span>{text.slice(cut.to)}</> : text}
      </div>
      {long && <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show the whole message'}</button>}
    </div>
  )
}

// ---- under the message box

function Below({ chat, s }) {
  const [open, setOpen] = useState(false)
  const set = chat.settings(), { live, busy, turns, used } = s
  return (
    <div className={open ? 'under open' : 'under'}>
      <div className="sheet">
        <fieldset className="memory">
          <legend className="vh">What the model gets to see</legend>
          <label><input type="radio" name="memory" checked={!set.remember} onChange={() => chat.set('remember', false)} /> Each message on its own</label>
          <label><input type="radio" name="memory" checked={set.remember} onChange={() => chat.set('remember', true)} /> Remember the conversation</label>
          <span className="muted">Small models usually do better one message at a time.</span>
        </fieldset>
        <p className="status">
          <span>
            {title(live.id)}, {live.threads} thread{live.threads === 1 ? '' : 's'}{busy && set.threads !== live.threads && ` (${set.threads} after this reply)`}, {mb(live.memory)} MB of memory
            {used > 0 && `, ${num(used)} of ${num(live.ctx)} tokens of context used`}
          </span>
          <button type="button" className="link" onClick={chat.clear} disabled={!turns.length}>New chat</button>
          <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>Settings</button>
          <button type="button" className="link" onClick={chat.unload}>Unload or switch model</button>
        </p>
        {open && <Settings chat={chat} set={set} changed={Object.keys(limits).some(k => k in s.mine)} />}
      </div>
    </div>
  )
}

function Settings({ chat, set, changed }) {
  const slider = (key, label, step, show, about) => {
    const [min, max] = limits[key]
    return (
      <label className="slider">
        <span>{label}</span>
        <output>{show}</output>
        <input type="range" min={min} max={key === 'threads' ? cores() : max} step={step} value={set[key]} onChange={ev => chat.set(key, +ev.target.value)} />
        <span className="muted">{about}</span>
      </label>
    )
  }
  return (
    <div className="settings">
      {slider('temp', 'Temperature', 0.05, set.temp.toFixed(2), '0 always takes the likeliest token, higher is more varied')}
      {slider('topp', 'Top-p', 0.05, set.topp.toFixed(2), 'Leaves out the unlikeliest tokens')}
      {slider('rep', 'Repetition penalty', 0.01, set.rep.toFixed(2), `Looks at the last ${set.window} tokens of the reply, 1 is off`)}
      {slider('max', 'Longest reply', 50, `${num(set.max)} tokens`, 'A token is a word or a piece of one')}
      {slider('threads', 'Threads', 1, `${set.threads} of ${cores()}`, 'More isn’t always faster')}
      {changed && <p><button type="button" className="link" onClick={chat.reset}>Back to the defaults</button></p>}
    </div>
  )
}
