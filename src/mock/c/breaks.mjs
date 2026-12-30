// the break between two sections: the next section's address in the page's own text, standing on that text's bytes.
// the row in front of the digits starts with the heading itself
import { camera, letter, floor, css, mix, ember, flash, ground } from './scene.mjs'

const W = 96, COL = 12
// tall in front of a page, slim in front of a section. the digits stay where the page's left edge is while the camera moves
export function view(w, h) {
  const phone = w < 720, wide = phone ? w - 40 : h > 150 ? 500 : 330, left = phone ? 20 : (w - Math.min(w - 48, w < 1248 ? 760 : 1200)) / 2
  return { at: [5.8, 0.72, 1.3], dist: 17, yaw: phone ? 0.26 : 0.34, pitch: 0.16, f: wide * 1.5, cx: left + wide * 0.5, cy: h * 0.53 }
}

export function section(w, h, { addr, text, yaw = 0, lite = false }) {
  const v = view(w, h), see = camera({ ...v, yaw: v.yaw + yaw })
  see.f = v.f
  const byte = (i, j) => { const n = addr - j * W + i; return i < -COL || i >= W - COL || n < 0 || n >= text.length ? undefined : text[n] }
  const size = 1.55, z = 1.3
  const lamp = (x, zz) => { const d = Math.hypot(Math.max(0, -x, x - 12), (zz - 0.5) * 1.6); return 0.8 * Math.exp(-d * d / 1.4) }
  const set = { w, h, byte, lamp, lite, x0: -COL, x1: lite ? 20 : W - COL, fog: [16, 38], tall: 0.42, words: lite ? 40 : w < 720 ? 19 : 26, light: 0.8 }
  const digits = []
  for (let n = 7; n >= 0; n--) digits.push(...letter(see, addr.toString(16).toUpperCase().padStart(8, '0')[n], n * size * 0.94, 0, z, {
    size: size * 0.9, depth: 1, steps: lite ? 1 : 9, face: [[0, '#ffd3a0'], [0.12, '#f0983f'], [0.55, '#a85a20'], [1, '#6a3513']],
    trail: t => css(mix([30, 16, 10], mix(ember, [120, 40, 10], Math.min(1, t * 2)), 0.5 * (1 - t) ** 1.6)),
  }))
  return { see, ops: [...(lite ? [] : floor(see, { ...set, z0: 1, z1: 26 })), ...digits, ...floor(see, { ...set, z0: lite ? 0 : -12, z1: 0 })] }
}
