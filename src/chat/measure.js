// does a message fit? it's asked before anything is sent, and it's the session's own fit() that
// answers, so what the page promises to leave out is what will be left out
import { Session } from './chat-session.js'
import { tokenizer } from '../lib/tokenizer.js'

const MOST = 1 << 18         // bytes the tokenizer gets at once. a longer text is only estimated
let session = null

// -> { tokens, room, lost } for a message that's too long, or null
export async function measure(text, ctx, load = tokenizer) {
  const room = (ctx >> 1) - 1
  if (text.length * 3 <= room) return null         // a token is at least one byte
  const b = new TextEncoder().encode(text)
  if (b.length <= room) return null
  if (!session) {
    const { e, mem } = await load()
    session = new Session(e, mem)
  }
  session.ctx = ctx
  const { cut } = session.fit(text)
  if (!cut) return null
  const part = Math.min(b.length, MOST)
  return { tokens: Math.round((session.encode(b.subarray(0, part)).length * b.length) / part), room, lost: cut.to - cut.from }
}
