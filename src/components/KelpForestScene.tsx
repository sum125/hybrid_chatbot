import { useEffect, useRef } from 'react'
import * as THREE from 'three'

const KELP_COUNT = 16

function makeGlowTexture(color: string) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, color)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

interface KelpStrand {
  mesh: THREE.Mesh
  basePositions: Float32Array
  phase: number
  bend: number
  speed: number
  rows: number
}

export function KelpForestScene({ className }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const FOG_COLOR = '#0c3a38'
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(FOG_COLOR)
    scene.fog = new THREE.Fog(FOG_COLOR, 3, 15)

    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 40)
    camera.position.set(0, -0.6, 6)
    camera.lookAt(0, 2.2, -4)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.AmbientLight(0x2a5a4f, 1.2))
    const top = new THREE.DirectionalLight(0xdcffe0, 1.1)
    top.position.set(1, 6, 2)
    scene.add(top)

    // --- kelp strands ---
    const kelpStrands: KelpStrand[] = []
    for (let i = 0; i < KELP_COUNT; i++) {
      const rows = 9
      const height = 7 + Math.random() * 4
      const width = 0.4 + Math.random() * 0.25
      const geo = new THREE.PlaneGeometry(width, height, 1, rows)
      const depth = -1 - Math.random() * 10
      const opacityByDepth = THREE.MathUtils.clamp(1.1 - Math.abs(depth) / 12, 0.25, 1)

      const colorNear = new THREE.Color('#3f7a4a')
      const colorFar = new THREE.Color('#12332c')
      const col = colorNear.clone().lerp(colorFar, Math.min(1, Math.abs(depth) / 11))

      const mat = new THREE.MeshLambertMaterial({
        color: col,
        transparent: true,
        opacity: opacityByDepth,
        side: THREE.DoubleSide,
        fog: true,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set((Math.random() - 0.5) * 14, -3.5, depth)
      mesh.geometry.translate(0, height / 2, 0) // pivot at the base
      scene.add(mesh)

      const posAttr = geo.attributes.position as THREE.BufferAttribute
      const basePositions = Float32Array.from(posAttr.array)

      kelpStrands.push({
        mesh,
        basePositions,
        phase: Math.random() * Math.PI * 2,
        bend: 0.35 + Math.random() * 0.35,
        speed: 0.35 + Math.random() * 0.25,
        rows,
      })
    }

    // --- light shaft (canvas-gradient sprite planes, additive) ---
    const shaftTexture = makeGlowTexture('rgba(230,255,225,0.9)')
    const shaftGroup = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: shaftTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.16 - i * 0.03,
        fog: false,
      })
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(6 + i * 2, 16), mat)
      plane.position.set(-1 + i * 0.8, 4, -3 - i * 1.5)
      plane.rotation.z = 0.15
      plane.rotation.x = -0.1
      shaftGroup.add(plane)
    }
    scene.add(shaftGroup)

    // --- glow orb (the "something glowing" in the reference) ---
    const orbGlowTex = makeGlowTexture('rgba(200,255,240,0.95)')
    const orbGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: orbGlowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    )
    orbGlow.scale.set(2.4, 2.4, 1)
    orbGlow.position.set(0.4, 1.6, -3)
    scene.add(orbGlow)

    const orbCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#eafff4', fog: false })
    )
    orbCore.position.copy(orbGlow.position)
    scene.add(orbCore)

    // --- drifting particles (specks / distant fish) ---
    const PARTICLE_COUNT = 140
    const particleGeo = new THREE.BufferGeometry()
    const particlePos = new Float32Array(PARTICLE_COUNT * 3)
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particlePos[i * 3] = (Math.random() - 0.5) * 16
      particlePos[i * 3 + 1] = -4 + Math.random() * 10
      particlePos[i * 3 + 2] = -1 - Math.random() * 12
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3))
    const particleMat = new THREE.PointsMaterial({
      color: '#cfffe8',
      size: 0.045,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    })
    const particles = new THREE.Points(particleGeo, particleMat)
    scene.add(particles)

    let raf = 0
    const clock = new THREE.Clock()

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

      // sway kelp: bend increases toward the tip, recomputed from the
      // stored base positions each frame (no drift accumulation).
      for (const strand of kelpStrands) {
        const pos = strand.mesh.geometry.attributes.position as THREE.BufferAttribute
        const arr = pos.array as Float32Array
        const base = strand.basePositions
        const vertsPerRow = 2
        for (let row = 0; row <= strand.rows; row++) {
          const rowFactor = Math.pow(row / strand.rows, 1.6)
          const sway = Math.sin(t * strand.speed + strand.phase + row * 0.35) * strand.bend * rowFactor
          for (let c = 0; c < vertsPerRow; c++) {
            const idx = (row * vertsPerRow + c) * 3
            arr[idx] = base[idx] + sway
          }
        }
        pos.needsUpdate = true
      }

      shaftGroup.rotation.z = 0.15 + Math.sin(t * 0.08) * 0.02
      const orbPulse = 1 + Math.sin(t * 1.4) * 0.12
      orbGlow.scale.set(2.4 * orbPulse, 2.4 * orbPulse, 1)

      const posAttr = particles.geometry.attributes.position as THREE.BufferAttribute
      const arr = posAttr.array as Float32Array
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        arr[i * 3 + 1] += 0.006
        arr[i * 3] += Math.sin(t * 0.5 + i) * 0.0015
        if (arr[i * 3 + 1] > 6) arr[i * 3 + 1] = -4
      }
      posAttr.needsUpdate = true

      camera.position.x = Math.sin(t * 0.06) * 0.3
      camera.lookAt(0, 2.2, -4)

      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.dispose()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.forEach((m) => m.dispose())
        }
      })
      shaftTexture.dispose()
      orbGlowTex.dispose()
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [])

  return <div ref={mountRef} className={className ?? 'kelp-scene'} aria-hidden="true" />
}