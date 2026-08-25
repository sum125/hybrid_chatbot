import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

const MODEL_URL = '/Shell01.glb'

let cached: Promise<GLTF> | null = null

/** Fetches the standalone pearl-shell GLB once and reuses the parsed result
 *  for every caller. Each caller should still call `.scene.clone(true)`
 *  before adding it to their own scene. Unlike the otter model, this is a
 *  single mesh ("Shell01") — no named sub-parts to pick apart. */
export function loadShellModel(): Promise<GLTF> {
  if (!cached) {
    cached = new GLTFLoader().loadAsync(MODEL_URL)
  }
  return cached
}
