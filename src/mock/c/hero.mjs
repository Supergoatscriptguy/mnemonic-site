// the opening: the name standing on its own eight bytes in hello.exe. the floor is the file, 80 bytes to a row, every
// cell as high as its value. the row behind the name is 80 bytes earlier, the edge in front is the end of the file
import dump from './bytes.json' with { type: 'json' }
import { camera, letter, floor, css, mix, ember, flash, ground } from './scene.mjs'

const raw = atob(dump.data)
export const byte = (i, j) => {
  const c = i + dump.col, n = (dump.row - j) * dump.width + c
  return c < 0 || c >= dump.width || n < 0 || n >= raw.length ? undefined : raw.charCodeAt(n)
}
const name = 'Mnemonic'

// the horizon stays where the css paints its light: 68 px from the top, 109 on a phone
export function view(w) {
  const phone = w < 720, f = phone ? (540 * w) / 390 : 1290 * Math.min(1.18, w / 1440), pitch = phone ? 0.22 : 0.205
  return phone
    ? { at: [4.1, 0.6, 0.4], dist: 12.6, yaw: 0.4, pitch, f, cx: w * 0.525, cy: 109 + f * Math.tan(pitch) }
    : { at: [4.2, 0.6, 0.4], dist: 10.6, yaw: 0.5, pitch, f, cx: w * 0.45, cy: 68 + f * Math.tan(pitch) }
}

export function hero(w, h, { yaw = 0, pitch = 0, heat, only, cover, lite = false, fast = false } = {}) {
  const v = view(w), see = camera({ ...v, yaw: v.yaw + yaw, pitch: v.pitch + pitch })
  see.f = v.f
  const lamp = (x, z) => { const d = Math.hypot(Math.max(0, -x, x - 8), (z - 0.4) * 0.8); return Math.exp(-d * d / 2.2) }
  const set = { w, h, byte: only ? (i, j) => (only(i, j) || cover(i, j) ? byte(i, j) : undefined) : byte, cover, heat, lamp, lite, x0: -28, x1: lite ? 34 : 51, words: lite ? 58 : (fast ? 1.5 : 1) * (w < 720 ? 18 : w < 1300 ? 24 : 31) }
  if (only) return { see, ops: floor(see, { ...set, z0: -7, z1: 44 }) }
  const stand = []
  for (let i = 7; i >= 0; i--) stand.push(...letter(see, name[i], i + 0.03, 0.05 + (byte(i, 0) / 255) * 0.62, 0.64, {
    size: 0.94, depth: 1.25, steps: lite ? 3 : fast ? 12 : 22, face: [[0, '#ffffff'], [0.4, '#eef7ff'], [1, '#bcdcf6']],
    // white in front, amber behind it, then nothing: how the two-layer tubes of old radar screens faded
    trail: (t, [nx, ny]) => {
      const c = t < 0.1 ? mix(flash, ember, 0.3 + t * 6) : mix(ember, [150, 40, 6], Math.min(1, (t - 0.1) / 0.45))
      return css(mix([34, 18, 10], c, (1 - t) ** 1.9 * (0.55 + 0.3 * Math.abs(nx) + (ny > 0 ? 0.15 : 0))))
    },
  }))
  const back = floor(see, { ...set, z0: 0, z1: lite ? 9 : 44 }), front = floor(see, { ...set, z0: lite ? -4 : -7, z1: -1 })
  return { see, ops: [...back, ...stand, ...front], ground: [...back, ...front], stand }
}
