// the camera of the opening, without the perspective: turned 19 degrees, looking down 23.
// the drawings use it, so every box on the site is seen from the same place.
// x goes right, y goes up, z comes toward the reader
const yaw = (19 * Math.PI) / 180, pitch = (23 * Math.PI) / 180
export const X = [Math.cos(yaw), -Math.sin(yaw) * Math.sin(pitch)]
export const Y = [0, -Math.cos(pitch)]
export const Z = [Math.sin(yaw), Math.cos(yaw) * Math.sin(pitch)]

const n = v => +v.toFixed(1)
export const at = (x, y, z) => [n(x * X[0] + z * Z[0]), n(x * X[1] + y * Y[1] + z * Z[1])]
export const shape = (...p) => 'M' + p.map(q => at(...q).join(' ')).join('L') + 'z'

// the three sides of a box one can see
export const box = (x, y, z, w, h, d) => ({
  top: shape([x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]),
  front: shape([x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]),
  side: shape([x, y, z], [x, y, z + d], [x, y + h, z + d], [x, y + h, z]),
})

// puts text on a front face or a top face, starting at that point
const m = (a, b, p) => `matrix(${[...a, ...b].map(v => +v.toFixed(4)).join(' ')} ${at(...p).join(' ')})`
export const onFront = p => m(X, [0, -Y[1]], p)
export const onTop = p => m(X, Z, p)
