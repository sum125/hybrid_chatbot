import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { loadOtterModel } from '../otter/loadOtterModel'
import { applyShellPolish } from '../otter/applyShellPolish'

/** Imperative handle exposed via ref — lets a parent screen trigger a
 *  camera move (e.g. "turn around to a back view") outside of the normal
 *  mount-time settle sequence, without tearing down and reloading the
 *  whole three.js scene. */
export interface OtterStageHandle {
  /** Eases the camera around to look at the otter from behind, as if it
   *  had turned to swim away. Safe to call before the model has finished
   *  loading — it's a no-op until then. */
  turnAway: (durationMs?: number) => void
}

/** Small interactive 3D viewer: loads the designed counselor-otter GLB
 *  model, neutral studio lighting, slow autorotate until the user drags.
 *  Pass `focusNodes` to frame the camera on a specific sub-part (e.g. the
 *  shell) instead of the whole otter — the rest of the model still renders,
 *  the camera just zooms tighter on that region.
 *  Pass `settleDelayMs` to have the otter stop auto-rotating and ease to a
 *  front-facing pose after that many ms (used on the onboarding screen so
 *  it settles right as the card appears). Omit it to keep the idle
 *  autorotate running indefinitely, as on the welcome/archive screens.
 *  Attach a ref to call `turnAway()` later (e.g. once the person submits
 *  the onboarding form and the otter should swim off). */
export const OtterStage = forwardRef<
  OtterStageHandle,
  {
    className?: string
    focusNodes?: string[]
    settleDelayMs?: number
    settleDurationMs?: number
    /** Which GLB to load — defaults to the counselor otter. Pass e.g.
     *  `loadShellModel` to reuse this same viewer for a different model. */
    modelLoader?: () => Promise<GLTF>
    /** Forwarded to applyShellPolish: which mesh(es) get the polish material.
     *  Omit for the otter's named shell sub-parts, or pass 'all' for a
     *  standalone single-mesh model like Shell01. */
    polishTargets?: string[] | 'all'
    ariaLabel?: string
    /** Set false to load already facing front and stay put (no idle spin) —
     *  e.g. the archive shell, which reads better held still. Defaults to
     *  true (slow autorotate until the user drags), matching every other
     *  use of this viewer. */
    autoRotate?: boolean
    /** Camera direction (from the model's center) used as the still "front"
     *  pose when autoRotate is false. Defaults to the otter's own front
     *  angle — override for models with a different shape/orientation
     *  (e.g. the archive shell, which is wide on top and tapers to a point,
     *  so the otter's default angle looks down onto its top face instead
     *  of a level front view). */
    viewDirection?: [number, number, number]
  }
>(function OtterStage(
  {
    className,
    focusNodes,
    settleDelayMs,
    settleDurationMs = 500,
    modelLoader,
    polishTargets,
    ariaLabel,
    autoRotate = true,
    viewDirection,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement>(null)
  // Populated once the model has loaded; turnAway() just delegates here.
  const apiRef = useRef<OtterStageHandle | null>(null)

  useImperativeHandle(ref, () => ({
    turnAway: (durationMs) => apiRef.current?.turnAway(durationMs),
  }))

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let cancelled = false
    let isSettling = false
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 1.0))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(4, 7, 5)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xfff4e6, 0.5)
    fill.position.set(-5, 3, -4)
    scene.add(fill)

    let controls: OrbitControls | null = null
    let raf = 0
    let settleRaf = 0
    let settleTimeout = 0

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
      // while manually tweening the camera to a settled pose, skip
      // controls.update() so it doesn't fight our lerp
      if (!isSettling) controls?.update()
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    // Shared by both the mount-time "settle to front" sequence and the
    // externally-triggered turnAway() — eases the camera from wherever it
    // currently is to `dir` (a unit vector from the otter's center),
    // always keeping the otter in frame.
    function easeCameraTo(
      sphere: THREE.Sphere,
      dist: number,
      dir: THREE.Vector3,
      durationMs: number,
    ) {
      if (!controls) return
      controls.autoRotate = false
      isSettling = true
      cancelAnimationFrame(settleRaf)

      const startPos = camera.position.clone()
      const endPos = sphere.center.clone().addScaledVector(dir, dist)
      const startTime = performance.now()
      const ease = (t: number) => 1 - Math.pow(1 - t, 3)

      const step = (now: number) => {
        if (cancelled) return
        const t = Math.min(1, (now - startTime) / durationMs)
        camera.position.lerpVectors(startPos, endPos, ease(t))
        camera.lookAt(sphere.center)
        if (t < 1) {
          settleRaf = requestAnimationFrame(step)
        } else {
          isSettling = false
          controls?.update()
        }
      }
      settleRaf = requestAnimationFrame(step)
    }

    ;(modelLoader ?? loadOtterModel)()
      .then((gltf) => {
        if (cancelled) return
        const otterRoot = gltf.scene.clone(true)
        scene.add(otterRoot)
        applyShellPolish(otterRoot, polishTargets)

        // Frame either the whole otter, or — if focusNodes was given —
        // just that sub-region (e.g. the shell), zoomed in tighter.
        let framingBox: THREE.Box3
        if (focusNodes && focusNodes.length > 0) {
          framingBox = new THREE.Box3()
          let found = false
          for (const name of focusNodes) {
            const node = otterRoot.getObjectByName(name)
            if (node) {
              framingBox.expandByObject(node)
              found = true
            }
          }
          if (!found) framingBox.setFromObject(otterRoot)
        } else {
          framingBox = new THREE.Box3().setFromObject(otterRoot)
        }

        const sphere = framingBox.getBoundingSphere(new THREE.Sphere())
        const zoomPadding = focusNodes && focusNodes.length > 0 ? 1.6 : 1.5
        const dist = (sphere.radius / Math.tan((camera.fov * Math.PI) / 360)) * zoomPadding
        const startDir = autoRotate
          ? new THREE.Vector3(0.9, 0.2, 1.25)
          : new THREE.Vector3(...(viewDirection ?? [0, 0.32, 1]))
        camera.position.copy(sphere.center).add(startDir.normalize().multiplyScalar(dist))

        controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.dampingFactor = 0.08
        controls.target.copy(sphere.center)
        controls.autoRotate = autoRotate
        controls.autoRotateSpeed = 1.6
        controls.enableZoom = false
        controls.enablePan = false
        controls.addEventListener('start', () => {
          if (controls) controls.autoRotate = false
        })
        controls.update()

        // Now that we have sphere/dist, expose the imperative turnAway()
        // — swings the camera around behind the otter, as if it turned to
        // swim off. Callers pair this with their own CSS exit animation.
        apiRef.current = {
          turnAway(durationMs = 650) {
            const backDir = new THREE.Vector3(0, 0.28, -1).normalize()
            easeCameraTo(sphere, dist, backDir, durationMs)
          },
        }

        // Settle: stop the idle rotation and ease the camera to a
        // front-facing pose, timed to land exactly when the onboarding
        // card animates in. Only runs if settleDelayMs was passed in.
        if (settleDelayMs !== undefined) {
          settleTimeout = window.setTimeout(() => {
            const frontDir = new THREE.Vector3(0, 0.32, 1).normalize()
            easeCameraTo(sphere, dist, frontDir, settleDurationMs)
          }, settleDelayMs)
        }
      })
      .catch((err) => {
        console.error('Failed to load otter model', err)
      })

    return () => {
      cancelled = true
      apiRef.current = null
      window.clearTimeout(settleTimeout)
      cancelAnimationFrame(raf)
      cancelAnimationFrame(settleRaf)
      ro.disconnect()
      controls?.dispose()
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
  }, [focusNodes, settleDelayMs, settleDurationMs, modelLoader, polishTargets, autoRotate, viewDirection])

  return <div ref={mountRef} className={className} aria-label={ariaLabel ?? '상담 캐릭터 3D 미리보기'} role="img" />
})