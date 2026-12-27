import { seeded } from '../Shapes.ts'
import { KINDS } from './Load.ts'

export function shuffle<T>(list: T[], random: () => number) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
  return list
}
/** Which parcels come next: bags of 50, always in the same shares, shuffled from a seed. */
export class Bag {
  private left: number[] = []
  private random: () => number
  constructor(seed: number) { this.random = seeded(seed % 2147483646 + 1); this.random() }
  next() {
    if (!this.left.length) this.left = shuffle(KINDS.flatMap((k, i) => Array<number>(k.count).fill(i)), this.random)
    return this.left.pop()!
  }
}
