import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const loopSeconds = 10

function buildMascot(scene: THREE.Scene) {
  const sphere = new THREE.SphereGeometry(1, 40, 28)
  const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  const cream = matte(0xf2dfbd)
  const muzzle = matte(0xf5e4c9)
  const pink = matte(0xe99cbb)
  const blush = matte(0xe78c97)
  const lilac = matte(0xa485d8)
  const matColor = matte(0xbb9add)
  const peach = matte(0xffba94)
  const lemon = matte(0xffe4a1)
  const mint = matte(0x9ccab5)
  const white = matte(0xfff5e9)
  const nose = matte(0x9a6358)
  const eyes = new THREE.MeshStandardMaterial({ color: 0x2c1a17, roughness: 0.22 })
  const glint = new THREE.MeshBasicMaterial({ color: 0xfffcf6 })

  // A fine, deterministic surface gives the rabbit a soft plush finish.
  const grain = new Uint8Array(128 * 128)
  let seed = 17
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    grain[i] = seed >>> 24
  }
  const texture = new THREE.DataTexture(grain, 128, 128, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(5, 5)
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  for (const material of [cream, muzzle, peach, lilac, pink]) {
    material.bumpMap = texture
    material.bumpScale = 0.009
  }

  function rounded(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number, radius: number) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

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
  const ball = oval(scene, peach, -0.98, 0.25, 0.06, 0.21, 0.21, 0.21)
  const ballGroove = matte(0xf2ac87)
  for (const latitude of [-0.48, -0.24, 0, 0.24, 0.48]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(1 - latitude * latitude), 0.009, 6, 40), ballGroove)
    seam.rotation.x = Math.PI / 2
    seam.position.y = latitude
    ball.add(seam)
  }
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
    const x = side * 0.225
    oval(scene, cream, x, 0.44, 0, 0.104, 0.28, 0.112).rotation.z = side * 0.07
    rounded(scene, pink, x * 0.88, 0.69, 0.014, 0.31, 0.36, 0.36, 0.115)
    rounded(scene, white, x + side * 0.12, 0.70, 0.146, 0.016, 0.26, 0.02, 0.006)
    oval(scene, white, x, 0.29, 0.012, 0.108, 0.12, 0.115)
    for (let i = 0; i < 3; i++) {
      oval(scene, white, x, 0.33 + i * 0.022, 0.012, 0.113, 0.013, 0.12)
    }
    rounded(scene, white, x, 0.103, 0.11, 0.30, 0.09, 0.47, 0.043)
    rounded(scene, lilac, x, 0.17, 0.09, 0.28, 0.14, 0.41, 0.065)
    oval(scene, peach, x, 0.18, 0.253, 0.115, 0.062, 0.078)
    rounded(scene, lilac, x, 0.241, 0.095, 0.15, 0.12, 0.17, 0.035)
    for (let i = 0; i < 3; i++) {
      tube(scene, lemon, [[x - 0.068, 0.263 - i * 0.016, 0.12 + i * 0.034],
        [x, 0.273 - i * 0.016, 0.13 + i * 0.034],
        [x + 0.068, 0.263 - i * 0.016, 0.12 + i * 0.034]], 0.009)
    }
  }
  rounded(scene, pink, 0, 0.86, 0, 0.65, 0.22, 0.38, 0.085)
  const torso = new THREE.Group()
  torso.position.y = 0.94
  scene.add(torso)
  oval(torso, cream, 0, 0.28, 0, 0.295, 0.35, 0.21)
  rounded(torso, lilac, 0, 0.34, 0.015, 0.53, 0.43, 0.40, 0.13)
  rounded(torso, lemon, 0, 0.025, 0.009, 0.64, 0.065, 0.395, 0.028)
  rounded(torso, pink, 0.32, 0.035, 0.06, 0.065, 0.15, 0.11, 0.025)
  tube(torso, lemon, [[-0.18, 0.54, 0.16], [-0.11, 0.47, 0.214],
    [0, 0.44, 0.22], [0.11, 0.47, 0.214], [0.18, 0.54, 0.16]], 0.014)
  for (const side of [-1, 1]) {
    const towel = rounded(torso, peach, side * 0.215, 0.40, 0.232, 0.15, 0.43, 0.075, 0.025)
    towel.rotation.z = side * -0.14
    tube(towel, peach, [[-0.055, -0.185, 0.04], [0, -0.19, 0.043], [0.055, -0.185, 0.04]], 0.008)
  }

  const head = new THREE.Group()
  head.position.set(0, 0.89, 0.045)
  torso.add(head)
  oval(head, cream, 0, 0.075, 0, 0.565, 0.51, 0.435)
  oval(head, muzzle, 0, -0.145, 0.32, 0.34, 0.225, 0.111)
  const ears = [-1, 1].map((side) => {
    const ear = new THREE.Group()
    ear.position.set(side * 0.28, 0.43, -0.035)
    head.add(ear)
    oval(ear, cream, 0, 0.31, 0, 0.177, 0.435, 0.13)
    oval(ear, blush, 0, 0.335, 0.092, 0.108, 0.315, 0.056)
    oval(head, eyes, side * 0.225, 0.095, 0.398, 0.084, 0.101, 0.055)
    oval(head, glint, side * 0.225 - 0.022, 0.127, 0.444, 0.023, 0.024, 0.011)
    oval(head, glint, side * 0.225 + 0.022, 0.078, 0.448, 0.009, 0.01, 0.006)
    const cheek = oval(head, blush, side * 0.355, -0.096, 0.333, 0.082, 0.049, 0.018)
    cheek.rotation.y = side * 0.51
    return ear
  })
  oval(head, nose, 0, -0.068, 0.437, 0.044, 0.028, 0.027)
  for (const side of [-1, 1]) {
    tube(head, nose, [[0, -0.087, 0.448], [side * 0.009, -0.143, 0.443],
      [side * 0.055, -0.161, 0.437], [side * 0.087, -0.133, 0.432]], 0.008)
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
    const shoulder = new THREE.Vector3(side * 0.275, 0.48, 0.02)
    const restElbow = new THREE.Vector3(side * 0.49, 0.23, 0.04)
    const restHand = new THREE.Vector3(side * 0.47, -0.015, 0.15)
    const raisedElbow = new THREE.Vector3(side * 0.81, 0.94, 0.015)
    const raisedHand = new THREE.Vector3(side * 0.54, 1.46, 0.135)
    const hipElbow = new THREE.Vector3(side * 0.61, 0.23, 0.05)
    const hipHand = new THREE.Vector3(side * 0.335, 0.09, 0.23)
    const elbow = new THREE.Vector3()
    const hand = new THREE.Vector3()
    const upper = oval(torso, cream, 0, 0, 0, 1, 1, 1)
    const lower = oval(torso, cream, 0, 0, 0, 1, 1, 1)
    const cuff = oval(torso, side > 0 ? lemon : pink, 0, 0, 0, 0.098, 0.05, 0.096)
    if (side < 0) rounded(cuff, eyes, 0, 0, 0.95, 1.1, 1.05, 0.25, 0.1)
    const paw = oval(torso, cream, 0, 0, 0, 0.104, 0.128, 0.098)
    return (bend: number) => {
      const amount = Math.abs(bend)
      const raised = bend * side > 0
      elbow.lerpVectors(restElbow, raised ? raisedElbow : hipElbow, amount)
      hand.lerpVectors(restHand, raised ? raisedHand : hipHand, amount)
      limb(upper, shoulder, elbow, 0.101)
      limb(lower, elbow, hand, 0.085)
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
  renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30)
  camera.position.set(0, 2.65, 7)
  camera.lookAt(0, 1.43, 0)
  const key = new THREE.DirectionalLight(0xffedda, 2.6)
  key.position.set(-3, 5, 5)
  const fill = new THREE.DirectionalLight(0xe9d7ff, 0.65)
  fill.position.set(3, 2, 1)
  scene.add(new THREE.HemisphereLight(0xfff6eb, 0xa78cc3, 1.15), key, fill)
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
      const textures = new Set<THREE.Texture>()
      scene.traverse((item) => {
        if (!(item instanceof THREE.Mesh)) return
        geometries.add(item.geometry)
        for (const material of [item.material].flat()) {
          materials.add(material)
          if (material instanceof THREE.MeshStandardMaterial && material.bumpMap) textures.add(material.bumpMap)
        }
      })
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
      textures.forEach((texture) => texture.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
