import './style.css'
import { LOGO } from './ui/logo'

// The game is not built yet: this is a title card, so the repository, icons, launch images and deployment can be set up first.
// iOS home-screen apps can lay out one status bar short of the screen: size the page from the screen (--app-h). See the trovster-games skill.
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}

const app = document.querySelector<HTMLDivElement>('#app')!, splash = document.getElementById('splash')
app.innerHTML = `<main class="soon"><div class="lockup">${LOGO}</div><p>Coming soon.</p></main>`
void document.fonts.ready.then(() => {
  const fill = document.getElementById('splash-fill')
  if (fill) Object.assign(fill.style, { transition: 'width .2s ease-out', width: '100%' })
  setTimeout(() => { splash?.classList.add('done'); setTimeout(() => splash?.remove(), 500) }, 250)
})

// Offline: sw.js (emitted by the build) precaches the whole game. Needs https or localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
