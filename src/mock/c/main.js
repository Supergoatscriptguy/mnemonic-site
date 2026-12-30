// paints the scenes on canvases, so they can move. without this the same scenes stand there as svg
import { hero, view } from './hero.mjs'
import { section } from './breaks.mjs'
import { toCanvas } from './scene.mjs'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches
const sheet = (w, h, k) => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); return x }

function canvas(el) {
  const c = document.createElement('canvas')
  c.setAttribute('aria-hidden', 'true')
  el.append(c)
  return c
}
const scale = () => Math.min(2, devicePixelRatio || 1)

// ---- the opening. the floor and the name are painted once for each camera, the cells being read go in between
function opening(el) {
  const c = canvas(el), ctx = c.getContext('2d'), hot = new Map()
  let w, h, k, low, name, lit, see, yaw = 0, pitch = 0, toYaw = 0, toPitch = 0, seen = true, last = 0, head = null, wait = 0.8, rough = false

  const paint = fast => {
    const s = hero(w, h, { yaw, pitch, fast })
    see = s.see
    for (const x of [low, name]) x.clearRect(0, 0, w, h)
    toCanvas(low, s.ground, see); toCanvas(name, s.stand, see)
  }
  const size = () => {
    if (w === el.clientWidth && h === el.clientHeight && k === scale()) return
    w = el.clientWidth; h = el.clientHeight; k = scale(); c.width = w * k; c.height = h * k
    low = sheet(w, h, k); name = sheet(w, h, k); lit = sheet(w, h, k)
    paint(); show(performance.now())
  }
  const show = t => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(low.canvas, 0, 0)
    for (const [key, at] of hot) if (t - at > 2600) hot.delete(key)
    if (hot.size) {
      // a hot cell is hidden by what stands up to four rows in front of it, a little to the left
      const near = new Set()
      for (const key of hot.keys()) { const [i, j] = key.split(',').map(Number); for (let b = 0; b <= 4; b++) for (let a = -3; a <= 1; a++) near.add((i + a) + ',' + (j - b)) }
      const now = (i, j) => hot.has(i + ',' + j)
      lit.clearRect(0, 0, w, h)
      toCanvas(lit, hero(w, h, { yaw, pitch, only: now, cover: (i, j) => !now(i, j) && near.has(i + ',' + j), heat: (i, j) => { const a = Math.max(0, t - hot.get(i + ',' + j)) / 1000; return [Math.exp(-a / 0.16), Math.exp(-a / 0.8)] } }).ops, see)
      ctx.drawImage(lit.canvas, 0, 0)
    }
    ctx.drawImage(name.canvas, 0, 0)
  }
  // something reads a few bytes in a row, then rests, then reads somewhere else
  const read = dt => {
    if (!head) { if ((wait -= dt) > 0) return; const j = 1 + Math.floor(Math.random() ** 1.5 * 20); head = { i: Math.floor(-14 + Math.random() * 34), j, left: 16 + Math.random() * 24, part: 0 } }
    for (head.part += dt * 34; head.part > 1; head.part--) { hot.set(head.i++ + ',' + head.j, last); if (--head.left < 0) { head = null; wait = 0.5; return } }
  }
  const step = t => {
    if (!seen || document.hidden) { last = 0; return }
    requestAnimationFrame(step)
    if (t - last < 30) return
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0
    last = t
    read(dt)
    const a = toYaw - yaw, b = toPitch - pitch
    if (Math.abs(a) + Math.abs(b) > 0.0015) { yaw += a * 0.16; pitch += b * 0.16; paint(true); rough = true }
    else if (rough) { paint(); rough = false }
    show(t)
  }
  size()
  addEventListener('resize', size)
  if (still) return
  if (mouse) el.parentElement.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    toYaw = (x / w - 0.5) * 0.24; toPitch = (y / h - 0.5) * -0.07
    if (y > h) return
    // from the pointer back down to the floor
    const v = view(w), A = v.yaw + yaw, P = v.pitch + pitch, sp = Math.sin(P), cp = Math.cos(P), dy = -v.at[1], q = (v.cy - y) / v.f
    const d = ((v.dist - dy * sp) * sp / cp - dy * cp) / (sp / cp - q), b = (d - v.dist + dy * sp) / cp, a = ((x - v.cx) / v.f) * d
    if (d > 0) hot.set(Math.floor(v.at[0] + a * Math.cos(A) + b * Math.sin(A)) + ',' + Math.floor(v.at[2] - a * Math.sin(A) + b * Math.cos(A)), performance.now())
  })
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && (!was || !last)) requestAnimationFrame(step) }).observe(el)
}

// ---- the breaks. the camera walks past the digits as the page goes by
const page = new TextEncoder().encode([...document.querySelectorAll('[data-at]')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(''))
function pass(el) {
  const c = canvas(el), ctx = c.getContext('2d'), addr = +el.dataset.addr
  let near = false, was = NaN
  const draw = force => {
    const w = el.clientWidth, h = el.clientHeight, k = scale(), r = el.getBoundingClientRect()
    const yaw = still || !near ? 0 : Math.max(-1, Math.min(1, (r.top + h / 2) / innerHeight - 0.5)) * -0.42
    if (!force && Math.abs(yaw - was) < 0.002) return
    was = yaw
    if (c.width !== w * k || c.height !== h * k) { c.width = w * k; c.height = h * k }
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, w, h)
    const s = section(w, h, { addr, text: page, yaw })
    toCanvas(ctx, s.ops, s.see)
  }
  draw(true)
  addEventListener('resize', () => draw(true))
  new IntersectionObserver(([e]) => { near = e.isIntersecting }, { rootMargin: '60px' }).observe(el)
  return () => near && draw()
}

// ---- where the reader is: the address of the paragraph at reading height lights up
const lines = [...document.querySelectorAll('[data-at]')]
let rip = null
const follow = () => {
  const y = innerHeight * 0.42
  let at = null
  for (const l of lines) { if (l.getBoundingClientRect().top > y) break; at = l }
  if (at !== rip) { rip?.classList.remove('rip'); at?.classList.add('rip'); rip = at }
}

const start = () => {
  opening(document.getElementById('hero'))
  const all = [...document.querySelectorAll('.break')].map(pass)
  document.documentElement.classList.add('drawn')
  let due = false
  const go = () => { due = false; follow(); if (!still) for (const f of all) f() }
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(go) } }, { passive: true })
  go()
}
start()

// ---- the chat. the reply lights up once at the speed it was written, and a token shows its number
const reply = document.getElementById('reply')
if (reply && !still) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); reply.classList.add('play') } }, { threshold: 0.5 }).observe(reply)
for (const turn of document.querySelectorAll('.turn')) {
  const a = [...turn.querySelectorAll('.words span')], b = [...turn.querySelectorAll('.ids i')]
  const on = (e, v) => { const n = Math.max(a.indexOf(e.target), b.indexOf(e.target)); if (n >= 0) { a[n].classList.toggle('on', v); b[n].classList.toggle('on', v) } }
  turn.addEventListener('pointerover', e => on(e, true))
  turn.addEventListener('pointerout', e => on(e, false))
}

// the button says what is picked
document.querySelector('.pick')?.addEventListener('change', e => {
  const name = e.target.closest('.card').querySelector('legend').textContent, size = e.target.parentElement.querySelector('b').textContent
  document.getElementById('start').textContent = `Download the ${name} and start (${size})`
})
