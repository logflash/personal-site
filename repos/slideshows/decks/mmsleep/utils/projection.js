export const qmul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]
export const qrot = (q, v) => {
  const p = qmul(qmul(q, [0, ...v]), [q[0], -q[1], -q[2], -q[3]])
  return [p[1], p[2], p[3]]
}
export function slerp(a, b, t) {
  let d = a.reduce((s, v, i) => s + v * b[i], 0)
  if (d < 0) {
    b = b.map((v) => -v)
    d = -d
  }
  if (d > 0.9995) return a.map((v, i) => v + (b[i] - v) * t)
  const th = Math.acos(d),
    sn = Math.sin(th)
  return a.map((v, i) => (Math.sin((1 - t) * th) * v + Math.sin(t * th) * b[i]) / sn)
}
export function fromRows(X, Y, Z) {
  // rotation whose rows are the camera axes (in world coords) -> quaternion
  const [m00, m01, m02] = X,
    [m10, m11, m12] = Y,
    [m20, m21, m22] = Z
  const w = Math.sqrt(Math.max(0, 1 + m00 + m11 + m22)) / 2
  return [w, (m21 - m12) / (4 * w), (m02 - m20) / (4 * w), (m10 - m01) / (4 * w)]
}
