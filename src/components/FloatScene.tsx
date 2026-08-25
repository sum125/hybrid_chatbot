import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const ATTACH_OFFSET = new THREE.Vector3(1.3, 0, -0.15) // 라프트/이탈 해달 모델이 아직 로드되기 전에만 쓰는 임시 대체 위치
const CHAIN_SPACING = 2 // 라프트 해달들 사이의 실제 간격(모델 원본 좌표 기준 측정값). 대열 끝에 이만큼 더 이어붙임
const SNAP_RADIUS = 3.2 // 이 거리 안에서 놓으면 붙음. 너무 안 붙으면 값을 키우기
const ATTACH_HOLD_MS = 5 * 60 * 1000 // 붙어있는 유지 시간 (5분)
const STRAY_IDLE_MODEL = '/otter-single.glb'      // ← 추가
const STRAY_ATTACHED_MODEL = '/otter-left-hand.glb' // 새 해달은 대열보다 더 바깥쪽(+x)에 있으므로, 안쪽(-x)으로 손을 뻗어야 라프트의 빈 손과 만남
const AMBIENT_SOUND_URL = '/ambient-water.mp3' // ← 추가
const AMBIENT_VOLUME = 0.35   
const MODEL_URL = '/otters-reaching-hands.obj'
const MTL_URL = '/otters-reaching-hands.mtl'

// 라프트 유영: 각도+속도 기반으로 떠다니다가, 클릭하면 방향을 확 틀어줌
const RAFT_SPEED = 0.35 // 초당 이동 거리(월드 단위)
const RAFT_LEASH = 3.2 // 원점에서 이만큼 벗어나면 서서히 안쪽으로 방향을 틀어 화면 밖으로 안 나가게 함
const RAFT_TURN_LERP = 0.02 // heading이 목표 각도로 수렴하는 속도(매 프레임 비율) — 작을수록 느긋하게 돎
const RAFT_WANDER_MIN_S = 3 // 이 정도 간격으로
const RAFT_WANDER_MAX_S = 7 // 저절로도 살짝씩 방향을 바꿈 (사이 랜덤)

// -π~π 범위를 넘나드는 각도끼리 항상 "더 가까운 쪽"으로 보간
function lerpAngle(from: number, to: number, t: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI
  if (diff < -Math.PI) diff += Math.PI * 2
  return from + diff * t
}

const waterUniforms = {
  uTime: { value: 0 },
  uColorDeep: { value: new THREE.Color('#1565c0') },
  uColorShallow: { value: new THREE.Color('#6fe3f5') },
  uColorFoam: { value: new THREE.Color('#ffffff') },
}

function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColorDeep;
      uniform vec3 uColorShallow;
      uniform vec3 uColorFoam;

      vec2 hash(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
      }
      float noise(vec2 p) {
        const float K1 = 0.366025404;
        const float K2 = 0.211324865;
        vec2 i = floor(p + (p.x + p.y) * K1);
        vec2 a = p - i + (i.x + i.y) * K2;
        vec2 o = (a.x > a.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec2 b = a - o + K2;
        vec2 c = a - 1.0 + 2.0 * K2;
        vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
        vec3 n = h * h * h * h * vec3(dot(a, hash(i + 0.0)), dot(b, hash(i + o)), dot(c, hash(i + 1.0)));
        return dot(n, vec3(70.0));
      }
      float fbm(vec2 p) {
        float f = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 5; i++) {
          f += amp * noise(p);
          p *= 2.02;
          amp *= 0.55;
        }
        return f;
      }

      void main() {
        vec2 p = vUv * 10.0;
        float t = uTime * 0.18;

        float base = fbm(p + vec2(t, -t * 0.6));
        float ripple = fbm(p * 2.3 - vec2(-t * 1.3, t * 0.9));
        float caustic = fbm(p * 4.5 + vec2(t * 0.7, t * 1.1));

        float depthMix = smoothstep(-0.5, 0.6, base + ripple * 0.4);
        vec3 col = mix(uColorDeep, uColorShallow, depthMix);

        float causticGlow = smoothstep(0.25, 0.75, caustic);
        col = mix(col, uColorFoam, causticGlow * 0.5);

        float sparkle = smoothstep(0.74, 0.9, fbm(p * 9.0 + t * 2.0));
        col = mix(col, uColorFoam, sparkle * 0.75);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

const RIPPLE_NAMES = ['ripple_ring_0', 'ripple_ring_1', 'ripple_ring_2']
const STRAY_MODEL_HIDDEN_NAMES = ['water_surface', ...RIPPLE_NAMES] // 이탈 해달 GLB에 딸려 오는, 필요 없는 물 표면/파문 메시
const VIEW_HALF_HEIGHT = 4.2 // world units visible top-to-bottom, tune to zoom in/out

export type FloatSceneHandle = {
  toggleMute: () => void
  isMuted: () => boolean
}

export const FloatScene = forwardRef<FloatSceneHandle, { className?: string }>(function FloatScene(
  { className },
  ref
) {
  const mountRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const soundRef = useRef<THREE.Audio | null>(null)
  const mutedRef = useRef(false)

  useImperativeHandle(ref, () => ({
    toggleMute: () => {
      mutedRef.current = !mutedRef.current
      soundRef.current?.setVolume(mutedRef.current ? 0 : AMBIENT_VOLUME)
    },
    isMuted: () => mutedRef.current,
  }))

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    const tooltipEl = tooltipRef.current

    let cancelled = false
    const scene = new THREE.Scene()

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
    camera.position.set(0, 10, 0.001)
    camera.lookAt(0, 0, 0)

        // 앰비언트 사운드: 카메라에 리스너를 달고 루프 재생, 볼륨은 0에서 서서히 올림
    const listener = new THREE.AudioListener()
    camera.add(listener)
    const sound = new THREE.Audio(listener)
    soundRef.current = sound
    const audioLoader = new THREE.AudioLoader()
    audioLoader.load(
      AMBIENT_SOUND_URL,
      (buffer) => {
        if (cancelled) return
        sound.setBuffer(buffer)
        sound.setLoop(true)
        sound.setVolume(0)
        sound.play()
        const fadeStart = performance.now()
        const fadeMs = 1800
        const fadeStep = (now: number) => {
          if (cancelled) return
          const t = Math.min(1, (now - fadeStart) / fadeMs)
          sound.setVolume((mutedRef.current ? 0 : AMBIENT_VOLUME) * t)
          if (t < 1) requestAnimationFrame(fadeStep)
        }
        requestAnimationFrame(fadeStep)
      },
      undefined,
      (err) => console.error('Failed to load ambient sound', err)
    )

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ecff, 1.2))
    const key = new THREE.DirectionalLight(0xffffff, 1.8)
    key.position.set(2, 8, 3)
    scene.add(key)

    const waterMat = createWaterMaterial()
    const water = new THREE.Mesh(new THREE.PlaneGeometry(60, 60, 1, 1), waterMat)
    water.rotation.x = -Math.PI / 2
    scene.add(water)

    let raf = 0
    const clock = new THREE.Clock()
    const raft = new THREE.Group()
    scene.add(raft)
    let raftHeading = Math.random() * Math.PI * 2
    let raftHeadingTarget = raftHeading
    let raftLastT = 0
    let nextWanderT = RAFT_WANDER_MIN_S + Math.random() * (RAFT_WANDER_MAX_S - RAFT_WANDER_MIN_S)
    const rippleGroup = new THREE.Group()
    scene.add(rippleGroup)
    const rippleMeshes: THREE.Mesh[] = []
    let raftPawRight: THREE.Object3D | null = null
    let raftLastHeadMesh: THREE.Mesh | null = null
    let raftEndHeadLocal: THREE.Vector3 | null = null // 대열 끝(막내) 해달의 head가 raft 로컬 좌표에서 어디인지 (한 번만 계산)
    let strayHeadLocalOffset = new THREE.Vector3() // 현재 이탈 해달 모델에서, strayGroup 원점 기준 head 위치 (포즈 바뀔 때마다 갱신)
    // 이탈한 해달 + 물방울
const strayGroup = new THREE.Group()
const strayHome = new THREE.Vector3(3.2, 0, -2.4) // 초기 위치. 화면 밖으로 나가면 좌표 조절
strayGroup.position.copy(strayHome)
scene.add(strayGroup)

const BUBBLE_BASE_OPACITY = 0.22
const RIM_BASE_OPACITY = 0.55

const bubbleMat = new THREE.MeshPhysicalMaterial({
  color: 0xbfe9ff,
  transparent: true,
  opacity: BUBBLE_BASE_OPACITY,
  roughness: 0.25,
  // transmission을 세게 넣으면(이전 0.9) 안쪽 해달이 앞/뒤 두 굴절면을 거치면서 이중으로
  // 겹쳐 보이는(ghosting) 유리구슬 특유의 왜곡이 생김 — 낮춰서 반투명 코팅에 가깝게 조정.
  transmission: 0.25,
  thickness: 0.15,
  clearcoat: 1,
  side: THREE.DoubleSide,
})
const BUBBLE_RADIUS = 1.2 // 해달 실제 크기(약 2 유닛)를 감싸도록 여유 있게 잡은 값
const bubble = new THREE.Mesh(new THREE.SphereGeometry(BUBBLE_RADIUS, 32, 32), bubbleMat)
strayGroup.add(bubble)

const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: RIM_BASE_OPACITY })
const rim = new THREE.Mesh(new THREE.TorusGeometry(BUBBLE_RADIUS, 0.015, 8, 48), rimMat)
rim.rotation.x = Math.PI / 2
strayGroup.add(rim)

const tubeMat = new THREE.MeshStandardMaterial({ color: 0xd8c3a5 })
let tubeMesh: THREE.Mesh | null = null

let isDragging = false
let isAttached = false
let strayPhase = Math.random() * 10
let detachTimer: ReturnType<typeof setTimeout> | null = null

    // 세로로 좁은(모바일) 화면일수록 카메라가 보여주는 가로 폭이 좁아지는데, strayHome이
    // 고정된 값이면 화면 밖으로 밀려날 수 있음 — 항상 현재 보이는 범위 안쪽(여백 25%)으로 당겨줌.
    const VIEW_MARGIN = 0.75
    const clampToView = (pos: THREE.Vector3) => {
      pos.x = THREE.MathUtils.clamp(pos.x, camera.left * VIEW_MARGIN, camera.right * VIEW_MARGIN)
      pos.z = THREE.MathUtils.clamp(pos.z, -VIEW_HALF_HEIGHT * VIEW_MARGIN, VIEW_HALF_HEIGHT * VIEW_MARGIN)
    }

    const fit = () => {
      const w = mount.clientWidth || 1
      const h = mount.clientHeight || 1
      renderer.setSize(w, h)
      const aspect = w / h
      camera.left = -VIEW_HALF_HEIGHT * aspect
      camera.right = VIEW_HALF_HEIGHT * aspect
      camera.top = VIEW_HALF_HEIGHT
      camera.bottom = -VIEW_HALF_HEIGHT
      camera.updateProjectionMatrix()
      clampToView(strayHome)
      if (!isDragging && !isAttached) strayGroup.position.copy(strayHome)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(mount)
    const raycaster = new THREE.Raycaster()
const pointerNDC = new THREE.Vector2()
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const dragPoint = new THREE.Vector3()

function setPointerFromEvent(e: { clientX: number; clientY: number }) {
  const rect = renderer.domElement.getBoundingClientRect()
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
}

function onPointerDown(e: PointerEvent) {
  if (isAttached) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointerNDC, camera)
  if (raycaster.intersectObject(bubble, false).length > 0) {
    isDragging = true
    renderer.domElement.setPointerCapture(e.pointerId)
  }
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointerNDC, camera)
  if (raycaster.ray.intersectPlane(groundPlane, dragPoint)) {
    strayGroup.position.x = dragPoint.x
    strayGroup.position.z = dragPoint.z
  }
}

// OBJ/GLTF에서 불러온 메시는 mesh.position이 (0,0,0)이고 실제 좌표는 지오메트리에 그대로
// 박혀 있는 경우가 많아서, mesh.getWorldPosition()은 진짜 위치를 안 줌 (원점만 변환됨).
// 지오메트리의 바운딩박스 중심을 matrixWorld로 직접 변환해야 실제 시각적 위치가 나옴.
function meshWorldCenter(mesh: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  const m = mesh as THREE.Mesh
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
  out.copy(m.geometry.boundingBox!.getCenter(new THREE.Vector3()))
  return out.applyMatrix4(m.matrixWorld)
}

function getAttachPoint(): THREE.Vector3 {
  if (raftPawRight) {
    return meshWorldCenter(raftPawRight, new THREE.Vector3())
  }
  // 아직 라프트 모델이 다 안 불러와졌을 때 쓰는 예비값
  return raft.position
    .clone()
    .add(ATTACH_OFFSET.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), raft.rotation.y))
}

function onPointerUp(e: PointerEvent) {
  if (!isDragging) return
  isDragging = false
  renderer.domElement.releasePointerCapture(e.pointerId)

  const dist = strayGroup.position.distanceTo(getAttachPoint())

  if (dist <= SNAP_RADIUS) {
    isAttached = true
    setStrayModel(STRAY_ATTACHED_MODEL, 'paw_left') // ← 뻗은 자세로 교체
    if (tooltipEl) tooltipEl.style.opacity = '0'
    if (detachTimer) clearTimeout(detachTimer)
    
    detachTimer = setTimeout(() => {
      isAttached = false
      setStrayModel(STRAY_IDLE_MODEL, 'paw_right') // ← 다시 평상시 자세로
      const away = strayGroup.position.clone().sub(raft.position).normalize()
      strayGroup.position.add(away.multiplyScalar(1.4))
      clampToView(strayGroup.position)
      strayHome.copy(strayGroup.position)
      strayPhase = Math.random() * 10
      if (tooltipEl) tooltipEl.style.opacity = '1'
    }, ATTACH_HOLD_MS)
  } else {
    clampToView(strayGroup.position)
    strayHome.copy(strayGroup.position)
    strayPhase = Math.random() * 10
  }
}

// 라프트를 클릭하면 방향을 확 틀어줌. 이탈 해달(물방울) 드래그는 pointerdown/up이 따로
// 처리하니, 여긴 물방울을 클릭한 게 아닐 때만(그리고 드래그였을 땐 안 걸리게) 반응하게 함.
function onCanvasClick(e: MouseEvent) {
  if (isDragging) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointerNDC, camera)
  if (raycaster.intersectObject(bubble, false).length > 0) return // 물방울 쪽 클릭은 무시
  if (raycaster.intersectObject(raft, true).length > 0) {
    raftHeadingTarget = raftHeading + Math.PI * (0.5 + Math.random() * 0.5) * (Math.random() < 0.5 ? 1 : -1)
    nextWanderT = clock.getElapsedTime() + RAFT_WANDER_MIN_S + Math.random() * (RAFT_WANDER_MAX_S - RAFT_WANDER_MIN_S)
  }
}

renderer.domElement.style.touchAction = 'none'
renderer.domElement.addEventListener('pointerdown', onPointerDown)
renderer.domElement.addEventListener('pointermove', onPointerMove)
renderer.domElement.addEventListener('pointerup', onPointerUp)
renderer.domElement.addEventListener('click', onCanvasClick)

    const loop = () => {
      const t = clock.getElapsedTime()
      waterUniforms.uTime.value = t
      const dt = Math.min(t - raftLastT, 0.1) // 프레임 드랍 시 순간이동 방지
      raftLastT = t

      // 가끔 저절로 살짝 방향을 바꿔서 자연스럽게 유영 (클릭하면 onRaftClick에서 즉시 더 크게 틀어줌)
      if (t > nextWanderT) {
        raftHeadingTarget += (Math.random() - 0.5) * Math.PI * 0.6
        nextWanderT = t + RAFT_WANDER_MIN_S + Math.random() * (RAFT_WANDER_MAX_S - RAFT_WANDER_MIN_S)
      }
      // 원점에서 너무 멀어지면 서서히 안쪽으로 조향해서 화면 밖으로 안 나가게 함
      if (Math.hypot(raft.position.x, raft.position.z) > RAFT_LEASH) {
        raftHeadingTarget = Math.atan2(-raft.position.z, -raft.position.x)
      }

      raftHeading = lerpAngle(raftHeading, raftHeadingTarget, RAFT_TURN_LERP)
      raft.position.x += Math.cos(raftHeading) * RAFT_SPEED * dt
      raft.position.z += Math.sin(raftHeading) * RAFT_SPEED * dt
      raft.rotation.y = raftHeading
      raft.rotation.x = Math.sin(t * 0.5) * 0.025
      raft.rotation.z = Math.cos(t * 0.42) * 0.025

      rippleGroup.position.copy(raft.position)
      rippleMeshes.forEach((ring, i) => {
        const phase = (t * 0.25 + i * 0.33) % 1
        ring.scale.setScalar(1 + phase * 0.4)
        const mat = ring.material as THREE.MeshPhongMaterial
        mat.opacity = Math.max(0, 0.5 * (1 - phase))
      })
      if (isAttached) {
  strayGroup.rotation.y = raft.rotation.y
  if (raftEndHeadLocal) {
    // 대열 끝(막내) 해달의 head 자리에서, 같은 간격만큼 더 이어붙인 자리를 raft 로컬 좌표로 계산.
    // 그 자리에 새 해달의 head가 오도록 strayGroup(몸통 원점)을 역산 → 대열과 항상 나란히 정렬됨.
    const targetHeadLocal = raftEndHeadLocal.clone().add(new THREE.Vector3(CHAIN_SPACING, 0, 0))
    const targetGroupLocal = targetHeadLocal.sub(strayHeadLocalOffset)
    const targetWorld = raft.localToWorld(targetGroupLocal)
    strayGroup.position.lerp(targetWorld, 0.12)
  } else {
    // 모델이 아직 로드되기 전 임시 대체 위치
    const target = raft.position
      .clone()
      .add(ATTACH_OFFSET.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), raft.rotation.y))
    strayGroup.position.lerp(target, 0.12)
  }
} else if (!isDragging) {
  strayGroup.position.x = strayHome.x + Math.sin(t * 0.16 + strayPhase) * 0.35
  strayGroup.position.z = strayHome.z + Math.cos(t * 0.13 + strayPhase) * 0.35
  strayGroup.position.y = Math.sin(t * 0.8 + strayPhase) * 0.05
}

bubble.rotation.y = t * 0.15

// 물방울 터지는 연출: 부착되면 커지면서 투명해지다 사라지고, 떨어지면 원래대로 복귀
const bubbleTargetScale = isAttached ? 1.7 : 1
const bubbleTargetOpacity = isAttached ? 0 : BUBBLE_BASE_OPACITY
const rimTargetOpacity = isAttached ? 0 : RIM_BASE_OPACITY
const popLerp = 0.08
bubble.scale.setScalar(THREE.MathUtils.lerp(bubble.scale.x, bubbleTargetScale, popLerp))
rim.scale.setScalar(bubble.scale.x)
bubbleMat.opacity = THREE.MathUtils.lerp(bubbleMat.opacity, bubbleTargetOpacity, popLerp)
rimMat.opacity = THREE.MathUtils.lerp(rimMat.opacity, rimTargetOpacity, popLerp)
const bubbleVisible = bubbleMat.opacity > 0.01
bubble.visible = bubbleVisible
rim.visible = bubbleVisible

updateHandTube()

if (tooltipEl) {
  const projected = strayGroup.position.clone().project(camera)
  const w = mount.clientWidth
  const h = mount.clientHeight
  const x = (projected.x * 0.5 + 0.5) * w
  const y = (-projected.y * 0.5 + 0.5) * h
  tooltipEl.style.transform = `translate(${x}px, ${y - 70}px) translate(-50%, -100%)`
}

      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    const mtlLoader = new MTLLoader()
    mtlLoader.load(
      MTL_URL,
      (materials) => {
        if (cancelled) return
        materials.preload()

        const objLoader = new OBJLoader()
        objLoader.setMaterials(materials)
        objLoader.load(
          MODEL_URL,
          (object) => {
            if (cancelled) return

            const toMoveToRipples: THREE.Mesh[] = []
            object.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return
              if (child.name === 'water_surface') {
                child.visible = false
              } else if (RIPPLE_NAMES.includes(child.name)) {
                const mat = child.material as THREE.MeshPhongMaterial
                mat.transparent = true
                rippleMeshes.push(child)
                toMoveToRipples.push(child)
              } else if (child.name === 'paw_right') {
                raftPawRight = child // ← 추가: 라프트 체인의 진짜 빈 손 위치 참조
              } else if (child.name === 'head') {
                raftLastHeadMesh = child // 마지막(=대열 끝) 해달의 head. paw_right와 같은 순서 논리로 마지막 것이 막내
              }
            })
                        toMoveToRipples.forEach((mesh) => rippleGroup.attach(mesh))

            // The otters were modeled standing upright — rotate the whole
            // group onto its back so the belly/face faces the top-down
            // camera instead of the scalp.
            object.rotation.x = -Math.PI / 2

            raft.add(object)

            // Recenter the raft on its own local origin so the drift
            // animation orbits its middle, not one edge.
            const box = new THREE.Box3().setFromObject(object)
            const center = box.getCenter(new THREE.Vector3())
            object.position.sub(center)

            if (raftLastHeadMesh) {
              raft.updateMatrixWorld(true) // world 좌표를 정확히 구하려면 전체 계층의 matrixWorld가 최신이어야 함
              const headWorld = meshWorldCenter(raftLastHeadMesh, new THREE.Vector3())
              raftEndHeadLocal = raft.worldToLocal(headWorld) // raft 로컬 좌표로 변환 (중간에 그룹이 몇 겹이든 안전)
            }
          },
          undefined,
          (err) => console.error('Failed to load reaching-hands otters', err)
        )
      },
      undefined,
      (err) => console.error('Failed to load reaching-hands materials', err)
    )
    const glbCache = new Map<string, ReturnType<GLTFLoader['loadAsync']>>()
function loadGLB(url: string) {
  if (!glbCache.has(url)) glbCache.set(url, new GLTFLoader().loadAsync(url))
  return glbCache.get(url)!
}

let strayOtterObj: THREE.Object3D | null = null
let strayPawTip: THREE.Object3D | null = null // 현재 이탈 해달 모델에서, 튜브가 뻗어나갈 손끝 참조

function setStrayModel(url: string, pawName: 'paw_left' | 'paw_right') {
  loadGLB(url).then((gltf) => {
    if (cancelled) return
    if (strayOtterObj) strayGroup.remove(strayOtterObj)

    const otter = gltf.scene.clone(true)
    otter.rotation.x = -Math.PI / 2

    // GLB에 같이 딸려 온 물 표면/파문 메시 제거 (라프트 쪽 해달들에는 없는, 발밑 원판)
    const toRemove: THREE.Object3D[] = []
    otter.traverse((child) => {
      if (STRAY_MODEL_HIDDEN_NAMES.includes(child.name)) {
        toRemove.push(child)
        return
      }
      if (!(child instanceof THREE.Mesh)) return
      // 라프트 해달과 같은 Phong 셰이딩으로 맞춰서, PBR 재질 때문에 생기는 색감 차이를 없앰
      const toPhong = (mat: THREE.Material) => {
        const standard = mat as THREE.MeshStandardMaterial
        return new THREE.MeshPhongMaterial({
          color: standard.color,
          transparent: standard.transparent,
          opacity: standard.opacity,
        })
      }
      child.material = Array.isArray(child.material)
        ? child.material.map(toPhong)
        : toPhong(child.material)
    })
    toRemove.forEach((mesh) => {
      mesh.parent?.remove(mesh)
      if (mesh instanceof THREE.Mesh) {
        mesh.geometry.dispose()
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach((m) => m.dispose())
      }
    })

    strayGroup.add(otter)
    strayOtterObj = otter

    const box = new THREE.Box3().setFromObject(otter)
    const center = box.getCenter(new THREE.Vector3())
    center.sub(strayGroup.position) // strayGroup이 원점에서 옮겨간 만큼 보정 (이전에 고쳤던 그 버그 방지)
    otter.position.sub(center)

    const headMesh = otter.getObjectByName('head') as THREE.Mesh | undefined
    if (headMesh) {
      strayGroup.updateMatrixWorld(true) // world 좌표를 정확히 구하려면 전체 계층의 matrixWorld가 최신이어야 함
      const headWorld = meshWorldCenter(headMesh, new THREE.Vector3())
      strayHeadLocalOffset = strayGroup.worldToLocal(headWorld) // strayGroup 로컬 좌표로 변환 (중간에 그룹이 몇 겹이든 안전)
    }

    strayPawTip = otter.getObjectByName(pawName) ?? null
  }).catch((err) => console.error('Failed to load stray otter model', err))
}

function updateHandTube() {
  if (!isAttached || !strayPawTip || !raftPawRight) {
    if (tubeMesh) tubeMesh.visible = false
    return
  }
  const p1 = meshWorldCenter(strayPawTip, new THREE.Vector3())
  const p2 = meshWorldCenter(raftPawRight, new THREE.Vector3())
  const mid = p1.clone().lerp(p2, 0.5)
  mid.y = Math.max(p1.y, p2.y) + 0.05

  const curve = new THREE.CatmullRomCurve3([p1, mid, p2])
  const geo = new THREE.TubeGeometry(curve, 12, 0.045, 8, false)
  if (tubeMesh) {
    tubeMesh.geometry.dispose()
    tubeMesh.geometry = geo
    tubeMesh.visible = true
  } else {
    tubeMesh = new THREE.Mesh(geo, tubeMat)
    scene.add(tubeMesh)
  }
}

setStrayModel(STRAY_IDLE_MODEL, 'paw_right')

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      ro.disconnect()
       renderer.domElement.removeEventListener('pointerdown', onPointerDown)  // ← 추가
  renderer.domElement.removeEventListener('pointermove', onPointerMove)  // ← 추가
  renderer.domElement.removeEventListener('pointerup', onPointerUp)      // ← 추가
  renderer.domElement.removeEventListener('click', onCanvasClick)
  if (detachTimer) clearTimeout(detachTimer)          
      if (sound.isPlaying) sound.stop()   // ← 추가
      camera.remove(listener)             // ← 추가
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

    return (
    <div className={className ?? 'float-scene'} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={mountRef}
        className="float-scene-canvas"
        aria-label="화면 전체를 떠다니는, 손을 맞잡은 해달들과 이탈한 해달 한 마리"
        role="img"
      />
      <div ref={tooltipRef} className="float-stray-hint">
        물방울로 해달이 떠내려가지 않게
        <br />
        드래그하여 붙여주세요
      </div>
    </div>
  )
})