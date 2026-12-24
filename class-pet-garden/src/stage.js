import * as T from 'three'
import { figure } from './figures.js'
import { egg, creature, animateParts } from './models.js'
import { HATCH } from './catalog.js'

function release(group) {
  const geometries = new Set()
  const materials = new Set()
  group.traverse((part) => {
    if (part.geometry) geometries.add(part.geometry)
    if (part.material) materials.add(part.material)
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) m.dispose()
  group.clear()
}

// One stage per mounted student view. A meal updates the mood without allocating a new scene.
export function stage(host, onLost) {
  const canvas = document.createElement('canvas')
  const context =
    canvas.getContext('webgl2', { alpha: true, antialias: true }) ||
    canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!context) return null
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(1.8, devicePixelRatio || 1))
  host.appendChild(canvas)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(33, 1, 0.05, 40)
  const root = new T.Group()
  const floor = new T.Group()
  const sparks = new T.Group()
  scene.add(root, floor, sparks)
  const sun = new T.DirectionalLight(0xfff1db, 2.15)
  sun.position.set(3, 5, 5)
  const fill = new T.DirectionalLight(0xccedff, 1.25)
  fill.position.set(-3, 1.6, -1)
  scene.add(new T.HemisphereLight(0xfffdf3, 0xb0d8e1, 1.48), sun, fill)
  function plate(top, bottom, y, color, h) {
    const p = new T.Mesh(
      new T.CylinderGeometry(top, bottom, h, 24),
      new T.MeshStandardMaterial({ color }),
    )
    p.position.y = y
    floor.add(p)
  }
  plate(1.02, 0.95, -0.106, 0x388476, 0.16)
  plate(1.045, 1.01, -0.02, 0x86d99c, 0.082)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.5, 32),
    new T.MeshBasicMaterial({ color: 0x10514b, transparent: true, opacity: 0.2 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.024
  floor.add(shadow)
  for (let i = 0; i < 7; i++)
    sparks.add(
      new T.Mesh(
        new T.OctahedronGeometry(0.029 + (i % 3) * 0.008),
        new T.MeshBasicMaterial({ color: i % 2 ? 0xfff3a5 : 0xfffeff }),
      ),
    )
  let key = '',
    height = 1.22,
    spin = -0.18,
    drag = false,
    fromX = 0,
    prevX = 0,
    dist = 0
  let mood = 'idle',
    since = 0,
    idRequest = 0,
    active = true,
    stopped = false,
    last = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function resize() {
    const w = Math.max(1, host.clientWidth),
      h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    const a = w / h
    camera.aspect = a
    camera.position.set(0, height * 0.53 + 0.64, Math.max(3.9, (height + 0.76) * 1.88, 4.05 / a))
    camera.lookAt(0, height * 0.47, 0)
    camera.updateProjectionMatrix()
    redraw()
  }
  function paint(now) {
    const t = reduced.matches ? 0 : now * 0.001
    const dt = (now - since) / 1000
    const current = dt < 2.15 && !reduced.matches ? mood : 'idle'
    const spinUp = current === 'evolve' ? Math.min(1, dt / 0.95) : 0
    const bounce = current === 'happy' || current === 'hatch' || current === 'evolve'
    const up = bounce ? Math.abs(Math.sin(dt * 6.1)) * 0.23 * Math.max(0, 1 - dt / 2.15) : 0
    root.position.set(0, 0.075 + up + Math.sin(t * 2.2) * 0.025, 0)
    root.rotation.set(
      0,
      spin + (!drag ? Math.sin(t * 0.62) * 0.16 : 0) + spinUp * spinUp * (3 - 2 * spinUp) * 2 * Math.PI,
      bounce ? Math.sin(dt * 7) * 0.055 : 0,
    )
    const squash = current === 'eat' ? Math.sin(dt * 10) * 0.075 : 0
    root.scale.set(1 + squash, 1 - squash, 1 + squash)
    shadow.scale.setScalar(1 - up * 0.8)
    animateParts(root, t)
    sparks.children.forEach((s, i) => {
      const angle = (i * 2 * Math.PI) / 7 + t * 0.85
      s.position.set(
        Math.cos(angle) * 0.9,
        0.43 + Math.sin(i * 3 + t * 1.8) * 0.26,
        Math.sin(angle) * 0.84,
      )
      s.rotation.set(t * 0.42 + i, t * 2, 0)
    })
    renderer.render(scene, camera)
  }
  function loop(now) {
    idRequest = 0
    if (stopped || !active || document.hidden) return
    if (now - last >= 1000 / 35 || !last || reduced.matches) {
      paint(now)
      last = now
    }
    if (!reduced.matches) redraw()
  }
  function redraw() {
    if (!stopped && active && !document.hidden && !idRequest) idRequest = requestAnimationFrame(loop)
  }
  function change(kind, index, exp, action = 'idle', blocks = false) {
    const k = blocks + '-' + kind + '-' + index + '-' + (index === 0 && exp >= HATCH * 0.55)
    if (key !== k) {
      release(root)
      const model = !blocks
        ? figure(kind, index, exp)
        : index === 0
          ? egg(kind, exp, index)
          : creature(kind, index)
      const bounds = new T.Box3().setFromObject(model)
      const size = bounds.getSize(new T.Vector3())
      const scale = Math.min(1.45 / size.y, 1.75 / size.x, 1.55 / size.z)
      const center = bounds.getCenter(new T.Vector3())
      model.scale.setScalar(scale)
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
      root.add(model)
      height = size.y * scale
      sparks.visible = index >= 2
      key = k
      resize()
    }
    mood = action
    since = performance.now()
    redraw()
  }
  const resizeWatch = new ResizeObserver(resize)
  resizeWatch.observe(host)
  const observer = new IntersectionObserver((entries) => {
    active = entries[0]?.isIntersecting
    redraw()
  })
  observer.observe(host)
  const lost = (event) => {
    event.preventDefault()
    onLost()
  }
  function down(e) {
    if (!e.isPrimary) return
    drag = true
    dist = 0
    prevX = fromX = e.clientX
    canvas.setPointerCapture(e.pointerId)
    redraw()
  }
  function move(e) {
    if (!drag || !e.isPrimary) return
    spin += (e.clientX - prevX) * 0.013
    prevX = e.clientX
    dist = Math.max(dist, Math.abs(e.clientX - fromX))
    redraw()
  }
  function up(e) {
    if (!drag || !e.isPrimary) return
    drag = false
    if (dist < 5 && e.type !== 'pointercancel') {
      mood = 'happy'
      since = performance.now()
    }
    redraw()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  reduced.addEventListener('change', redraw)
  document.addEventListener('visibilitychange', redraw)
  return {
    change,
    turn(value) {
      spin += value
      redraw()
    },
    destroy() {
      stopped = true
      cancelAnimationFrame(idRequest)
      observer.disconnect()
      resizeWatch.disconnect()
      reduced.removeEventListener('change', redraw)
      document.removeEventListener('visibilitychange', redraw)
      canvas.removeEventListener('webglcontextlost', lost)
      release(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
