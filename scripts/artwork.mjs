// Regenerates the artwork from src/ui/logo.ts and brand/scene.ts: node scripts/artwork.mjs (npm run artwork).
// Needs Chrome or Playwright's headless Chromium. See docs/artwork.md. No dev server: the game doesn't exist yet.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { ICON, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public/assets')
const BG = '#2a2350'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
for (const d of ['ui', 'img']) mkdirSync(join(OUT, d), { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'artwork-'))
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const done = (code = 0) => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true, maxRetries: 4 }); process.exit(code) }
for (let t = 0; !existsSync(join(profile, 'DevToolsActivePort')) || !readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').includes('\n'); t++) {
  if (t > 100) throw new Error('Chrome did not start')
  await new Promise(r => setTimeout(r, 100))
}
const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value
const shot = async (file, format = 'png', quality) => writeFileSync(resolve(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format, quality, fromSurface: true })).data, 'base64'))
const page = async (html, width, height, transparent = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  const file = join(profile, 'page.html') // a scene is too big for a data: address
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html)
  await send('Page.navigate', { url: 'file://' + file })
  await sleep(500)
  await run('document.fonts.ready.then(() => 1)'); await sleep(200)
}
await send('Runtime.enable'); await send('Page.enable')
const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')).toString('base64')})}`

// 1. Icons: the loaded truck on the brand background, square and full-bleed (iOS and Android apply their own corner masks).
for (const [file, size, fill] of [['favicon-32', 32, 0.94], ['apple-touch-icon', 180, 0.76], ['icon-192', 192, 0.76], ['icon-512', 512, 0.76]]) {
  await page(`<body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh"><svg style="width:${fill * 100}%" viewBox="0 -20 256 196">${ICON}</svg>`, size, size)
  await shot(`ui/${file}.png`)
}
// 2. Logo: the title lockup, on its own and transparent.
await page(`<style>${face}body{margin:0}svg{display:block;width:100vw}</style>${LOGO}`, 1500, 960, true)
await shot('ui/logo.webp', 'webp', 90)
// 3. The scene, staged from the game's models in brand/scene.ts: on its own, then as the social card with the logo over it.
const bundle = await build({ root: ROOT, configFile: false, publicDir: false, logLevel: 'warn', build: { write: false, lib: { entry: join(ROOT, 'brand/scene.ts'), formats: ['iife'], name: 'scene' } } })
const code = [bundle].flat()[0].output[0].code.replaceAll('</script', '<\\/script')
const scene = async (over, width, height) => {
  await page(`<style>${face}body{margin:0;overflow:hidden}canvas{display:block}.logo-art{position:absolute;left:3.5%;top:50%;translate:0 -50%;width:47%;filter:drop-shadow(0 8px 0 #0004)}</style><span style="font:italic 900 20px Barlow;position:absolute;opacity:0">.</span>${over}<script>${code}</script>`, width, height)
  for (let t = 0; !(await run('window.drawn')); t++) { if (t > 60) throw new Error('The scene was not drawn: open brand/scene.ts in a browser to see why'); await sleep(250) }
}
await scene('', 2400, 1200)
await shot(join(ROOT, 'brand/artwork.webp'), 'webp', 88)
await scene(LOGO, 1200, 630)
await shot('img/og-image.jpg', 'jpeg', 88)
ws.close()
done()
