import * as T from 'three'
import { HATCH } from './catalog.js'

const palettes = {
  flame: [0xf98136, 0xb33d21, 0xffe2b4],
  leaf: [0x59cb95, 0x208568, 0xf1fff4],
  aqua: [0x54baf5, 0x1775a7, 0xc9f3ff],
  star: [0xb296f7, 0x714abd, 0xf0e6ff],
  volt: [0xf5c13e, 0xa85c22, 0xffebb6],
}
const dark = 0x272237,
  white = 0xfffaf0,
  gold = 0xf9b933
function node(g, x, y, z) {
  const p = new T.Group()
  p.position.set(x, y, z)
  g.add(p)
  return p
}
function surface(g, geo, c, x, y, z) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, roughness: 0.59 }))
  m.position.set(x, y, z)
  g.add(m)
  return m
}
function oval(g, c, x, y, z, w, h = w, d = w, angle = 0) {
  const m = surface(g, new T.SphereGeometry(1, 32, 24), c, x, y, z)
  m.scale.set(w, h, d)
  m.rotation.z = angle
  return m
}
function line(g, c, points, r) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return surface(g, new T.TubeGeometry(path, 20, r, 8, false), c, 0, 0, 0)
}
function badge(g, c, x, y, z, size) {
  const polygon = new T.Shape()
  for (let k = 0; k < 10; k++) {
    const a = (k / 5 + 0.5) * Math.PI,
      r = size * (k % 2 ? 0.51 : 1)
    polygon[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  polygon.closePath()
  return surface(
    g,
    new T.ExtrudeGeometry(polygon, {
      depth: 0.013,
      bevelSegments: 3,
      bevelSize: 0.009,
      bevelThickness: 0.009,
    }),
    c,
    x,
    y,
    z,
  )
}
function shell(kind, exp) {
  const g = new T.Group()
  const [c, d, light] = palettes[kind]
  const body = oval(g, c, 0, 0.58, 0, 0.49, 0.61, 0.49)
  const pos = body.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const ratio = 1 - pos.getY(i) * 0.19
    pos.setX(i, pos.getX(i) * ratio)
    pos.setZ(i, pos.getZ(i) * ratio)
  }
  body.geometry.computeVertexNormals()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    const spot = oval(
      g,
      i % 2 ? light : d,
      Math.sin(a) * 0.478,
      0.415 + Math.cos(a * 5) * 0.066,
      Math.cos(a) * 0.478,
      0.083,
      0.098,
      0.032,
    )
    spot.rotation.y = a
  }
  const band = surface(g, new T.TorusGeometry(0.487, 0.022, 10, 64), light, 0, 0.616, 0)
  band.rotation.x = Math.PI / 2
  badge(g, light, 0, 0.74, 0.441, 0.112)
  oval(g, white, -0.17, 0.971, 0.288, 0.052, 0.085, 0.033, -0.44)
  if (exp >= HATCH * 0.55)
    line(
      g,
      d,
      [
        [0.02, 1.184, 0.02],
        [0.12, 1.14, 0.105],
        [0.04, 1.093, 0.216],
        [0.18, 1.036, 0.224],
        [0.09, 0.947, 0.36],
      ],
      0.018,
    )
  return g
}

// Independent moving groups use local pivots so appendages stay attached during animation.
export function figure(kind, stage, exp) {
  if (stage === 0) return shell(kind, exp)
  const [fur, deep, light] = palettes[kind]
  const fox = kind === 'flame',
    bunny = kind === 'leaf',
    dragon = kind === 'star',
    mouse = kind === 'volt',
    turtle = kind === 'aqua'
  const animal = new T.Group()
  const head = node(animal, 0, 0.83, 0.038)
  const ears = node(head, 0, 0, 0.01)
  const body = node(animal, 0, 0, 0)
  oval(body, fur, 0, 0.367, 0, 0.341, 0.36, 0.282)
  oval(body, light, 0, 0.35, 0.157, 0.26, 0.285, 0.151)
  if (turtle) {
    oval(body, deep, 0, 0.415, -0.18, 0.425, 0.403, 0.23)
    const edge = surface(body, new T.TorusGeometry(0.396, 0.034, 8, 40), 0x66ebc9, 0, 0.406, -0.154)
    edge.scale.x = 1.08
  }
  const tail = node(body, 0, 0.27, -0.17)
  tail.userData.tail = 1
  if (bunny) oval(tail, white, 0, 0.01, -0.14, 0.163)
  else if (!turtle) {
    const base = oval(tail, fur, 0.25, 0.136, -0.154, 0.192, 0.352, 0.142, -0.83)
    base.rotation.y = 0.6
    oval(tail, light, 0.443, 0.332, -0.31, 0.114, 0.16, 0.102, -0.48)
  }
  for (const side of [-1, 1]) {
    oval(body, deep, 0.206 * side, 0.112, 0.153, 0.15, 0.124, 0.175)
    oval(body, light, 0.206 * side, 0.121, 0.24, 0.12, 0.093, 0.103)
    const arm = node(body, side * 0.268, 0.5, 0.014)
    arm.rotation.z = side * 0.47
    oval(arm, fur, 0, -0.1, 0.05, 0.098, 0.179, 0.106)
    oval(arm, light, 0, -0.217, 0.07, 0.071, 0.077, 0.081)
    if (bunny) {
      const ear = node(ears, 0.179 * side, 0.223, -0.04)
      ear.rotation.z = -side * 0.21
      ear.userData.ear = side
      oval(ear, fur, 0, 0.239, 0, 0.124, 0.301, 0.094)
      oval(ear, 0xffb1ae, 0, 0.26, 0.044, 0.071, 0.209, 0.058)
    }
    if (fox) {
      const ear = node(ears, side * 0.29, 0.274, -0.044)
      ear.rotation.z = -side * 0.46
      oval(ear, deep, 0, 0.079, 0, 0.145, 0.235, 0.094)
      oval(ear, 0xffad76, 0, 0.085, 0.056, 0.088, 0.15, 0.058)
    }
    if (mouse) {
      oval(ears, deep, side * 0.346, 0.247, -0.047, 0.197, 0.197, 0.1)
      oval(ears, 0xffbc9b, side * 0.346, 0.247, 0.009, 0.133, 0.133, 0.073)
    }
    if (dragon) {
      const horn = node(ears, side * 0.23, 0.24, -0.046)
      horn.rotation.z = -side * 0.25
      oval(horn, gold, 0, 0.11, 0, 0.088, 0.182, 0.086)
      const wing = node(body, side * 0.22, 0.41, -0.172)
      wing.userData.wing = side
      for (let i = 0; i < 3; i++)
        oval(
          wing,
          i === 0 ? deep : fur,
          side * (0.19 - i * 0.023),
          0.09 - i * 0.106,
          0,
          0.229 - i * 0.025,
          0.066,
          0.093,
          side * (0.41 - i * 0.29),
        )
    }
  }
  oval(head, fur, 0, 0, 0, 0.483, 0.417, 0.397)
  if (fox || turtle) oval(head, light, 0, -0.14, 0.157, 0.442, 0.235, 0.223)
  for (const side of [-1, 1]) {
    const eye = node(head, side * 0.18, 0.035, 0.356)
    eye.rotation.y = side * 0.32
    oval(eye, dark, 0, 0, 0, 0.054, 0.075, 0.037)
    oval(eye, 0xffffff, -0.011, 0.026, 0.033, 0.016)
    oval(head, 0xff948a, 0.289 * side, -0.059, 0.302, 0.064, 0.036, 0.028).rotation.y = side * 0.48
    if (fox || dragon)
      oval(head, deep, side * 0.199, 0.17, 0.324, 0.061, 0.021, 0.016, side * 0.18).rotation.y =
        side * 0.39
  }
  oval(head, dark, 0, -0.031, 0.398, 0.035, 0.023, 0.015)
  line(
    head,
    dark,
    [
      [-0.075, -0.073, 0.389],
      [-0.04, -0.096, 0.39],
      [0, -0.072, 0.395],
      [0.039, -0.096, 0.39],
      [0.075, -0.073, 0.389],
    ],
    0.009,
  )
  if (bunny) {
    oval(head, deep, -0.042, 0.398, 0.133, 0.052, 0.103, 0.042, 0.8)
    oval(head, 0x94df52, 0.067, 0.417, 0.139, 0.053, 0.115, 0.038, -0.92)
  }
  if (turtle) {
    for (let i = 0; i < 3; i++) {
      const b = oval(head, 0x85d8fa, (i - 1) * 0.166, 0.4 + 0.08 * (i % 2), 0.002, 0.067 + i * 0.011)
      b.userData.bubble = 1
    }
  }
  if (dragon || mouse || fox)
    badge(head, mouse ? white : gold, 0, 0.234, 0.323, 0.081).rotation.x = -0.45
  if (stage >= 2) {
    const collar = surface(animal, new T.TorusGeometry(0.315, 0.046, 12, 48), deep, 0, 0.537, 0.027)
    collar.rotation.x = Math.PI / 2
    badge(animal, gold, 0, 0.423, 0.313, 0.08)
  }
  if (stage >= 3) {
    const crown = node(head, 0, bunny ? 0.56 : 0.436, 0.014)
    surface(crown, new T.CylinderGeometry(0.155, 0.135, 0.077, 32), gold, 0, 0, 0)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        x = Math.sin(a) * 0.125,
        z = Math.cos(a) * 0.125
      surface(crown, new T.ConeGeometry(0.074, 0.136, 8), gold, x, 0.092, z)
      oval(crown, 0xffe178, x, 0.159, z, 0.026)
    }
    oval(crown, 0xff7558, 0, 0.028, 0.156, 0.035, 0.041, 0.018)
  }
  return animal
}
