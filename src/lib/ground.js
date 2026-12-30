// thin things to draw between the blocks of a drawing: arrows, and the beam from one block to
// the same thing opened up in front of it. cam is a camera from iso.js, points are (a, b, z)

// a line through all the points, with a head at the last one. it lies flat, or stands up
// where it goes up or down
export function arrow(cam, ...pts) {
  const at = p => [p[0], p[1], p[2] ?? 0]
  const [from, to] = pts.slice(-2).map(at)
  const d = to.map((v, i) => v - from[i])
  const long = Math.hypot(...d)
  const s = 7 / cam.u
  const wide = Math.abs(d[2]) > Math.hypot(d[0], d[1]) ? [s * 0.7, 0, 0] : [(-d[1] / long) * s * 0.7, (d[0] / long) * s * 0.7, 0]
  const back = side => to.map((v, i) => v - (d[i] / long) * s + side * wide[i])
  return cam.line(...pts.map(at)) + cam.line(back(1), to, back(-1))
}

// the ground between the front of a block (a, b, w) and the back of a longer row at b2
export const beam = (cam, [a, w], b, [a2, w2], b2) => cam.poly([a, b], [a + w, b], [a2 + w2, b2], [a2, b2])
