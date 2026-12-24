import * as THREE from 'three'
import { HATCH, SPECIES } from './catalog.js'
const sp = (id) => SPECIES[id]
let gradMap = null
function makeGrad() {
  var c = document.createElement('canvas')
  c.width = 4
  c.height = 1
  var x = c.getContext('2d'),
    g = x.createLinearGradient(0, 0, 4, 0)
  g.addColorStop(0, '#526483')
  g.addColorStop(0.42, '#b7c9df')
  g.addColorStop(1, '#ffffff')
  x.fillStyle = g
  x.fillRect(0, 0, 4, 1)
  var t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.minFilter = t.magFilter = THREE.NearestFilter
  return t
}
function toon(c, o) {
  return new THREE.MeshToonMaterial(
    Object.assign({ color: c, gradientMap: gradMap || (gradMap = makeGrad()) }, o || {}),
  )
}
function mesh(geo, c, o) {
  var m = new THREE.Mesh(geo, toon(c, o))
  m.castShadow = true
  return m
}
function outline(m, col, s) {
  var o = m.clone()
  o.material = new THREE.MeshBasicMaterial({ color: col || 0x4a1020, side: THREE.BackSide })
  o.scale.multiplyScalar(s || 1.06)
  m.add(o)
  return m
}
function box(w, h, d, c, o, olc) {
  return outline(mesh(new THREE.BoxGeometry(w, h, d), c, o), olc || 0x4a1020, 1.06)
}
function spike(x, y, z, ry, rz, col, em) {
  var opts = em ? { emissive: em, emissiveIntensity: 0.35 } : {}
  var s = outline(mesh(new THREE.ConeGeometry(0.11, 0.32, 4), col, opts), 0x4a1020, 1.06)
  s.position.set(x, y, z)
  if (ry) s.rotation.z = ry
  if (rz) s.rotation.x = rz
  return s
}
function demonEyes(g, y, z, sc, ol) {
  sc = sc || 1
  ol = ol || 0x4a1020
  ;[-1, 1].forEach(function (side) {
    var ex = side * 0.13 * sc
    var w = outline(mesh(new THREE.BoxGeometry(0.19 * sc, 0.13 * sc, 0.06 * sc), 0xffffff), ol, 1.06)
    w.position.set(ex, y, z)
    w.rotation.z = side * 0.25
    g.add(w)
    var ir = outline(mesh(new THREE.BoxGeometry(0.12 * sc, 0.08 * sc, 0.04 * sc), 0xc92a2a), ol, 1.06)
    ir.position.set(ex + side * 0.018 * sc, y - 0.012 * sc, z + 0.046 * sc)
    ir.rotation.z = side * 0.25
    g.add(ir)
    var hi = mesh(new THREE.BoxGeometry(0.035 * sc, 0.035 * sc, 0.02 * sc), 0xffffff, {
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
    })
    hi.position.set(ex + side * 0.048 * sc, y + 0.028 * sc, z + 0.058 * sc)
    g.add(hi)
    var brow = outline(mesh(new THREE.BoxGeometry(0.14 * sc, 0.05 * sc, 0.04 * sc), 0x8b1a1a), ol, 1.06)
    brow.position.set(ex, y + 0.11 * sc, z + 0.01 * sc)
    brow.rotation.z = side * -0.38
    g.add(brow)
  })
}
function sharpEyes(g, y, z, sc, ol) {
  sc = sc || 1
  ol = ol || 0x0f172a
  ;[-1, 1].forEach(function (side) {
    var ex = side * 0.14 * sc
    var w = box(0.17 * sc, 0.21 * sc, 0.07 * sc, 0xffffff, null, ol)
    w.position.set(ex, y, z)
    g.add(w)
    var ir = box(0.1 * sc, 0.12 * sc, 0.05 * sc, 0x1e1b4b, null, ol)
    ir.position.set(ex + side * 0.022 * sc, y - 0.018 * sc, z + 0.045 * sc)
    g.add(ir)
    var hi = mesh(new THREE.BoxGeometry(0.04 * sc, 0.04 * sc, 0.025 * sc), 0xffffff, {
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
    })
    hi.position.set(ex + side * 0.045 * sc, y + 0.055 * sc, z + 0.055 * sc)
    g.add(hi)
  })
}
function limb(g, x, y, z, ry, col, ol) {
  var p = box(0.135, 0.21, 0.18, col, null, ol || 0x0f172a)
  p.position.set(x, y, z)
  if (ry) p.rotation.z = ry
  g.add(p)
  return p
}
function aura(g, col, rad, y) {
  var a = mesh(new THREE.TorusGeometry(rad, 0.022, 4, 6), col, {
    emissive: col,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.8,
  })
  a.rotation.x = Math.PI / 2
  a.position.y = y || 0.08
  a.userData.aura = 1
  g.add(a)
  return a
}
function flameHair(g, c, ol) {
  ;[
    [-0.1, 1.02, 0.06, 0.45],
    [-0.24, 0.94, 0.02, 0.62],
    [0.1, 1.06, -0.04, 0.38],
    [0.24, 0.92, -0.02, 0.55],
    [0, 1.14, 0.1, 0.2],
  ].forEach(function (d, i) {
    var f = spike(d[0], d[1], d[2], d[3], 0, i < 2 ? c.accent : c.main, i < 2 ? c.accent : 0)
    f.userData.flameHair = i
    g.add(f)
  })
}
function stripedHorn(g, side, c, ol, big) {
  var hg = new THREE.Group()
  hg.position.set(side * 0.36, 0.8, 0.04)
  hg.rotation.z = side * -0.55
  g.add(hg)
  var h = outline(mesh(new THREE.ConeGeometry(0.09, 0.34, 4), c.horn || 0x111827), ol, 1.06)
  h.rotation.z = side * 0.3
  hg.add(h)
  ;[0.1, 0.18, 0.26].forEach(function (y) {
    var ring = mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), c.accent, {
      emissive: c.accent,
      emissiveIntensity: 0.4,
    })
    ring.position.y = y
    ring.rotation.y = Math.PI / 4
    hg.add(ring)
  })
  if (big) {
    var tip = spike(0, 0.38, 0, side * 0.2, 0, c.accent, c.accent)
    hg.add(tip)
  }
}
function spikedCollar(g, c, y, ol) {
  var col = box(0.64, 0.13, 0.6, 0x111827, null, ol)
  col.position.set(0, y, 0.1)
  g.add(col)
  for (var i = 0; i < 5; i++) {
    var a = (i / 5) * Math.PI * 2
    var sp = outline(mesh(new THREE.ConeGeometry(0.05, 0.15, 4), 0xd1d5db), ol, 1.05)
    sp.position.set(Math.sin(a) * 0.31, y + 0.02, Math.cos(a) * 0.29 + 0.1)
    sp.rotation.x = -0.85
    g.add(sp)
  }
}
function flameHand(g, side, c, y, ol) {
  var hg = new THREE.Group()
  hg.position.set(side * 0.44, y, 0.14)
  hg.userData.floatHand = side
  hg.userData.baseY = y
  hg.userData.baseX = side * 0.44
  g.add(hg)
  var palm = box(0.15, 0.13, 0.1, c.main, null, ol)
  hg.add(palm)
  ;[-0.06, 0, 0.06].forEach(function (o) {
    var fn = spike(o, 0.02, 0.1, side * 0.15, -Math.PI / 2.4, c.accent, c.accent)
    fn.userData.flame = 1
    hg.add(fn)
  })
}
function zigzagTail(g, c, ol) {
  var tg = new THREE.Group()
  tg.position.set(0, 0.16, 0.02)
  g.add(tg)
  ;[
    [0, 0, 0, 0],
    [0.1, -0.2, 0.05, 0.55],
    [-0.08, -0.42, 0.03, -0.45],
    [0.05, -0.62, 0, 0.4],
    [0, -0.82, -0.02, 0],
  ].forEach(function (p, i) {
    var seg = box(0.24 - i * 0.025, 0.15, 0.2 - i * 0.025, i === 0 ? c.main : c.dark, null, ol)
    seg.position.set(p[0], p[1], p[2])
    seg.rotation.z = p[3]
    tg.add(seg)
    if (i > 1) {
      var tip = spike(p[0], p[1] - 0.1, p[2], p[3], 0, c.accent, c.accent)
      tip.userData.flame = 1
      tip.userData.flameHair = i
      tg.add(tip)
    }
  })
  tg.userData.tail = 1
}

export function egg(sid, exp, st) {
  var s = sp(sid),
    g = new THREE.Group(),
    acc = s.color3d.accent,
    ol = s.color3d.outline || 0x4a1020
  if (sid === 'flame') {
    var fbody = box(0.68, 0.95, 0.68, s.color3d.main, null, ol)
    fbody.position.y = 0.55
    g.add(fbody)
    var fcap = box(0.48, 0.16, 0.48, acc, { emissive: acc, emissiveIntensity: 0.25 }, ol)
    fcap.position.y = 1.02
    g.add(fcap)
    ;[
      [-0.14, 0.95, 0.08, 0.4],
      [0.12, 0.98, -0.04, 0.3],
      [0, 1.05, 0.12, 0.15],
    ].forEach(function (d, i) {
      var fs = spike(d[0], d[1], d[2], d[3], 0, acc, acc)
      fs.userData.flameHair = i
      g.add(fs)
    })
    var fshine = box(0.2, 0.07, 0.05, 0xffffff, { transparent: true, opacity: 0.6 }, ol)
    fshine.position.set(-0.16, 0.78, 0.32)
    fshine.rotation.y = -0.35
    g.add(fshine)
  } else {
    var body = box(0.72, 1, 0.72, s.color3d.main, null, ol)
    body.position.y = 0.58
    g.add(body)
    var top = box(0.52, 0.18, 0.52, acc, { emissive: acc, emissiveIntensity: 0.2 }, ol)
    top.position.y = 1.08
    g.add(top)
    var shine = box(0.22, 0.08, 0.06, 0xffffff, { transparent: true, opacity: 0.65 }, ol)
    shine.position.set(-0.18, 0.82, 0.34)
    shine.rotation.y = -0.4
    g.add(shine)
    ;[
      [-0.2, 0.42, 0.34],
      [0.18, 0.68, -0.14],
      [-0.1, 0.88, 0.1],
      [0.12, 0.36, -0.3],
    ].forEach(function (p) {
      var dot = box(
        0.08,
        0.08,
        0.08,
        s.color3d.light,
        { emissive: s.color3d.light, emissiveIntensity: 0.15 },
        ol,
      )
      dot.position.set(p[0], p[1], p[2])
      g.add(dot)
    })
  }
  if (exp >= HATCH * 0.55) {
    var crack = box(0.04, 0.42, 0.03, 0x334155, null, ol)
    crack.position.set(0.05, 0.58, 0.36)
    crack.rotation.z = 0.15
    g.add(crack)
    var crack2 = box(0.04, 0.36, 0.03, 0x334155, null, ol)
    crack2.position.set(-0.03, 0.64, 0.35)
    crack2.rotation.z = -0.28
    g.add(crack2)
  }
  if (st >= 2) {
    var glow = mesh(new THREE.OctahedronGeometry(0.62, 0), acc, {
      transparent: true,
      opacity: 0.1,
      emissive: acc,
      emissiveIntensity: 0.35,
    })
    glow.scale.set(1, 0.95, 1)
    glow.position.y = 0.58
    g.add(glow)
  }
  return g
}

function flameFox(s, st) {
  var c = s.color3d,
    ol = c.outline || 0x4a1020,
    g = new THREE.Group(),
    sc = st === 1 ? 0.78 : st === 2 ? 1 : 1.15
  g.scale.setScalar(sc)
  var torso = box(0.46, 0.34, 0.4, c.main, null, ol)
  torso.position.set(0, 0.3, 0.08)
  g.add(torso)
  var belly = box(0.32, 0.18, 0.08, c.belly, null, ol)
  belly.position.set(0, 0.24, 0.24)
  g.add(belly)
  var head = box(0.6, 0.5, 0.44, c.main, null, ol)
  head.position.set(0, 0.66, 0.14)
  g.add(head)
  ;[-1, 1].forEach(function (side) {
    var cheek = box(0.09, 0.13, 0.06, c.dark, null, ol)
    cheek.position.set(side * 0.24, 0.58, 0.26)
    g.add(cheek)
  })
  var spot = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 6), c.accent, {
    emissive: c.accent,
    emissiveIntensity: 0.45,
  })
  spot.rotation.x = Math.PI / 2
  spot.position.set(0, 0.9, 0.3)
  g.add(spot)
  flameHair(g, c, ol)
  stripedHorn(g, -1, c, ol, st >= 3)
  stripedHorn(g, 1, c, ol, st >= 3)
  spikedCollar(g, c, 0.46, ol)
  demonEyes(g, 0.7, 0.28, 1.05, ol)
  var mouth = box(0.22, 0.09, 0.06, 0x4a1020, null, ol)
  mouth.position.set(0, 0.5, 0.34)
  g.add(mouth)
  var teeth = box(0.17, 0.04, 0.04, 0xffffff, null, ol)
  teeth.position.set(0, 0.52, 0.37)
  g.add(teeth)
  flameHand(g, -1, c, 0.36, ol)
  flameHand(g, 1, c, 0.36, ol)
  zigzagTail(g, c, ol)
  if (st >= 2) {
    var extra = spike(0, 1.2, 0.12, 0.15, 0, c.accent, c.accent)
    extra.userData.flameHair = 9
    g.add(extra)
  }
  if (st >= 3) {
    aura(g, c.accent, 0.54, 0.04)
  }
  return g
}

function bubbleTurtle(s, st) {
  var c = s.color3d,
    g = new THREE.Group(),
    sc = st === 1 ? 0.85 : st === 2 ? 1 : 1.16
  g.scale.setScalar(sc)
  var shell = mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.28, 6), c.dark)
  shell.position.y = 0.42
  g.add(outline(shell, 0x0c4a6e, 1.04))
  var plate = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 6), c.main)
  plate.position.y = 0.58
  g.add(plate)
  var rim = mesh(new THREE.TorusGeometry(0.38, 0.035, 4, 6), c.accent, {
    emissive: c.accent,
    emissiveIntensity: 0.25,
  })
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.56
  g.add(rim)
  var belly = box(0.56, 0.14, 0.5, c.belly)
  belly.position.y = 0.18
  g.add(belly)
  var head = box(0.34, 0.3, 0.32, c.main)
  head.position.set(0, 0.26, 0.54)
  g.add(head)
  sharpEyes(g, 0.32, 0.72, 0.92)
  var mouth = box(0.12, 0.04, 0.04, 0x0369a1)
  mouth.position.set(0, 0.16, 0.72)
  g.add(mouth)
  var bubble = mesh(new THREE.OctahedronGeometry(0.12, 0), c.light, {
    transparent: true,
    opacity: 0.6,
    emissive: c.accent,
    emissiveIntensity: 0.3,
  })
  bubble.position.set(0, 0.5, 0.62)
  bubble.userData.bubble = 1
  g.add(bubble)
  ;[-1, 1].forEach(function (side) {
    var fin = box(0.16, 0.08, 0.24, c.main)
    fin.position.set(side * 0.46, 0.22, 0.06)
    fin.rotation.z = side * -0.45
    g.add(fin)
  })
  if (st >= 2) {
    ;[
      [-0.14, 0.46, 0.08],
      [0.14, 0.46, -0.08],
      [0, 0.52, 0],
    ].forEach(function (p) {
      var sp = mesh(new THREE.OctahedronGeometry(0.05, 0), c.light, {
        emissive: c.accent,
        emissiveIntensity: 0.4,
      })
      sp.position.set(p[0], p[1], p[2])
      sp.userData.bubble = 1
      g.add(sp)
    })
  }
  if (st >= 3) {
    aura(g, c.accent, 0.48, 0.02)
    var crownBubble = mesh(new THREE.OctahedronGeometry(0.16, 0), c.accent, {
      transparent: true,
      opacity: 0.5,
      emissive: c.accent,
      emissiveIntensity: 0.6,
    })
    crownBubble.position.set(0, 0.56, 0.56)
    crownBubble.userData.bubble = 1
    g.add(crownBubble)
  }
  return g
}

function sproutBunny(s, st) {
  var c = s.color3d,
    g = new THREE.Group(),
    sc = st === 1 ? 0.84 : st === 2 ? 1 : 1.17
  g.scale.setScalar(sc)
  var body = box(0.44, 0.38, 0.38, c.main)
  body.position.y = 0.36
  g.add(body)
  var belly = box(0.3, 0.18, 0.28, c.belly)
  belly.position.set(0, 0.28, 0.08)
  g.add(belly)
  var head = box(0.48, 0.44, 0.4, c.main)
  head.position.set(0, 0.72, 0.1)
  g.add(head)
  sharpEyes(g, 0.76, 0.28, 0.98)
  ;[-1, 1].forEach(function (side) {
    var ear = box(0.1, 0.48, 0.08, c.light)
    ear.position.set(side * 0.15, 0.98, 0.02)
    ear.rotation.z = side * -0.15
    ear.userData.ear = side
    g.add(ear)
    var leaf = box(0.18, 0.08, 0.1, c.dark)
    leaf.position.set(side * 0.15, 1.22, 0.02)
    leaf.rotation.z = side * -0.25
    g.add(leaf)
  })
  var tuft = mesh(new THREE.ConeGeometry(0.1, 0.18, 4), c.accent, {
    emissive: c.accent,
    emissiveIntensity: 0.4,
  })
  tuft.position.set(0, 0.98, 0.08)
  g.add(tuft)
  if (st >= 2) {
    var flower = mesh(new THREE.OctahedronGeometry(0.07, 0), 0xf472b6, {
      emissive: 0xf472b6,
      emissiveIntensity: 0.5,
    })
    flower.position.set(0.18, 1.04, 0.08)
    g.add(flower)
  }
  ;[
    [-0.15, 0.104, 0.13],
    [0.15, 0.104, 0.13],
  ].forEach(function (p) {
    limb(g, p[0], p[1], p[2], 0, c.dark)
  })
  var tail = box(0.12, 0.12, 0.1, c.light)
  tail.position.set(0, 0.32, -0.212)
  g.add(tail)
  if (st >= 3) {
    aura(g, c.accent, 0.46, 0.04)
    var halo = mesh(new THREE.TorusGeometry(0.12, 0.018, 3, 6), c.accent, {
      emissive: c.accent,
      emissiveIntensity: 0.75,
    })
    halo.position.set(0, 1.06, 0.04)
    halo.rotation.x = Math.PI / 2
    g.add(halo)
  }
  return g
}

function starDragon(s, st) {
  var c = s.color3d,
    g = new THREE.Group(),
    sc = st === 1 ? 0.83 : st === 2 ? 1 : 1.2
  g.scale.setScalar(sc)
  var body = box(0.46, 0.4, 0.4, c.main)
  body.position.y = 0.38
  g.add(body)
  var belly = box(0.32, 0.2, 0.3, c.belly)
  belly.position.set(0, 0.32, 0.08)
  g.add(belly)
  var head = box(0.5, 0.44, 0.38, c.main)
  head.position.set(0, 0.72, 0.12)
  g.add(head)
  sharpEyes(g, 0.76, 0.3, 1)
  var star = mesh(new THREE.OctahedronGeometry(0.08, 0), c.accent, {
    emissive: c.accent,
    emissiveIntensity: 0.9,
  })
  star.position.set(0, 0.88, 0.26)
  star.userData.star = 1
  g.add(star)
  ;[-1, 1].forEach(function (side) {
    var horn = mesh(new THREE.ConeGeometry(0.05, 0.18, 4), c.light)
    horn.position.set(side * 0.13, 0.92, 0.06)
    horn.rotation.z = side * -0.45
    g.add(horn)
    var wing = mesh(new THREE.ConeGeometry(0.22, 0.36, 4), c.light, {
      transparent: true,
      opacity: 0.88,
    })
    wing.rotation.z = (side * Math.PI) / 2
    wing.rotation.x = -0.35
    wing.position.set(side * 0.44, 0.46, -0.02)
    wing.userData.wing = side
    g.add(wing)
    if (st >= 2) {
      var tip = mesh(new THREE.OctahedronGeometry(0.06, 0), c.accent, {
        emissive: c.accent,
        emissiveIntensity: 0.65,
      })
      tip.position.set(side * 0.54, 0.56, -0.02)
      g.add(tip)
    }
  })
  var tail = mesh(new THREE.ConeGeometry(0.1, 0.26, 4), c.dark)
  tail.position.set(0, 0.34, -0.282)
  tail.rotation.x = Math.PI / 2
  g.add(tail)
  if (st >= 3) {
    aura(g, c.accent, 0.52, 0.06)
    var orbit = mesh(new THREE.TorusGeometry(0.17, 0.014, 3, 6), c.accent, {
      emissive: c.accent,
      emissiveIntensity: 0.8,
    })
    orbit.position.set(0, 0.88, 0.26)
    orbit.rotation.x = Math.PI / 3
    orbit.userData.orbit = 1
    g.add(orbit)
  }
  return g
}

function voltMouse(s, st) {
  var c = s.color3d,
    g = new THREE.Group(),
    sc = st === 1 ? 0.86 : st === 2 ? 1 : 1.15
  g.scale.setScalar(sc)
  var body = box(0.46, 0.38, 0.4, c.main)
  body.position.y = 0.36
  g.add(body)
  var belly = box(0.32, 0.2, 0.3, c.belly)
  belly.position.set(0, 0.3, 0.1)
  g.add(belly)
  var head = box(0.48, 0.42, 0.38, c.main)
  head.position.set(0, 0.68, 0.12)
  g.add(head)
  sharpEyes(g, 0.72, 0.28, 0.92)
  ;[-1, 1].forEach(function (side) {
    var cheek = box(0.1, 0.1, 0.06, 0xf97316, { emissive: 0xf97316, emissiveIntensity: 0.6 })
    cheek.position.set(side * 0.22, 0.58, 0.26)
    g.add(cheek)
  })
  var bolt = mesh(new THREE.ConeGeometry(0.07, 0.24, 4), 0xffffff, {
    emissive: 0xffff66,
    emissiveIntensity: 1,
  })
  bolt.rotation.z = Math.PI
  bolt.position.set(0.08, 0.82, 0.2)
  bolt.userData.bolt = 1
  g.add(bolt)
  var tail = mesh(new THREE.ConeGeometry(0.06, 0.2, 4), c.accent, {
    emissive: 0xffff44,
    emissiveIntensity: 0.9,
  })
  tail.rotation.z = Math.PI / 2
  tail.position.set(0.26, 0.4, -0.32)
  tail.userData.boltTail = 1
  g.add(tail)
  ;[
    [-0.17, 0.104, 0.14],
    [0.17, 0.104, 0.14],
  ].forEach(function (p) {
    limb(g, p[0], p[1], p[2], 0, c.dark)
  })
  if (st >= 2) {
    ;[-1, 1].forEach(function (side) {
      var spark = mesh(new THREE.OctahedronGeometry(0.04, 0), 0xffffff, {
        emissive: 0xffff88,
        emissiveIntensity: 0.95,
      })
      spark.position.set(side * 0.34, 0.5, -0.1)
      spark.userData.spark = side
      g.add(spark)
    })
  }
  if (st >= 3) {
    aura(g, 0xfff176, 0.48, 0.04)
  }
  return g
}

export function creature(sid, stage) {
  var s = sp(sid),
    st = Math.max(1, Math.min(3, stage))
  if (sid === 'flame') return flameFox(s, st)
  if (sid === 'aqua') return bubbleTurtle(s, st)
  if (sid === 'leaf') return sproutBunny(s, st)
  if (sid === 'star') return starDragon(s, st)
  if (sid === 'volt') return voltMouse(s, st)
  return flameFox(s, st)
}

export function animateParts(root, t) {
  root.traverse(function (o) {
    if (o.userData.flameHair !== undefined) {
      if (o.userData.baseRot === undefined) o.userData.baseRot = o.rotation.z
      o.rotation.z = o.userData.baseRot + Math.sin(t * 7 + o.userData.flameHair) * 0.1
    }
    if (o.userData.floatHand) {
      o.position.y = o.userData.baseY + Math.sin(t * 3.5 + o.userData.floatHand) * 0.05
      o.position.x = o.userData.baseX + Math.sin(t * 2.2 + o.userData.floatHand) * 0.018
    }
    if (o.userData.flame && o.userData.flameHair === undefined)
      o.rotation.z = Math.sin(t * 8 + o.userData.flame) * 0.12
    if (o.userData.tail) o.rotation.y = Math.sin(t * 5) * 0.22
    if (o.userData.wing) o.rotation.z = o.userData.wing * (0.25 + Math.sin(t * 7) * 0.3)
    if (o.userData.ear) o.rotation.z = o.userData.ear * (-0.15 + Math.sin(t * 3) * 0.08)
    if (o.userData.bubble) {
      o.userData.home ??= o.position.y
      o.position.y = o.userData.home + 0.04 * Math.sin(t * 4 + o.id)
    }
    if (o.userData.bolt && o.material) o.material.emissiveIntensity = 0.55 + Math.sin(t * 12) * 0.35
    if (o.userData.boltTail) o.rotation.z = Math.PI / 2 + Math.sin(t * 9) * 0.35
    if (o.userData.spark) o.rotation.y = t * 3.6
    if (o.userData.star) o.rotation.y = t * 1.9
    if (o.userData.orbit) {
      o.rotation.x = Math.PI / 3
      o.rotation.z = t * 0.8
    }
    if (o.userData.aura) o.rotation.z = t * 0.6
  })
}
