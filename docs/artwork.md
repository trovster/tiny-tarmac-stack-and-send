# Tiny Tarmac: Stack & Send artwork

The tagline is **Pack it in.** and the brand background is `#2a2350` (the page, splash, theme colour and icons). All the Arcade games share that purple; the main games are charcoal, `#26272d`.

```sh
npm run artwork      # needs Chrome or Playwright's headless Chromium (CHROME_BIN to point elsewhere), and Pillow for the launch images
```

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs and truck, plus two things that only the Arcade games have: the joystick badge, and a plate with the game's name in its own colour. The splash in `index.html` shows it with a loading bar under it; if the shape changes, update its `aspect-ratio`.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` in `public/assets/ui/`. The loaded truck from the logo, square and full-bleed, because iOS and Android round the corners themselves.
- **Artwork:** `brand/artwork.webp` (2400 × 1200), without the logo, for the game's page on games.trovster.com. The real game, packed by its bot and photographed with the buttons hidden.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630). The same, with the logo on it.
- **iOS launch images:** `scripts/startup-images.py`. Not committed: the deploy workflow makes them before the build.

The script starts its own dev server. The camera for each picture is in step 3 of `scripts/artwork.mjs`.
