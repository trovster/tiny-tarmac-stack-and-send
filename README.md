![Tiny Tarmac: Stack & Send. A red truck seen from the side, its back packed with odd-shaped parcels and another falling in.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Stack & Send

> **Pack it in.**

[![Play Tiny Tarmac: Stack & Send](play-the-game.svg)](https://tiny-tarmac-stack-and-send.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/stack-and-send/)

Parcels fall into the back of a truck, seen from the side. Turn them, pack them in, and send the truck when you think it is full enough. Full rows don't vanish, and fuller loads pay much more. Wait too long, though, and it all comes out over the tailgate.

One of the Tiny Tarmac **Arcade** games: different games from the main series, set in the same small world as [Tiny Tarmac](https://github.com/trovster/tiny-tarmac).

## How to play

A parcel at a time comes off the belt. Move it, turn it and drop it into the bed. When you like the look of the load, press **Send**.

- **Fuller pays much more:** a half-full truck pays £88, a three-quarters-full one £248, and one with not a gap in it £944.
- **Over the line and it all comes out.** You lose the load, and one of three lives.
- **Every truck you send makes it faster,** so don't waste the slow ones.
- **The trucks change:** a van, wheel arches, a lorry and a pickup join in as you go.

| Mode | |
| --- | --- |
| **Shift** | Three lives, and faster with every truck |
| **Ten trucks** | A steady speed and no lives. Pack them perfectly |
| **Today's load** | Ten trucks with the same parcels for everyone that day, and a score to share |

| | Keyboard | Touch |
| --- | --- | --- |
| Move | ← → or A D | Drag |
| Turn | ↑ or W, and Z for the other way | Tap |
| Fall faster | ↓ or S | Drag down slowly |
| Drop | Space | Flick down |
| Send | Enter | The Send button |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev              # http://localhost:5173/
npm test                 # the rules, thousands of random games, and the brand files
node tests/play.mjs      # bots that send at half, 85% and so on, and what each one earns
npm run build
npm run artwork          # icons, logo, artwork, social card and launch images: see docs/artwork.md
```

`?mode=shift`, `ten` or `today` starts straight away, `?truck=9` starts a shift at the ninth truck, and `?seed=5` picks the parcels.

The rules are in `src/game/Load.ts`, `Bag.ts` and `Shift.ts`, and draw nothing. `Bot.ts` plays by them, in the tests and behind the title. Three.js, TypeScript and Vite; every model and sound is made in code.
