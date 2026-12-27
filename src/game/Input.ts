export interface Controls { move(by: number): void; turn(by: 1 | -1): void; lower(): void; soft(on: boolean): void; drop(): void; send(): void; pause(): void; mute(): void }

const WAIT = 0.17, AGAIN = 0.045 // seconds before a held arrow repeats, and between repeats
const TAP = 10, FLICK = 0.5 // pixels a tap may wander, and pixels a millisecond that make a flick

/** Keys, and one finger or the mouse on the yard: drag to move, tap to turn, flick down to drop. */
export class Input {
  private held?: { key: string; by: number; next: number }
  private finger?: { id: number; x: number; y: number; startX: number; startY: number; at: number; moved: boolean; trail: [number, number][] }
  private controller = new AbortController()
  private controls: Controls
  /** `square` says how many pixels wide a square is. */
  constructor(area: HTMLElement, controls: Controls, square: () => number) {
    this.controls = controls
    const options = { signal: this.controller.signal }
    addEventListener('keydown', e => {
      const button = e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter') && !e.target.matches('.send')
      if (e.metaKey || e.ctrlKey || e.altKey || button) return
      const by = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]
      if (by) { if (!e.repeat) { this.held = { key: e.code, by, next: WAIT }; controls.move(by) } }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') controls.soft(true)
      else if (e.repeat) { if (e.code !== 'Space') return }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyX') controls.turn(1)
      else if (e.code === 'KeyZ') controls.turn(-1)
      else if (e.code === 'Space') controls.drop()
      else if (e.code === 'Enter') controls.send()
      else if (e.code === 'KeyP' || e.code === 'Escape') controls.pause()
      else if (e.code === 'KeyM') controls.mute()
      else return
      if (document.body.dataset.screen === 'playing') e.preventDefault()
    }, options)
    addEventListener('keyup', e => { if (e.code === this.held?.key) this.held = undefined; if (e.code === 'ArrowDown' || e.code === 'KeyS') controls.soft(false) }, options)
    addEventListener('blur', () => this.clear(), options)

    area.addEventListener('pointerdown', e => {
      if (this.finger || e.button) return
      try { area.setPointerCapture(e.pointerId) } catch { /* already lifted */ }
      this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, at: e.timeStamp, moved: false, trail: [[e.timeStamp, e.clientY]] }
    }, options)
    area.addEventListener('pointermove', e => {
      const f = this.finger
      if (e.pointerId !== f?.id) return
      f.trail.push([e.timeStamp, e.clientY]); if (f.trail.length > 6) f.trail.shift()
      if (!f.moved && Math.hypot(e.clientX - f.startX, e.clientY - f.startY) < TAP) return
      f.moved = true
      const w = Math.max(18, square())
      for (; e.clientX - f.x > w * 0.6; f.x += w) controls.move(1)
      for (; f.x - e.clientX > w * 0.6; f.x -= w) controls.move(-1)
      if (this.speed(e) < FLICK) for (; e.clientY - f.y > w * 0.8; f.y += w) controls.lower()
      if (e.clientY < f.y) f.y = e.clientY
    }, options)
    area.addEventListener('pointerup', e => {
      const f = this.finger
      if (e.pointerId !== f?.id) return
      this.finger = undefined
      const down = e.clientY - f.startY
      if (!f.moved) { if (e.timeStamp - f.at < 500) controls.turn(1) }
      else if (down > 24 && this.speed(e, f) > FLICK && down > Math.abs(e.clientX - f.startX)) controls.drop()
    }, options)
    for (const type of ['pointercancel', 'lostpointercapture'] as const) area.addEventListener(type, e => { if (e.pointerId === this.finger?.id) this.finger = undefined }, options)
  }
  /** How fast the finger is going down, over its last few moves. */
  private speed(e: PointerEvent, f = this.finger!) { const [t, y] = f.trail[0]; return (e.clientY - y) / Math.max(8, e.timeStamp - t) }
  step(dt: number) {
    const h = this.held
    if (h && (h.next -= dt) <= 0) { h.next += AGAIN; this.controls.move(h.by) }
  }
  clear() { this.held = undefined; this.finger = undefined; this.controls.soft(false) }
  dispose() { this.controller.abort() }
}
