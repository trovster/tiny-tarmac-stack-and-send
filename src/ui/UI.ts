import { icons } from './icons'
import { LOGO } from './logo'
import { LIVES, TRUCKS } from '../game/Shift'
import type { Mode, Sent, Shift } from '../game/Shift'
import { loadBest, today } from '../game/Storage'

export const pounds = (n: number) => `${n < 0 ? '−' : ''}£${Math.abs(n).toLocaleString('en-GB')}`
export interface Actions { start(mode: Mode): void; send(): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void }

export const MODES: { mode: Mode; name: string; about: string }[] = [
  { mode: 'shift', name: 'Shift', about: 'Three lives, faster every truck' },
  { mode: 'ten', name: 'Ten trucks', about: 'No hurry. Pack them perfectly' },
  { mode: 'today', name: 'Today’s load', about: 'The same parcels for everyone' },
]
const PRAISE: [number, string][] = [[1, 'Not a gap!'], [0.92, 'Packed!'], [0.8, 'Good load'], [0.6, 'Room to spare'], [0, 'Pays its way']]
export const praise = ({ share, pay }: Pick<Sent, 'share' | 'pay'>) => pay < 0 ? 'Mostly air' : PRAISE.find(([least]) => share >= least)![1]
/** A square for each truck: full, nearly, half, hardly, and spilled. */
const square = (s: Sent) => s.spilled ? '💥' : s.full ? '⭐' : s.share >= 0.85 ? '🟩' : s.share >= 0.7 ? '🟨' : s.share >= 0.5 ? '🟧' : '🟥'
export const shareText = (run: Shift, address: string) =>
  `Tiny Tarmac: Stack & Send, ${new Date(today() + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}\n${pounds(run.total)} from ten trucks\n${run.sent.map(square).join('')}\n${address}`

export class UI {
  readonly root = document.createElement('div')
  readonly field: HTMLElement
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private seen: Record<string, string> = {}
  private toastTimer = 0
  constructor(parent: HTMLElement, actions: Actions) {
    this.root.className = 'ui'
    this.root.innerHTML = `
      <div class="field" aria-label="The truck. Arrows move and turn the parcel, Space drops it, Enter sends the truck."></div>
      <section class="title" aria-label="Title screen">
        <h1 class="lockup">${LOGO}</h1>
        <div class="modes">${MODES.map(m => `<button class="mode ${m.mode}"><b>${m.name}</b><small>${m.about}</small><i></i></button>`).join('')}</div>
        <p class="keys"><span><kbd>← →</kbd> Move</span><span><kbd>↑</kbd> <kbd>Z</kbd> Turn</span><span><kbd>Space</kbd> Drop</span><span><kbd>Enter</kbd> Send</span></p>
      </section>
      <section class="hud" aria-label="Score">
        <div class="score"><div class="card total"><b>£0</b></div>
        <div class="card count"><span class="lives" role="img">${`<i>${icons.box}</i>`.repeat(LIVES)}</span><span class="truck"></span></div></div>
        <div class="toast" role="status" aria-live="polite"></div>
        <div class="hint" role="status"></div>
        <div class="pay" aria-hidden="true"></div>
        <button class="send"><u></u><b>Send</b><span></span><small><kbd>Enter</kbd></small></button>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2>Tea break</h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Start again</button>
        <button class="link menu">Clock off</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <p class="sum"></p>
        <ol class="loads"></ol>
        <dl></dl>
        <button class="big share">${icons.share} <span>Share</span></button>
        <button class="big again">${icons.reset} Again</button>
        <button class="link menu">Clock off</button>
      </div></section>`
    parent.append(this.root)
    this.field = this.$('.field')
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.restart, .again', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    on('.send', () => { actions.send(); this.$('.send').blur() })
    MODES.forEach(m => on(`.mode.${m.mode}`, () => actions.start(m.mode)))
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  private screen(name: 'title' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'; this.$('.hud').inert = name !== 'playing'
  }
  /** Room to leave round the truck, in pixels: top, right, bottom and left. */
  get room() {
    const w = this.root.clientWidth, h = this.root.clientHeight, tall = h > w, box = (s: string) => this.$(s).getBoundingClientRect()
    if (document.body.dataset.screen === 'title') return tall ? [box('.lockup').bottom + 10, 12, h - box('.modes').top + 10, 12] : [20, w * 0.03, 20, w * 0.52]
    const top = box('.total').bottom + 8, send = box('.send')
    return tall ? [top, 0, h - send.top + 8, 0] : [Math.min(top, h * 0.08), w - send.left + 8, 6, Math.min(w * 0.22, w - send.left)]
  }
  title() {
    this.screen('title')
    for (const { mode } of MODES) {
      const best = loadBest(mode)
      this.$(`.mode.${mode} i`).textContent = best ? `${mode === 'today' ? 'Today' : 'Best'} ${pounds(best.total)}` : ''
    }
  }
  play() { this.screen('playing'); this.toast(''); this.$('.pay').className = 'pay'; if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  resume() { this.screen('playing'); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  pause() { this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  results(run: Shift, best: number, record: boolean) {
    this.screen('results'); this.hint('')
    const el = this.$('.results'), loads = run.sent.filter(s => !s.spilled), top = loads.reduce<Sent | undefined>((a, s) => !a || s.pay > a.pay ? s : a, undefined)
    el.querySelector('h2')!.textContent = record ? 'New best!' : run.mode === 'shift' ? 'That’s the lot' : 'All sent'
    el.querySelector('.sum')!.textContent = pounds(run.total)
    // The last trucks, as bars: how full each one was.
    el.querySelector('.loads')!.innerHTML = run.sent.slice(-20).map(s => `<li class="${s.spilled ? 'spilled' : s.full ? 'full' : ''}" style="--h:${Math.round(s.share * 100)}%" aria-label="${s.spilled ? 'Spilled' : `${Math.round(s.share * 100)}% full, ${pounds(s.pay)}`}"></li>`).join('')
    const full = loads.filter(s => s.full).length
    el.querySelector('dl')!.innerHTML = [
      ['Trucks sent', loads.length], ['Average load', loads.length ? `${Math.round(loads.reduce((a, s) => a + s.share, 0) / loads.length * 100)}%` : '–'], ['Best truck', top ? pounds(top.pay) : '–'],
      ...(full ? [['Not a gap', full]] : []), ...(best > run.total ? [['Best', pounds(best)]] : []),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const share = this.$<HTMLButtonElement>('.share')
    share.hidden = run.mode !== 'today'; share.querySelector('span')!.textContent = 'Share'
    share.onclick = async () => {
      const text = shareText(run, location.origin + location.pathname)
      try {
        if (navigator.share && document.body.classList.contains('touch')) await navigator.share({ text })
        else { await navigator.clipboard.writeText(text); share.querySelector('span')!.textContent = 'Copied' }
      } catch { /* they changed their mind */ }
    }
    this.$('.again').focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2000)
  }
  /** Stays until it is done, or there is another. */
  hint(text: string) { this.set('.hint', text) }
  /** The money going up from the truck, `x` and `y` in pixels. */
  paid(s: Sent, x: number, y: number) {
    const el = this.$('.pay')
    el.className = 'pay'; void el.offsetWidth
    el.innerHTML = `<b>${s.pay < 0 ? '' : '+'}${pounds(s.pay)}</b><span>${praise(s)}</span>`
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.classList.add('show'); el.classList.toggle('star', s.full); el.classList.toggle('loss', s.pay < 0)
  }
  private set(s: string, text: string) { if (this.seen[s] !== text) this.$(s).textContent = this.seen[s] = text }
  /** Called every frame; only touches the page when something has changed. */
  update(run: Shift) {
    this.set('.total b', pounds(run.total))
    this.set('.truck', run.mode === 'shift' ? `Truck ${run.truck}` : `Truck ${Math.min(run.truck, TRUCKS)}/${TRUCKS}`)
    const lives = this.$('.lives'), n = `${run.mode === 'shift' ? run.lives : -1}`
    if (this.seen.lives !== n) { this.seen.lives = n; lives.hidden = n === '-1'; lives.setAttribute('aria-label', `${n} lives`); [...lives.children].forEach((el, i) => el.classList.toggle('gone', i >= run.lives)) }
    const send = this.$<HTMLButtonElement>('.send'), { load } = run, can = run.canSend, share = load.filled / load.capacity
    this.set('.send span', run.phase === 'falling' ? load.filled ? pounds(load.pay) : 'Empty' : '…')
    const state = `${can}${share}`
    if (this.seen.send !== state) {
      this.seen.send = state; send.setAttribute('aria-disabled', String(!can)); send.style.setProperty('--fill', String(run.phase === 'falling' ? share : 0))
      send.classList.toggle('good', can && share >= 0.8); send.classList.toggle('full', can && load.full)
    }
  }
}
