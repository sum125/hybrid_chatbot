import * as THREE from 'three'

/**
 * Builds the "결" counselor otter character group. Geometry mirrors the
 * approved 3D design (otter.html) exactly — do not restyle here; swap
 * materials/colors only if the design itself changes.
 */
export function buildOtter(): THREE.Group {
  const otter = new THREE.Group()
  otter.name = 'counselor_otter'

  const fur = new THREE.MeshStandardMaterial({ color: '#EDE3D0', roughness: 0.85, metalness: 0.02 })
  const furDark = new THREE.MeshStandardMaterial({ color: '#B8A688', roughness: 0.85, metalness: 0.02 })
  const nose = new THREE.MeshStandardMaterial({ color: '#2B211A', roughness: 0.4, metalness: 0.1 })
  const blush = new THREE.MeshStandardMaterial({ color: '#E7A98F', roughness: 0.7, metalness: 0.0 })
  const shellMat = new THREE.MeshStandardMaterial({ color: '#C9A876', roughness: 0.55, metalness: 0.08 })
  const shellRidge = new THREE.MeshStandardMaterial({ color: '#5C4A3A', roughness: 0.55, metalness: 0.05 })
  const glintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 })

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 8, 20), fur)
  body.name = 'body'
  body.scale.set(1.0, 1.0, 0.82)
  body.position.set(0, 0.62, -0.02)
  otter.add(body)

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), furDark)
  belly.name = 'belly'
  belly.scale.set(0.9, 1.0, 0.55)
  belly.position.set(0, 0.55, 0.28)
  otter.add(belly)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 40, 32), fur)
  head.name = 'head'
  head.scale.set(1.15, 0.92, 0.98)
  head.position.set(0, 1.38, 0.02)
  otter.add(head)

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 22), furDark)
  muzzle.name = 'muzzle'
  muzzle.scale.set(1.35, 0.62, 0.85)
  muzzle.position.set(0, 1.2, 0.46)
  otter.add(muzzle)

  ;[-1, 1].forEach((side) => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), fur)
    pad.name = side < 0 ? 'whisker_pad_left' : 'whisker_pad_right'
    pad.scale.set(0.85, 0.75, 0.85)
    pad.position.set(side * 0.36, 1.17, 0.42)
    otter.add(pad)
  })

  const noseMesh = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.09, 4), nose)
  noseMesh.name = 'nose'
  noseMesh.rotation.x = Math.PI
  noseMesh.rotation.y = Math.PI / 4
  noseMesh.scale.set(1.1, 0.7, 0.9)
  noseMesh.position.set(0, 1.36, 0.75)
  otter.add(noseMesh)

  ;[-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), nose)
    eye.name = side < 0 ? 'eye_left' : 'eye_right'
    eye.position.set(side * 0.24, 1.42, 0.56)
    otter.add(eye)
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), glintMat)
    glint.name = side < 0 ? 'eye_glint_left' : 'eye_glint_right'
    glint.position.set(side * 0.24 + 0.02, 1.45, 0.625)
    otter.add(glint)
  })

  ;[-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), blush)
    cheek.name = side < 0 ? 'cheek_left' : 'cheek_right'
    cheek.scale.set(1.2, 0.7, 0.3)
    cheek.position.set(side * 0.4, 1.22, 0.5)
    otter.add(cheek)
  })

  ;[-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), furDark)
    ear.name = side < 0 ? 'ear_left' : 'ear_right'
    ear.scale.set(0.85, 0.9, 0.55)
    ear.position.set(side * 0.46, 1.78, 0.02)
    otter.add(ear)
  })

  ;[-1, 1].forEach((side) => {
    const rows = [
      [0.3, 1.2],
      [0.42, 1.17],
      [0.52, 1.12],
      [0.32, 1.08],
      [0.44, 1.04],
    ]
    rows.forEach(([x, y], i) => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), nose)
      dot.name = `whisker_dot_${side < 0 ? 'l' : 'r'}${i}`
      dot.position.set(side * x, y, 0.6)
      otter.add(dot)
    })
  })

  ;[-1, 1].forEach((side) => {
    const shoulder = new THREE.Vector3(side * 0.42, 0.82, 0.12)
    const handPos = new THREE.Vector3(side * 0.2, 0.6, 0.56)
    const dir = new THREE.Vector3().subVectors(handPos, shoulder)
    const len = dir.length()
    dir.normalize()

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, Math.max(len - 0.2, 0.1), 6, 12), fur)
    upperArm.name = side < 0 ? 'upper_arm_left' : 'upper_arm_right'
    upperArm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    upperArm.position.copy(shoulder).addScaledVector(dir, len / 2)
    otter.add(upperArm)

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), furDark)
    hand.name = side < 0 ? 'paw_left' : 'paw_right'
    hand.scale.set(1.1, 0.85, 1.0)
    hand.position.copy(handPos)
    otter.add(hand)
  })

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), shellMat)
  shell.name = 'shell'
  shell.scale.set(1.3, 0.55, 1.0)
  shell.position.set(0, 0.6, 0.7)
  otter.add(shell)
  for (let i = -2; i <= 2; i++) {
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.02 + Math.abs(i) * 0.045, 0.008, 6, 12, Math.PI), shellRidge)
    ridge.name = `shell_ridge_${i + 2}`
    ridge.rotation.x = Math.PI / 2
    ridge.rotation.z = Math.PI
    ridge.position.set(i * 0.028, 0.605, 0.62 + Math.abs(i) * 0.01)
    otter.add(ridge)
  }

  ;[-1, 1].forEach((side) => {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 16), furDark)
    foot.name = side < 0 ? 'foot_left' : 'foot_right'
    foot.scale.set(0.85, 0.45, 1.15)
    foot.position.set(side * 0.35, 0.08, 0.32)
    otter.add(foot)
  })

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 20), fur)
  tail.name = 'tail'
  tail.scale.set(1.0, 1.0, 0.55)
  tail.rotation.x = Math.PI / 2.05
  tail.position.set(0, 0.3, -0.78)
  otter.add(tail)

  const box = new THREE.Box3().setFromObject(otter)
  otter.position.y -= box.min.y

  return otter
}
