import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { loadOtterModel } from '../otter/loadOtterModel'
import { applyShellPolish } from '../otter/applyShellPolish'

export type OtterMood = 'idle' | 'listening' | 'empathy' | 'healing' | 'calm'

interface NodeRest {
  node: THREE.Object3D
  quaternion: THREE.Quaternion
  position: THREE.Vector3
  scale: THREE.Vector3
}

const deg = (d: number) => (d * Math.PI) / 180

/** Everything here is a starting point, not a final answer — these numbers
 *  were picked without being able to see the live render, so the angles
 *  are guesses at plausible arm/eye motion. Expect to nudge the `deg(...)`
 *  values below once you can see it move in the browser. */
function applyPose(rest: Record<string, NodeRest>, mood: OtterMood, t: number) {
  const idleBob = Math.sin(t * 1.2) * 0.02
  const idleSway = Math.sin(t * 0.9) * deg(1.5)

  // How much of the "reach up and hold your own face" pose is active.
  const empathyAmount = mood === 'empathy' ? 1 : 0
  // How much of the relaxed, paws-down, gentle-sway pose is active.
  const healingAmount = mood === 'healing' ? 1 : 0
  // Dampens idle motion so the otter reads as "sitting still and present"
  // rather than bobbing along, during the safety hand-off.
  const stillness = mood === 'calm' ? 0.12 : 1

  const bobY = mood === 'empathy' ? 0 : idleBob * stillness * (mood === 'healing' ? 0.6 : 1)
  if (rest.__root) {
    rest.__root.node.position.y = rest.__root.position.y + bobY
  }

  // --- head ---
  const head = rest.head
  if (head) {
    let x = 0
    let z = idleSway * stillness
    if (mood === 'listening') x = deg(6)
    if (mood === 'empathy') x = deg(10)
    if (mood === 'healing') z += deg(2)
    head.node.quaternion.copy(head.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z)))
  }

  // --- eyes: open by default, close for empathy, soft/slow blink otherwise ---
  const blinkPhase = (t * 0.55) % 1
  const idleBlink = blinkPhase > 0.94 ? 0.15 : 1
  const eyeOpenAmount = mood === 'empathy' ? 0.1 : mood === 'calm' ? 1 : idleBlink
  for (const key of ['eye_left', 'eye_right', 'eye_glint_left', 'eye_glint_right'] as const) {
    const eye = rest[key]
    if (!eye) continue
    eye.node.scale.set(eye.scale.x, eye.scale.y * eyeOpenAmount, eye.scale.z)
  }

  // --- cheeks: a soft warmth pulse during empathy / healing ---
  for (const key of ['cheek_left', 'cheek_right'] as const) {
    const cheek = rest[key]
    if (!cheek) continue
    const pulse = 1 + Math.sin(t * 2.4) * 0.04 * (empathyAmount + healingAmount)
    cheek.node.scale.set(cheek.scale.x * pulse, cheek.scale.y * pulse, cheek.scale.z * pulse)
  }

  // --- arms + paws: rest at chest, rise to cover face for empathy ---
  const armPairs: Array<['upper_arm_left' | 'upper_arm_right', 'paw_left' | 'paw_right', number]> = [
    ['upper_arm_left', 'paw_left', 1],
    ['upper_arm_right', 'paw_right', -1],
  ]
  for (const [armKey, pawKey, side] of armPairs) {
    const arm = rest[armKey]
    const paw = rest[pawKey]
    if (arm) {
      const raise = deg(-95) * empathyAmount
      const inward = deg(18) * side * empathyAmount
      const restSway = mood === 'healing' ? Math.sin(t * 1.1 + side) * deg(2) * healingAmount : 0
      arm.node.quaternion
        .copy(arm.quaternion)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(raise, 0, inward + restSway)))
    }
    if (paw) {
      const curl = deg(-35) * empathyAmount
      paw.node.quaternion.copy(paw.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(curl, 0, 0)))
    }
  }

  // --- tail: gentle continuous wave, quieted during empathy/calm ---
  const tailAmp = deg(6) * (mood === 'empathy' ? 0.25 : stillness) * (mood === 'healing' ? 1.3 : 1)
  for (let i = 0; i < 6; i++) {
    const seg = rest[`tail_seg_${i}`]
    if (!seg) continue
    const phase = t * 1.8 - i * 0.5
    seg.node.quaternion
      .copy(seg.quaternion)
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.sin(phase) * tailAmp, 0)))
  }
}

export function OtterMascot({ mood, className }: { mood: OtterMood; className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const moodRef = useRef(mood)
  moodRef.current = mood

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let cancelled = false
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 1.1))
    const key = new THREE.DirectionalLight(0xffffff, 2.0)
    key.position.set(3, 6, 4)
    scene.add(key)

    let raf = 0
    const clock = new THREE.Clock()
    const restMap: Record<string, NodeRest> = {}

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
      const t = clock.getElapsedTime()
      applyPose(restMap, moodRef.current, t)
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    loadOtterModel()
      .then((gltf) => {
        if (cancelled) return
        const otterRoot = gltf.scene.clone(true)
        scene.add(otterRoot)
        applyShellPolish(otterRoot)

        restMap.__root = {
          node: otterRoot,
          position: otterRoot.position.clone(),
          quaternion: otterRoot.quaternion.clone(),
          scale: otterRoot.scale.clone(),
        }

        const NAMES = [
          'head',
          'eye_left',
          'eye_right',
          'eye_glint_left',
          'eye_glint_right',
          'cheek_left',
          'cheek_right',
          'upper_arm_left',
          'upper_arm_right',
          'paw_left',
          'paw_right',
          'tail_seg_0',
          'tail_seg_1',
          'tail_seg_2',
          'tail_seg_3',
          'tail_seg_4',
          'tail_seg_5',
        ]
        for (const name of NAMES) {
          const node = otterRoot.getObjectByName(name)
          if (node) {
            restMap[name] = {
              node,
              position: node.position.clone(),
              quaternion: node.quaternion.clone(),
              scale: node.scale.clone(),
            }
          }
        }

        const box = new THREE.Box3().setFromObject(otterRoot)
        const sphere = box.getBoundingSphere(new THREE.Sphere())
        const dist = (sphere.radius / Math.tan((camera.fov * Math.PI) / 360)) * 1.6
        camera.position.copy(sphere.center).add(new THREE.Vector3(0.5, 0.35, 1).normalize().multiplyScalar(dist))
        camera.lookAt(sphere.center)
      })
      .catch((err) => {
        console.error('Failed to load otter model', err)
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

  return <div ref={mountRef} className={className} aria-label="상담 캐릭터, 대화 상태에 따라 움직임" role="img" />
}
