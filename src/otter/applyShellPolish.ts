import * as THREE from 'three'
import { getPolishLevel } from '../archive'

const SHELL_NODE_NAMES = [
  'shell_band',
  'shell_hinge',
  'shell_petal_0',
  'shell_petal_1',
  'shell_petal_2',
  'shell_petal_3',
  'shell_petal_4',
  'shell_petal_5',
  'shell_petal_6',
  'shell_petal_7',
]

const DULL_COLOR = new THREE.Color('#7a6a57')
const POLISHED_COLOR = new THREE.Color('#f6c9d9') // 다 닦였을 때 도는 펄 핑크

// shells.png 레퍼런스 속 왼쪽 위에 몰려있던 얼룩덜룩한 먼지 자국을 절차적으로 흉내낸 텍스처.
// baseImage가 있으면(Shell01처럼 원본 텍스처가 있는 모델) 그 위에 먼지만 얹고, 색조는
// material.color 쪽에서 곱셈으로 입힘. baseImage가 없으면(원래 텍스처 없는 오터 조개 파츠)
// 단색 배경을 직접 구워 넣음.
// dustAmount(0~1)가 클수록 먼지 자국이 진하게 나오고, 0이면 매끈함.
function createShellTexture(
  baseImage: CanvasImageSource | null,
  fallbackColor: THREE.Color,
  dustAmount: number
): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  if (baseImage) {
    ctx.drawImage(baseImage, 0, 0, size, size)
  } else {
    ctx.fillStyle = `#${fallbackColor.getHexString()}`
    ctx.fillRect(0, 0, size, size)
  }

  if (dustAmount > 0.01) {
    // 레퍼런스처럼 전체에 고르게가 아니라, 몇 군데 얼룩 클러스터로 몰아서 뿌림
    const clusterCount = 3 + Math.floor(Math.random() * 2)
    for (let c = 0; c < clusterCount; c++) {
      const cx = Math.random() * size
      const cy = Math.random() * size * 0.65 // 위쪽에 살짝 더 몰리게
      const speckleCount = 10 + Math.floor(Math.random() * 14)
      for (let i = 0; i < speckleCount; i++) {
        const angle = Math.random() * Math.PI * 2
        const dist = Math.random() * 18
        const x = cx + Math.cos(angle) * dist
        const y = cy + Math.sin(angle) * dist
        const r = 0.6 + Math.random() * 1.8
        const isLight = Math.random() > 0.35
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = isLight
          ? `rgba(255, 255, 255, ${(0.35 + Math.random() * 0.3) * dustAmount})`
          : `rgba(40, 32, 26, ${(0.25 + Math.random() * 0.25) * dustAmount})`
        ctx.fill()
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

// nodeNames: 'all'이면 root 아래 모든 메시에 적용(Shell01처럼 단일 메시 모델용).
// 생략하면 기존 오터 모델 안의 조개 파츠 이름 목록(SHELL_NODE_NAMES)을 씀.
export async function applyShellPolish(root: THREE.Object3D, nodeNames: string[] | 'all' = SHELL_NODE_NAMES) {
  const polish = await getPolishLevel()

  const targets: THREE.Mesh[] = []
  if (nodeNames === 'all') {
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) targets.push(node)
    })
  } else {
    for (const name of nodeNames) {
      const node = root.getObjectByName(name)
      if (node instanceof THREE.Mesh) targets.push(node)
    }
  }

  for (const node of targets) {
    if (!node.material) continue

    const base = node.material as THREE.MeshStandardMaterial
    const baseColor = DULL_COLOR.clone().lerp(POLISHED_COLOR, polish)
    const baseImage = (base.map?.image ?? null) as CanvasImageSource | null

    // MeshPhysicalMaterial로 승격해서 iridescence(진주광택)를 씀
    const mat = new THREE.MeshPhysicalMaterial({
      map: createShellTexture(baseImage, baseColor, 1 - polish),
      // baseImage가 있으면 그 위에 dull→pearl 색조를 곱셈으로 입히고, 없으면(색을 map에
      // 이미 구워 넣은 경우) 흰색으로 둬서 이중 곱셈을 막음.
      color: baseImage ? baseColor : 0xffffff,
      roughness: THREE.MathUtils.lerp(0.9, 0.18, polish),
      metalness: 0, // 금속성은 끄고 대신 iridescence로 광택 표현
      clearcoat: THREE.MathUtils.lerp(0, 1, polish),
      clearcoatRoughness: 0.1,
      iridescence: THREE.MathUtils.lerp(0, 0.9, polish), // 다 닦였을 때만 펄 광택이 살아남
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [100, 400],
    })
    node.material = mat
  }
}
