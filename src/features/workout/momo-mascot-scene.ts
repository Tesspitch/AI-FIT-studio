import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const loopSeconds = 10

function buildMascot(scene: THREE.Scene) {
  const sphere = new THREE.SphereGeometry(1, 24, 16)
  const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  const cream = matte(0xffe1b9)
  const muzzle = matte(0xffe9cd)
  const pink = matte(0xf39cbf)
  const blush = matte(0xef9a9e)
  const lilac = matte(0xa485d8)
  const matColor = matte(0xbb9add)
  const peach = matte(0xffba94)
  const lemon = matte(0xffe4a1)
  const mint = matte(0x9ccab5)
  const white = matte(0xfff5e9)
  const nose = matte(0x9a6358)
  const eyes = new THREE.MeshStandardMaterial({ color: 0x2c1a17, roughness: 0.22 })
  const glint = new THREE.MeshBasicMaterial({ color: 0xfffcf6 })

  function oval(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number) {
    const mesh = new THREE.Mesh(sphere, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    parent.add(mesh)
    return mesh
  }

  function tube(parent: THREE.Object3D, material: THREE.Material, points: [number, number, number][], radius: number) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, radius, 6, false), material))
  }

  const mat = new THREE.Mesh(new RoundedBoxGeometry(2.65, 0.075, 1.13, 3, 0.035), matColor)
  scene.add(mat)
  const shadow = new THREE.MeshBasicMaterial({ color: 0x5f466f, transparent: true, opacity: 0.16, depthWrite: false })
  oval(scene, shadow, 0, 0.043, 0.06, 0.64, 0.004, 0.28)
  oval(scene, peach, -0.98, 0.25, 0.06, 0.21, 0.21, 0.21)
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.47, 24), mint)
  roller.position.set(1.02, 0.28, -0.02)
  scene.add(roller)
  const ring = new THREE.TorusGeometry(0.132, 0.015, 8, 24)
  for (let i = 0; i < 5; i++) {
    const band = new THREE.Mesh(ring, mint)
    band.rotation.x = Math.PI / 2
    band.position.set(1.02, 0.1 + i * 0.09, -0.02)
    scene.add(band)
  }

  for (const side of [-1, 1]) {
    const x = side * 0.255
    oval(scene, cream, x, 0.41, 0, 0.125, 0.29, 0.125).rotation.z = side * 0.11
    oval(scene, pink, x * 0.88, 0.62, 0.015, 0.187, 0.20, 0.175)
    oval(scene, white, x, 0.24, 0.012, 0.126, 0.13, 0.13)
    oval(scene, white, x, 0.095, 0.125, 0.17, 0.059, 0.24)
    oval(scene, lilac, x, 0.157, 0.125, 0.161, 0.084, 0.235)
    oval(scene, peach, x, 0.152, 0.291, 0.105, 0.048, 0.069)
    for (let i = 0; i < 2; i++) oval(scene, lemon, x, 0.227 - i * 0.008, 0.14 + i * 0.053, 0.071, 0.013, 0.016)
  }
  oval(scene, pink, 0, 0.77, 0, 0.387, 0.202, 0.235)
  const torso = new THREE.Group()
  torso.position.y = 0.81
  scene.add(torso)
  oval(torso, cream, 0, 0.34, 0.005, 0.376, 0.392, 0.262)
  oval(torso, lilac, 0, 0.388, 0.025, 0.381, 0.274, 0.264)
  oval(torso, lemon, 0, 0.037, 0.009, 0.383, 0.069, 0.244)
  for (const side of [-1, 1]) {
    oval(torso, peach, side * 0.225, 0.46, 0.23, 0.083, 0.227, 0.061).rotation.z = side * -0.20
  }

  const head = new THREE.Group()
  head.position.set(0, 0.92, 0.045)
  torso.add(head)
  oval(head, cream, 0, 0.075, 0, 0.634, 0.515, 0.46)
  oval(head, muzzle, 0, -0.14, 0.36, 0.309, 0.207, 0.108)
  const ears = [-1, 1].map((side) => {
    const ear = new THREE.Group()
    ear.position.set(side * 0.31, 0.43, -0.023)
    head.add(ear)
    oval(ear, cream, 0, 0.33, 0, 0.193, 0.46, 0.138)
    oval(ear, blush, 0, 0.365, 0.095, 0.116, 0.335, 0.074)
    oval(head, eyes, side * 0.232, 0.11, 0.426, 0.099, 0.114, 0.06)
    oval(head, glint, side * 0.232 - 0.024, 0.153, 0.476, 0.028, 0.027, 0.013)
    oval(head, glint, side * 0.232 + 0.032, 0.098, 0.48, 0.012, 0.013, 0.008)
    const cheek = oval(head, blush, side * 0.374, -0.092, 0.358, 0.103, 0.062, 0.024)
    cheek.rotation.y = side * 0.51
    return ear
  })
  oval(head, nose, 0, -0.043, 0.466, 0.064, 0.045, 0.038)
  for (const side of [-1, 1]) {
    tube(head, nose, [[0, -0.068, 0.48], [side * 0.016, -0.139, 0.474],
      [side * 0.082, -0.166, 0.466], [side * 0.132, -0.126, 0.461]], 0.012)
  }

  const vertical = new THREE.Vector3(0, 1, 0)
  const direction = new THREE.Vector3()
  function limb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, radius: number) {
    direction.subVectors(to, from)
    mesh.scale.set(radius, direction.length() / 2 + radius * 0.65, radius)
    mesh.position.addVectors(from, to).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(vertical, direction.normalize())
  }

  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Vector3(side * 0.34, 0.52, 0.02)
    const restElbow = new THREE.Vector3(side * 0.49, 0.23, 0.04)
    const restHand = new THREE.Vector3(side * 0.47, -0.015, 0.15)
    const raisedElbow = new THREE.Vector3(side * 0.81, 0.94, 0.015)
    const raisedHand = new THREE.Vector3(side * 0.72, 1.39, 0.135)
    const hipElbow = new THREE.Vector3(side * 0.61, 0.23, 0.05)
    const hipHand = new THREE.Vector3(side * 0.335, 0.09, 0.23)
    const elbow = new THREE.Vector3()
    const hand = new THREE.Vector3()
    const upper = oval(torso, cream, 0, 0, 0, 1, 1, 1)
    const lower = oval(torso, cream, 0, 0, 0, 1, 1, 1)
    const cuff = oval(torso, side > 0 ? lemon : pink, 0, 0, 0, 0.105, 0.058, 0.102)
    const paw = oval(torso, cream, 0, 0, 0, 0.114, 0.144, 0.103)
    return (bend: number) => {
      const amount = Math.abs(bend)
      const raised = bend * side > 0
      elbow.lerpVectors(restElbow, raised ? raisedElbow : hipElbow, amount)
      hand.lerpVectors(restHand, raised ? raisedHand : hipHand, amount)
      limb(upper, shoulder, elbow, 0.127)
      limb(lower, elbow, hand, 0.096)
      cuff.position.lerpVectors(elbow, hand, 0.8)
      cuff.quaternion.copy(lower.quaternion)
      paw.position.copy(hand)
      paw.quaternion.copy(lower.quaternion)
    }
  })

  return (seconds: number) => {
    const phase = seconds % loopSeconds / loopSeconds
    const wave = Math.sin(phase * Math.PI * 2)
    const bend = Math.sign(wave) * THREE.MathUtils.smoothstep(Math.abs(wave), 0.04, 0.92)
    torso.rotation.z = bend * 0.31
    head.rotation.z = bend * 0.055
    ears[0].rotation.z = 0.20 + bend * 0.07
    ears[1].rotation.z = -0.21 + bend * 0.07
    for (const poseArm of arms) poseArm(bend)
  }
}

export function mountMascotScene(host: HTMLDivElement, onContextLost: () => void) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.3
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30)
  camera.position.set(0, 2.65, 7)
  camera.lookAt(0, 1.43, 0)
  const key = new THREE.DirectionalLight(0xffedda, 2.0)
  key.position.set(-3, 5, 5)
  const fill = new THREE.DirectionalLight(0xe9d7ff, 1)
  fill.position.set(3, 2, 1)
  scene.add(new THREE.HemisphereLight(0xfff6eb, 0xa78cc3, 1.6), key, fill)
  const pose = buildMascot(scene)
  canvas.setAttribute('aria-hidden', 'true')
  const contextLost = (event: Event) => {
    event.preventDefault()
    onContextLost()
  }
  canvas.addEventListener('webglcontextlost', contextLost)
  host.appendChild(canvas)

  let seconds = 0.85
  let lastTime: number | null = null
  function paint() {
    pose(seconds)
    renderer.render(scene, camera)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    const aspect = width / height
    const halfHeight = Math.max(1.61, 1.52 / aspect)
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    paint()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    play(active: boolean) {
      lastTime = null
      renderer.setAnimationLoop(active ? (now) => {
        if (lastTime === null) lastTime = now - 34
        const elapsed = now - lastTime
        if (elapsed < 32) return
        seconds = (seconds + Math.min(elapsed, 100) / 1000) % loopSeconds
        lastTime = now
        paint()
      } : null)
    },
    dispose() {
      observer.disconnect()
      renderer.setAnimationLoop(null)
      canvas.removeEventListener('webglcontextlost', contextLost)
      canvas.remove()
      const geometries = new Set<THREE.BufferGeometry>()
      const materials = new Set<THREE.Material>()
      scene.traverse((item) => {
        if (!(item instanceof THREE.Mesh)) return
        geometries.add(item.geometry)
        for (const material of [item.material].flat()) materials.add(material)
      })
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
