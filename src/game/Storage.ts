import type { Mode } from './Shift'

const NS = 'tt-stack'
export interface Best { total: number; trucks: number; date?: string }

function read<T>(key: string, fallback: T, valid: (v: T) => boolean): T {
  try {
    const v = localStorage.getItem(`${NS}:${key}`), value = v === null ? fallback : JSON.parse(v) as T
    return valid(value) ? value : fallback
  } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(`${NS}:${key}`, JSON.stringify(value)) } catch { /* private mode or full: nothing to save to */ }
}
/** Today where the player is, as 2026-12-27. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const seedFor = (date: string) => Number(date.replaceAll('-', ''))

/** The best score. Today's load starts again each day. */
export const loadBest = (mode: Mode) => {
  const best = read<Best | null>(`best:${mode}`, null, v => v === null || Number.isFinite(v?.total) && Number.isFinite(v.trucks))
  return mode === 'today' && best?.date !== today() ? null : best
}
export function saveBest(mode: Mode, total: number, trucks: number) {
  const old = loadBest(mode), record = total > (old?.total ?? 0)
  if (record || !old) write(`best:${mode}`, { total, trucks, date: today() })
  return { best: record || !old ? total : old.total, record: record && !!old }
}
export const loadMuted = () => read('muted', false, v => typeof v === 'boolean')
export const saveMuted = (on: boolean) => write('muted', on)
export const loadTaught = () => read('taught', false, v => typeof v === 'boolean')
export const saveTaught = () => write('taught', true)
