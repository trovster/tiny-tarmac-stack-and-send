// What every Arcade scene shares: the renderer, the light and the camera. The scene itself is in scene.ts.
import { CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three'
import type { ColorRepresentation } from 'three'

export interface Mood { sun: ColorRepresentation; power: number; from: [number, number, number]; sky: ColorRepresentation; earth: ColorRepresentation; fill: number }
export interface View { from: [number, number, number]; at: [number, number, number]; fov: number }

export function stage(mood: Mood, reach: number) {
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }), scene = new Scene()
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
  renderer.setPixelRatio(2); renderer.setSize(innerWidth, innerHeight) // twice the size, for smooth edges
  document.body.prepend(renderer.domElement)
  const sun = new DirectionalLight(mood.sun, mood.power), c = sun.shadow.camera
  sun.position.copy(new Vector3(...mood.from).normalize().multiplyScalar(85)); sun.castShadow = true
  sun.shadow.mapSize.setScalar(4096); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0004
  c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 200
  scene.add(sun, new HemisphereLight(mood.sky, mood.earth, mood.fill))
  const shoot = ({ from, at, fov }: View) => {
    const camera = new PerspectiveCamera(fov, innerWidth / innerHeight, 1, 400)
    camera.position.set(...from); camera.lookAt(...at)
    renderer.render(scene, camera)
  }
  return { scene, shoot }
}
/** The social card shows the scene with the logo on it; the artwork is wider, and has no logo. */
export const social = innerWidth === 1200

/** Lettering `width` metres wide, standing up and facing +z. It isn't lit, so darken the colour to suit the light. */
export function words(text: string, colour: string, width: number, opacity = 1) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity }))
}
/** Draws once the lettering's font has loaded, and tells scripts/artwork.mjs that it can take the picture. */
export const ready = (draw: () => void) => void document.fonts.load('italic 900 100px Barlow').then(() => { draw(); Object.assign(window, { drawn: true }) })
