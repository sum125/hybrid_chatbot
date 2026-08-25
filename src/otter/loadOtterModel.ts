import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

const MODEL_URL = '/counselor-otter.glb'

let cached: Promise<GLTF> | null = null

/** Fetches counselor-otter.glb once and reuses the parsed result for every
 *  caller. Each caller should still call `.scene.clone(true)` before adding
 *  it to their own scene, since two views (e.g. Welcome + the chat mascot)
 *  may want independent transforms on the same underlying geometry. */
export function loadOtterModel(): Promise<GLTF> {
  if (!cached) {
    cached = new GLTFLoader().loadAsync(MODEL_URL)
  }
  return cached
}

/** Named nodes we drive procedurally (the GLB ships with zero baked
 *  animations, so every pose is set by rotating/scaling these by hand). */
export const OTTER_NODES = [
  'head',
  'muzzle',
  'eye_left',
  'eye_right',
  'eye_glint_left',
  'eye_glint_right',
  'cheek_left',
  'cheek_right',
  'ear_left',
  'ear_right',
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
] as const

export type OtterNodeName = (typeof OTTER_NODES)[number]
