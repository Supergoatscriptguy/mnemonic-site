// the opening, once there's a script: Step runs the next instruction, a pane's title brings it
// to the front, the camera follows the pointer a little, and light runs between what's lit
import { after, char, first, hex, steps } from './steps.js'

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)]
const open = $('.open'), worlds = $$('.world'), wires = $('.wires'), say = $('#say')
const rows = $$('.code li'), regs = $$('.regs .r'), slots = $$('.stk li'), bytes = $$('.byte'), cells = $$('.floor .cell')
const still = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 1099px)')
let at = first

function value(el, v) {
  const z = /^0*(?=.)/.exec(v)[0]
  el.firstChild.textContent = z
  el.lastChild.textContent = v.slice(z.length)
}

function draw(n) {
  at = n
  const now = after(n), s = steps[n]
  rows.forEach((r, i) => { r.classList.toggle('lit', i === n); r.classList.toggle('now', i === n) })
  now.reg.forEach((r, i) => { regs[i].classList.toggle('lit', r.lit); value($('dd', regs[i]), r.value) })
  now.stack.forEach((r, i) => { slots[i].classList.toggle('lit', r.lit); value($('.v', slots[i]), r.value); $('.rsp', slots[i]).textContent = r.top ? 'rsp' : '' })
  now.mem.forEach((m, i) => {
    cells[i].classList.toggle('lit', m.lit)
    $('.hx', cells[i]).textContent = hex(m.value)
    $('small', cells[i]).textContent = char(m.value)
    bytes[i]?.classList.toggle('lit', m.lit)
  })
  say.firstElementChild.textContent = `${s.op} ${s.args}`
  say.lastElementChild.textContent = s.say
  $('#step').textContent = n === steps.length - 1 ? 'Run it again' : 'Step'
  wire(true)
}

// where a thing is on the screen after all the turning, as a point in the drawing
function spot(el, fx, fy) {
  const r = el.getBoundingClientRect(), o = open.getBoundingClientRect()
  return [r.left - o.left + r.width * fx, r.top - o.top + r.height * fy]
}

function wire(fresh) {
  const s = steps[at], path = [phone.matches ? spot(rows[at], 0.012, 0.86) : spot($('.x', rows[at]), 1.04, 0.45)]
  const reg = s.reg && regs.find(r => r.firstElementChild.textContent === s.reg)
  if (reg) path.push(spot(reg, 0.02, 0.6))
  if (s.stack != null) path.push(spot(slots[s.stack], 0.02, 0.6))
  else if (s.mem && !s.wrote && !phone.matches) {
    const m = s.soft ? s.mem[1] - 1 : s.mem[0]
    path.push(m < 8 ? spot($('.t', bytes[m]), 0.86, 0.3) : spot($('.hx', cells[m]), 0.5, 0.1))
  }
  const d = path.length > 1 ? path.slice(1).map((p, i) => [path[i], p]) : []
  wires.innerHTML = d.map((p, i) => `<path pathLength="1" style="--k:${i}" d="M${p.map(q => q.map(Math.round).join(' ')).join('L')}"/>` + p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="3.5" style="--k:${i}"/>`).join('')).join('')
  wires.classList.toggle('fresh', !!fresh && !still.matches)
}

$('#step').addEventListener('click', () => draw((at + 1) % steps.length))
$('#again').addEventListener('click', () => draw(0))

// a title brings its pane to the front, flat. the same title, or escape, puts it back
function front(pane) {
  $$('.pane').forEach(p => {
    const on = p === pane && !p.classList.contains('flat')
    p.classList.toggle('flat', on)
    $('button', p).setAttribute('aria-pressed', on)
  })
  worlds[0].classList.toggle('busy', !!$('.pane.flat'))
  const t0 = performance.now(), keep = t => { wire(); if (t - t0 < 520) requestAnimationFrame(keep) }
  requestAnimationFrame(keep)
}
$$('.pane').forEach(p => p.addEventListener('click', () => front(p)))
addEventListener('keydown', e => { if (e.key === 'Escape') front(null) })

// a few degrees of camera, for a mouse and for people who don't mind motion
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let want = [0, 0], is = [0, 0], frame = 0
  const move = () => {
    is = is.map((v, i) => v + (want[i] - v) * 0.09)
    worlds.forEach(w => { w.style.setProperty('--turn', is[0].toFixed(2)); w.style.setProperty('--tilt', is[1].toFixed(2)) })
    wire()
    frame = Math.abs(want[0] - is[0]) + Math.abs(want[1] - is[1]) > 0.02 ? requestAnimationFrame(move) : 0
  }
  const go = w => { if (still.matches) return; want = w; frame ||= requestAnimationFrame(move) }
  open.addEventListener('pointermove', e => go([(e.clientX / innerWidth - 0.5) * 5, (e.clientY / innerHeight - 0.5) * -3]))
  open.addEventListener('pointerleave', () => go([0, 0]))
}

addEventListener('resize', () => wire())
document.fonts.ready.then(() => wire(true))
wire(true)
