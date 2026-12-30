// drawings made with the same projector as the big scenes, as svg whose parts css can light and move
import { camera, lying } from './scene.mjs'

const n1 = v => Math.round(v * 10) / 10
const d = pts => 'M' + pts.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'z'

// a model: one slab for each layer, as wide and as deep as the model is wide. all three are drawn to one scale, and a
// layer has about width squared parameters, so the volume of a pile is its number of parameters
export function pile(layers, width, label) {
  const w = 360, h = 400, step = 0.135, thick = 0.075, u = width / 1536 * 4
  const see = camera({ at: [0, 0, 0], dist: 14, yaw: 0.62, pitch: 0.42, f: 800, cx: w / 2 - 6, cy: 306 })
  const a = -u / 2, b = u / 2, out = [], id = 'p' + layers, L = see(a, 0, b)[0], M = see(a, 0, a)[0], R = see(b, 0, a)[0]
  const stops = [0, (M - L) / (R - L) - 0.02, (M - L) / (R - L) + 0.02, 1].map((o, i) => `<stop class="g${i}" offset="${o.toFixed(2)}"/>`).join('')
  for (let i = 0; i < layers; i++) {
    const y0 = i * step, y = y0 + thick, last = i === layers - 1
    out.push(`<g class="slab${last ? ' last' : ''}" style="--i:${i}">` +
      `<path class="under" d="${d([see(a, y0, a), see(b, y0, a), see(b, y0, b), see(a, y0, b)])}"/>` +
      `<path class="f" d="${d([see(a, y0, a), see(b, y0, a), see(b, y, a), see(a, y, a)])}"/>` +
      `<path class="s" d="${d([see(a, y0, a), see(a, y0, b), see(a, y, b), see(a, y, a)])}"/>` +
      `<path class="t"${last ? '' : ` style="--g:url(#${id})"`} d="${d([see(a, y, a), see(b, y, a), see(b, y, b), see(a, y, b)])}"/>` +
      (last ? `<path class="n" d="${lying(see, label, a + u * 0.1, y, -u * 0.13, u * 0.8, 1.25).map(d).join('')}"/>` : '') + '</g>')
  }
  const s = [see(a * 1.06, 0, a * 1.06), see(b * 1.06, 0, a * 1.06), see(b * 1.06, 0, b * 1.06), see(a * 1.06, 0, b * 1.06)]
  return `<svg class="pile" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n1(L)}" x2="${n1(R)}" y1="0" y2="0">${stops}</linearGradient></defs><path class="shade" d="${d(s)}"/>${out.join('')}</svg>`
}

// how big a download is: a cell for every 10 MB. the raised ones are the smaller file
export function cells(big, small) {
  const n = Math.round(big / 10), m = Math.round(small / 10), across = 10, w = 380, h = 196
  const see = camera({ at: [5, 0, 3.7], dist: 20, yaw: 0.5, pitch: 0.66, f: 505, cx: w / 2, cy: h / 2 + 2 })
  const list = Array.from({ length: n }, (_, k) => k).sort((p, q) => Math.floor(q / across) - Math.floor(p / across) || q - p)
  const out = list.map(k => {
    const x = k % across, z = Math.floor(k / across), g = 0.07, y = 0.42, X0 = x + g, X1 = x + 1 - g, Z0 = z + g, Z1 = z + 1 - g
    return `<g class="${k < m ? 'c both' : 'c'}"><path class="s" d="${d([see(X0, 0, Z0), see(X0, 0, Z1), see(X0, y, Z1), see(X0, y, Z0)])}"/><path class="f" d="${d([see(X0, 0, Z0), see(X1, 0, Z0), see(X1, y, Z0), see(X0, y, Z0)])}"/><path class="t" d="${d([see(X0, y, Z0), see(X1, y, Z0), see(X1, y, Z1), see(X0, y, Z1)])}"/></g>`
  })
  const top = Math.floor(see(0, 0.42, Math.ceil(n / across))[1] < see(10, 0.42, Math.floor(n / across))[1] ? see(0, 0.42, Math.ceil(n / across))[1] : see(10, 0.42, Math.floor(n / across))[1]) - 4
  return `<svg class="cells" viewBox="0 ${top} ${w} ${h - top}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${out.join('')}</svg>`
}

// the stack at call WriteFile in hello.asm, high addresses on top
const rows = [
  ['[rsp+40]', 'return address', 'was'],
  ['[rsp+32]', '5th argument, 0', 'arg'],
  ['[rsp+24]', 'room for r9', 'room'],
  ['[rsp+16]', 'room for r8', 'room'],
  ['[rsp+8]', 'room for rdx', 'room'],
  ['[rsp]', 'room for rcx', 'room'],
  ['', 'return address', 'was'],
]
export function callStack(phone) {
  const w = phone ? 350 : 944, h = phone ? 452 : 452
  const see = camera({ at: [4, 3.8, 0], dist: 19, yaw: phone ? 0.3 : 0.42, pitch: 0.2, f: phone ? 505 : 990, cx: phone ? 140 : 226, cy: phone ? 224 : 226 })
  const step = phone ? 1.42 : 0.98, tall = phone ? 1.1 : 0.76, deep = 2.2, gap = phone ? 0.7 : 0.62
  const base = i => (6 - i) * step + (i < 6 ? gap : 0) - (phone ? 1.6 : 0.2)
  const put = (p, dx, dy, cls, t) => `<text class="${cls}" x="${n1(p[0] + dx)}" y="${n1(p[1] + dy)}">${t}</text>`
  let s = ''
  for (let i = 6; i >= 0; i--) {
    const [adr, what, kind] = rows[i], y0 = base(i), y = y0 + tall, p = see
    let g = `<path class="s" d="${d([p(0, y0, 0), p(0, y0, deep), p(0, y, deep), p(0, y, 0)])}"/><path class="f" d="${d([p(0, y0, 0), p(8, y0, 0), p(8, y, 0), p(0, y, 0)])}"/><path class="t" d="${d([p(0, y, 0), p(8, y, 0), p(8, y, deep), p(0, y, deep)])}"/>`
    if (kind === 'room') g = `<path class="b" d="${d([p(0, y0, deep), p(8, y0, deep), p(8, y, deep), p(0, y, deep)])}"/>` + g
    for (let c = 1; c < 8; c++) { const q = [p(c, y0, 0), p(c, y0 + tall * 0.16, 0)]; g += `<path class="tick" d="M${n1(q[0][0])} ${n1(q[0][1])}L${n1(q[1][0])} ${n1(q[1][1])}"/>` }
    // the label lies on the front: 26 px of type are 0.62 of a row
    const K = 26 / (tall * 0.62), a = p(0.35, y0 + tall * 0.29, 0), b = p(7.35, y0 + tall * 0.29, 0), c = p(0.35, y, 0)
    const m = [(b[0] - a[0]) / 7 / K, (b[1] - a[1]) / 7 / K, (a[0] - c[0]) / (tall * 0.71 * K), (a[1] - c[1]) / (tall * 0.71 * K)].map(v => Math.round(v * 1000) / 1000)
    g += `<text class="w" transform="matrix(${m.join(' ')} ${n1(a[0])} ${n1(a[1])})">${what}</text>`
    if (adr) g += put(p(8, y0 + tall * 0.3, 0), phone ? 9 : 16, 2, 'adr', adr)
    s += `<g class="slab ${kind}" style="--i:${i}">${g}</g>`
    if (i === 6) {                                    // rsp itself: an edge of light in the gap
      const yy = y0 + tall + gap / 2 + (step - tall) / 2, q = [p(-0.5, yy, -1), p(phone ? 8.2 : 8.4, yy, -1), p(phone ? 8.2 : 8.4, yy, 0.6), p(-0.5, yy, 0.6)]
      s += `<path class="rsp" d="${d(q)}"/>`
      if (!phone) s += `<path class="lead" d="M${n1(q[1][0] + 8)} ${n1((q[1][1] + q[2][1]) / 2)}H600"/>` + put([612, (q[1][1] + q[2][1]) / 2], 0, 6, 'say on', 'rsp at the call, a multiple of 16')
      else s += put(q[1], 8, 2, 'say on', 'rsp')
    }
  }
  if (!phone) {
    const at = (i, t = 0.45) => see(8, base(i) + tall * t, 0)[1], top = at(1, 0.9), low = at(5, 0.1), x = 588
    s += put([612, at(0)], 0, 4, 'say', 'from the call that entered start')
    s += `<path class="lead" d="M${x - 8} ${n1(top)}H${x}V${n1(low)}H${x - 8}"/>` + put([612, at(1)], 0, 4, 'say code', 'sub rsp, 40')
    s += put([612, (at(2) + at(5)) / 2], 0, -6, 'say', '32 bytes of shadow space, which') + put([612, (at(2) + at(5)) / 2], 0, 16, 'say', 'WriteFile may use as it likes')
    s += put([612, at(6)], 0, 12, 'say', 'the call itself pushes the last row')
  }
  return { svg: `<svg class="${phone ? 'small' : 'big'} call" viewBox="0 0 ${w} ${h}" role="img" aria-label="ALT">${s}</svg>` }
}
