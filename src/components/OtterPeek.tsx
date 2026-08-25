import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const PEEK_MODEL_URL = '/otter-in-water-peeking.glb'

let cachedPeekModel: ReturnType<GLTFLoader['loadAsync']> | null = null
function loadPeekModel() {
  if (!cachedPeekModel) {
    cachedPeekModel = new GLTFLoader().loadAsync(PEEK_MODEL_URL)
  }
  return cachedPeekModel
}

function easeOutBack(x: number) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

const IN_MS = 480
const HOLD_MS = 2400
const OUT_MS = 420

/** A small cameo appearance: the model scales in with a little overshoot
 *  (like popping up out of the water), holds with a faint bob, then scales
 *  back down and calls `onDone`. Purely decorative — not interactive. */
export function OtterPeek({ onDone }: { onDone: () => void }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let cancelled = false
    let signaledDone = false
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ecff, 1.1))
    const key = new THREE.DirectionalLight(0xffffff, 2.0)
    key.position.set(3, 5, 5)
    scene.add(key)

    let raf = 0
    let root: THREE.Object3D | null = null
    let startTime = 0

    const fit = () => {
      const w = mount.clientWidth || 1
      const h = mount.clientHeight || 1
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(mount)

    const loop = () => {
      if (root) {
        const elapsed = performance.now() - startTime
        let scale: number

        if (elapsed < IN_MS) {
          scale = easeOutBack(Math.min(elapsed / IN_MS, 1))
        } else if (elapsed < IN_MS + HOLD_MS) {
          scale = 1 + Math.sin((elapsed - IN_MS) / 420) * 0.015
        } else if (elapsed < IN_MS + HOLD_MS + OUT_MS) {
          const p = (elapsed - IN_MS - HOLD_MS) / OUT_MS
          scale = 1 - p
        } else {
          scale = 0
          if (!signaledDone) {
            signaledDone = true
            onDoneRef.current()
          }
        }

        root.scale.setScalar(Math.max(scale, 0.0001))
      }
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    loadPeekModel()
      .then((gltf) => {
        if (cancelled) return
        root = gltf.scene.clone(true)
        root.scale.setScalar(0.0001)
        scene.add(root)
        startTime = performance.now()

        const box = new THREE.Box3().setFromObject(root)
        const sphere = box.getBoundingSphere(new THREE.Sphere())
        const dist = (sphere.radius / Math.tan((camera.fov * Math.PI) / 360)) * 1.5
        camera.position.copy(sphere.center).add(new THREE.Vector3(0, 0.25, 1).normalize().multiplyScalar(dist))
        camera.lookAt(sphere.center)
      })
      .catch((err) => {
        console.error('Failed to load peeking otter', err)
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.dispose()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.forEach((m) => m.dispose())
        }
      })
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [])

  return <div ref={mountRef} className="otter-peek-stage" aria-hidden="true" />
}
