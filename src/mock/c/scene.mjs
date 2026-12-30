// the 3d on this page. a small projector for things that stand on a floor: it makes a list of flat shapes, far ones
// first, and the list is written out as svg when the site is built or painted on a canvas in the browser.
// units are memory cells: x runs along a row, y is up, z goes away from the reader
import font from './outlines.json' with { type: 'json' }

export const ground = [12, 11, 10]
const ember = [255, 150, 54], flash = [178, 220, 255], haze = [78, 33, 12]
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const add = (a, b, t) => [Math.min(255, a[0] + b[0] * t), Math.min(255, a[1] + b[1] * t), Math.min(255, a[2] + b[2] * t)]
// `rough` rounds colours, so that neighbours in the svg share one path
export const css = (c, rough) => '#' + c.map((v, i) => Math.min(255, Math.round(rough ? ground[i] + Math.round((v - ground[i]) / 5) * 5 : v)).toString(16).padStart(2, '0')).join('')

// a camera that looks at `at` from `dist` cells away, turned by yaw and looking down by pitch
export function camera({ at, dist, yaw, pitch, f, cx, cy }) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const see = (x, y, z) => {
    const dx = x - at[0], dy = y - at[1], dz = z - at[2]
    const a = dx * cs - dz * sn, b = dx * sn + dz * cs
    const d = b * cp - dy * sp + dist
    return [cx + (f * a) / d, cy - (f * (dy * cp + b * sp)) / d, d]
  }
  see.eye = [at[0] - dist * cp * sn, at[1] + dist * sp, at[2] - dist * cp * cs]
  return see
}

const EM = 1 / font.adv            // a glyph is as wide as a cell

// an upright letter. x is its left edge, z its front. behind the front it leaves a trail that runs out like the glow of
// a tube: `trail(t, n)` is the colour t of the way back on a side that faces n
export function letter(see, ch, x, y, z, { size = 1, depth = 0.9, steps = 7, face, trail }) {
  const k = EM * size, out = [], cs = font.glyphs[ch], [ex, ey] = see.eye
  const cut = s => { const q = z + depth * s; return cs.map(c => { const r = []; for (let i = 0; i < c.length; i += 2) r.push(see(x + c[i] * k, y + c[i + 1] * k, q)); return r }) }
  const slices = Array.from({ length: steps + 1 }, (_, i) => cut((i / steps) ** 1.7))
  for (let q = steps; q > 0; q--) {
    const a = slices[q - 1], b = slices[q], sides = []
    cs.forEach((c, n) => {
      const m = c.length / 2
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, x0 = x + c[i * 2] * k, y0 = y + c[i * 2 + 1] * k, x1 = x + c[j * 2] * k, y1 = y + c[j * 2 + 1] * k
        const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1
        if (nx * (ex - x0) + ny * (ey - y0) <= 0) continue          // turned away
        sides.push([a[n][i][2] + a[n][j][2], { pts: [[a[n][i], a[n][j], b[n][j], b[n][i]]], fill: trail((q - 0.5) / steps, [nx / l, ny / l]), seam: true }])
      }
    })
    sides.sort((u, v) => v[0] - u[0])
    for (const u of sides) out.push(u[1])
  }
  const ys = slices[0].flat().map(p => p[1])
  out.push({ pts: slices[0], fill: face, grad: [Math.max(...ys), Math.min(...ys)] })
  return out
}

const hex = v => (v < 16 ? '0' : '') + v.toString(16).toUpperCase()

// the memory. `heat(i, j)` says how freshly a cell was read: [flash, afterglow], both 0 to 1. `lamp(x, z)` is the blue
// light that falls on a place, `fog` the depths where the light at the end of the hall starts to win and has won.
// where `cover(i, j)` is true a cell isn't painted, it only takes away what it hides
export function floor(see, { w, h, byte, x0, x1, z0, z1, heat, lamp, words = 24, tall = 0.62, fog = [15, 52], light = 1, lite = false, cover }) {
  const out = [], [ex] = see.eye, g = 0.055, flat = 0.05
  for (let j = z1; j >= z0; j--) {
    // cells hide each other along the row too, so come towards the eye from both ends
    const cols = []
    for (let i = x0; i <= x1; i++) cols.push(i)
    cols.sort((a, b) => Math.abs(b + 0.5 - ex) - Math.abs(a + 0.5 - ex))
    for (const i of cols) {
      const v = byte(i, j)
      if (v === undefined) continue
      const c = see(i + 0.5, 0, j + 0.5), r = see.f / c[2]
      if (c[2] < 1.6 || c[0] < -r * 1.2 || c[0] > w + r * 1.2 || c[1] < -r || c[1] > h + r) continue
      const v1 = v / 255, top = flat + v1 * tall, [hot, glow] = heat ? heat(i, j) : [0, 0], L = lamp ? lamp(i + 0.5, j + 0.5) : 0
      const f = Math.min(1, Math.max(0, (c[2] - fog[0]) / (fog[1] - fog[0]))) ** 1.35
      const ink = q => css(mix(q, haze, f), lite)
      const face = (k, warm) => ink(add(add(add(ground, [150, 140, 130], k * light), ember, (k * warm * (0.3 + v1) + glow * 0.16) * light), flash, L * k * 1.8 + hot * 0.35))
      const X0 = i + g, X1 = i + 1 - g, Z0 = j + g, Z1 = j + 1 - g
      const side = ex < i ? X0 : X1
      if (cover?.(i, j)) {
        out.push({ pts: [[see(X0, 0, Z0), see(X1, 0, Z0), see(X1, top, Z0), see(X0, top, Z0)], [see(X0, top, Z0), see(X1, top, Z0), see(X1, top, Z1), see(X0, top, Z1)], [see(side, 0, Z0), see(side, 0, Z1), see(side, top, Z1), see(side, top, Z0)]], erase: true })
        continue
      }
      if (v) {
        if (!lite && r > 17) out.push({ pts: [[see(side, 0, Z0), see(side, 0, Z1), see(side, top, Z1), see(side, top, Z0)]], fill: face(0.004, 1) })
        if (r > 14) out.push({ pts: [[see(X0, 0, Z0), see(X1, 0, Z0), see(X1, top, Z0), see(X0, top, Z0)]], fill: face(0.022, 1.6) })
      }
      out.push({ pts: [[see(X0, top, Z0), see(X1, top, Z0), see(X1, top, Z1), see(X0, top, Z1)]], fill: face(v ? 0.06 : 0.024, v ? 0.35 : 0.1) })
      if (v && r > 18) {                                             // the edge that catches the light
        const e = 0.016
        out.push({ pts: [[see(X0, top, Z0), see(X1, top, Z0), see(X1, top - e, Z0), see(X0, top - e, Z0)]], fill: ink(mix(mix(ground, ember, (0.3 + v1 * 0.6) * light), flash, Math.min(1, L * 1.1 + hot))) })
      }
      if (v || r > words) {
        let q = mix(ground, [255, 178, 104], (v ? 0.78 : 0.11) * light)
        q = add(mix(q, flash, Math.min(1, L * (v ? 1.2 : 0.5) + hot)), ember, glow * 0.5)
        const pos = [X0 + 0.13, top, Z0 + 0.13, X1 - X0 - 0.26, 0.98]
        // too far away to read, a stroke of light does it
        if (r < words) { if (!lite) out.push({ pts: [[see(X0 + 0.16, top, Z0 + 0.3), see(X1 - 0.16, top, Z0 + 0.3), see(X1 - 0.16, top, Z0 + 0.62), see(X0 + 0.16, top, Z0 + 0.62)]], fill: ink(mix(ground, q, 0.52)) }) }
        else out.push({ text: hex(v), at: [see(pos[0], top, pos[2]), see(pos[0] + pos[3], top, pos[2]), see(pos[0], top, pos[2] + 0.52)], fill: ink(q), pos })
      }
    }
  }
  return out
}

// hex digits lying on the ground, projected point by point
export function lying(see, text, x, y, z, width, deep = 1.15) {
  const k = width / text.length / font.adv, pts = []
  ;[...text].forEach((ch, n) => { for (const c of font.glyphs[ch]) { const r = []; for (let i = 0; i < c.length; i += 2) r.push(see(x + (n * font.adv + c[i]) * k, y, z + c[i + 1] * k * deep)); pts.push(r) } })
  return pts
}

const n1 = v => Math.round(v * 10) / 10
// relative moves, they are the short ones
const path = (pts, n1) => pts.map(c => {
  let [x, y] = c[0].map(n1), s = 'M' + x + ' ' + y + 'l'
  for (const p of c.slice(1)) { const nx = n1(p[0]), ny = n1(p[1]), a = n1(nx - x), b = n1(ny - y); s += (s.endsWith('l') ? '' : ' ') + a + (b < 0 ? '' : ' ') + b; x = nx; y = ny }
  return s + 'z'
}).join('')

export function toSVG(ops, w, h, { id, face = [] } = {}) {
  let s = '', open = null, run = ''
  const flush = () => { if (run) s += `<path fill="${open}" d="${run}"/>`; run = '' }
  const defs = []
  for (const o of ops) {
    if (o.text) {
      flush()
      const [a, b, c] = o.at, W = 1.4                 // two digits are 1.4 em wide
      const m = [(b[0] - a[0]) / W / 10, (b[1] - a[1]) / W / 10, -(c[0] - a[0]) / 8.2, -(c[1] - a[1]) / 8.2, a[0], a[1]]
      s += `<text fill="${o.fill}" transform="matrix(${m.slice(0, 4).map(v => Math.round(v * 1000) / 1000).join(' ')} ${n1(m[4])} ${n1(m[5])})">${o.text}</text>`
      open = null
    } else if (o.grad) {
      flush(); open = null
      const g = `${id}${defs.length}`
      defs.push(`<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n1(o.grad[0])}" y2="${n1(o.grad[1])}">${o.fill.map(([t, c]) => `<stop offset="${t}" stop-color="${c}"/>`).join('')}</linearGradient>`)
      s += `<path fill="url(#${g})"${o.rim ? ` stroke="${o.rim}" stroke-width=".8"` : ''} d="${path(o.pts, n1)}"/>`
    } else {
      if (o.fill !== open) { flush(); open = o.fill }
      run += path(o.pts, Math.round)
    }
  }
  flush()
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMinYMin slice" aria-hidden="true" font-size="10"><defs>${defs.join('')}</defs>${s}</svg>`
}

export function toCanvas(ctx, ops, see) {
  const trace = pts => { ctx.beginPath(); for (const c of pts) { for (let i = 0; i < c.length; i++) i ? ctx.lineTo(c[i][0], c[i][1]) : ctx.moveTo(c[i][0], c[i][1]); ctx.closePath() } }
  for (const o of ops) {
    if (o.erase) { ctx.globalCompositeOperation = 'destination-out'; for (const c of o.pts) { trace([c]); ctx.fill() } ctx.globalCompositeOperation = 'source-over'; continue }
    if (o.text) { ctx.fillStyle = o.fill; trace(lying(see, o.text, ...o.pos)); ctx.fill(); continue }
    trace(o.pts)
    if (o.grad) { const g = ctx.createLinearGradient(0, o.grad[0], 0, o.grad[1]); for (const [t, c] of o.fill) g.addColorStop(t, c); ctx.fillStyle = g; ctx.fill(); if (o.rim) { ctx.strokeStyle = o.rim; ctx.lineWidth = 0.8; ctx.stroke() } }
    else { ctx.fillStyle = o.fill; ctx.fill(); if (o.seam) { ctx.strokeStyle = o.fill; ctx.lineWidth = 0.7; ctx.stroke() } }
  }
}

export { mix, add, ember, flash, haze }
