// Lets bots play, and prints how each did: node tests/play.mjs [seeds] [mode]
import { modules } from './harness.mjs'
const { server, result: [{ Shift }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
const only = process.argv[3]
const seeds = Number(process.argv[2] ?? 40), DT = 1 / 30
for (const mode of only ? [only] : ['shift', 'ten']) for (const [name, at, hands] of [['half', 0.5, 0.16], ['70%', 0.7, 0.16], ['85%', 0.85, 0.16], ['95%', 0.95, 0.16], ['never', 2, 0.16], ['85% slow', 0.85, 0.3]]) {
  const runs = Array.from({ length: seeds }, (_, seed) => { const run = new Shift(mode, seed), bot = new Bot(run, at, hands); while (run.phase !== 'over' && run.time < 1200) { bot.step(DT); run.step(DT) } return run })
  const mean = f => runs.reduce((a, r) => a + f(r), 0) / runs.length
  console.log(mode.padEnd(6), name.padEnd(9), `£${mean(r => r.total).toFixed(0)}`.padStart(7), `trucks ${mean(r => r.sent.length).toFixed(1)}`, `full ${mean(r => r.sent.reduce((a, s) => a + s.share, 0) / r.sent.length * 100).toFixed(0)}%`, `gapless ${mean(r => r.sent.filter(s => s.full).length).toFixed(1)}`, `spilled ${mean(r => r.sent.filter(s => s.spilled).length).toFixed(1)}`, `${mean(r => r.time / 60).toFixed(1)} min`)
}
await server.close()
