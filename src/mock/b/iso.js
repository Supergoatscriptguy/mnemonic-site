// solid blocks as svg, drawn while the site builds. a runs along a row of bytes, b towards
// the reader from row to row, z up. `turn` is how far the scene is turned away from us (at 0
// a row runs straight across, like the slabs of the interface) and `tilt` how far we look down.
// one light, from the back left: tops are bright, the short ends lit, the long fronts dark,
// and shadows fall along `cast`
const n = v => +v.toFixed(1)

export function camera({ u = 40, turn, tilt, cast = [0.55, 0.42] }) {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  const [ct, st] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)]
  const box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }
  const at = (a, b, z = 0) => {
    const p = [(a * c + b * s) * u, ((b * c - a * s) * st - z * ct) * u]
    box.x0 = Math.min(box.x0, p[0]); box.x1 = Math.max(box.x1, p[0])
    box.y0 = Math.min(box.y0, p[1]); box.y1 = Math.max(box.y1, p[1])
    return p
  }
  // steps from point to point, since blocks of one size then have the same text and pack well
  const line = (...pts) => {
    const xy = pts.map(p => at(...p))
    return 'M' + xy[0].map(n).join(' ') + 'l' + xy.slice(1).map((p, i) => n(p[0] - xy[i][0]) + ' ' + n(p[1] - xy[i][1])).join(' ')
  }
  const poly = (...pts) => line(...pts) + 'z'
  // text lying on a face: its x runs along the row, its y down the face
  const lay = { top: [c, -s * st, s, c * st], front: [c, -s * st, 0, ct], end: [s, c * st, 0, ct] }
  return {
    u, at, poly, line, cast, box,
    top: (a, b, z, w, d) => poly([a, b, z], [a + w, b, z], [a + w, b + d, z], [a, b + d, z]),
    front: (a, b, z, w, h) => poly([a, b, z + h], [a + w, b, z + h], [a + w, b, z], [a, b, z]),
    end: (a, b, z, d, h) => poly([a, b, z + h], [a, b + d, z + h], [a, b + d, z], [a, b, z]),
    // the edge the light catches: along the front of the top and up the near corner
    edge: (a, b, z, w, d) => line([a, b, z], [a, b + d, z], [a + w, b + d, z]),
    shadow: (a, b, w, d, h, z = 0) => {
      const [x, y] = [cast[0] * h, cast[1] * h], [x0, y0] = [cast[0] * z, cast[1] * z]
      return poly([a + x0, b + y0], [a + w + x0, b + y0], [a + w + x, b + y], [a + w + x, b + d + y], [a + x, b + d + y], [a + x0, b + d + y0])
    },
    on: (face, a, b, z = 0) => `matrix(${lay[face].map(v => +v.toFixed(4)).join(' ')} ${at(a, b, z).map(n).join(' ')})`,
    // how something lying at b=0 has to move to lie at b
    slide: (a, b, z = 0) => [(a * c + b * s) * u, ((b * c - a * s) * st - z * ct) * u].map(n),
    view: (l = 0, t = 0, r = 0, b = 0) => [box.x0 - l, box.y0 - t, box.x1 - box.x0 + l + r, box.y1 - box.y0 + t + b].map(Math.round).join(' '),
  }
}
