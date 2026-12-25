# Make 10 Grid / 湊十消除

Live app: **https://peterkuo.github.io/make-ten/**

More tools: **https://peterkuo.github.io/webApps/**

Minimalist, ad-free, offline-first number grid puzzle (`7 × 9` board) crafted in a quiet stationery aesthetic (`v001 · Beta`). Drag a **rectangle box** or **slide-chain adjacent/diagonal digits** whose sum equals **10** to clear them.

## Features

- **Two single-finger gestures**: switch effortlessly between **Box** (axis-aligned rectangle drag, or two-tap corners) and **Chain** (orthogonal/diagonal drag with backtrack-to-undo).
- **Two refill modes**: **Classic** (clear the board until no moves remain) and **Drop** (gravity refill with fresh digits, auto-reshuffling if ever stuck).
- **Three modes**:
  - **Daily**: deterministic local date seed (`YYYY-MM-DD`) so everyone gets the same board, streak tracking, and clean shareable progress summary (`#mode=daily&date=...&refill=...`).
  - **120s Timed**: countdown starts on your first move, tracks up to 30 runs per refill mode, and renders a local inline SVG **Personal Best (PB) curve**.
  - **Zen**: untimed calm play with multi-step Undo.
- **Tactile & accessible**: tabular numerals (zero jitter), `≥ 44px` thumb-friendly controls on mobile, full keyboard controls (Arrows, `Space`/`Enter`, `H`, `Z`, `R`, `?`, `Ctrl/⌘+S`), `prefers-reduced-motion`, 18 languages with RTL Arabic support.
- **Zero external runtime dependencies**: works completely offline after first visit or via the standalone `offline.html` file.

## Add to Home Screen

- **iPhone / iPad (Safari)**: tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome)**: open **⋮** → **Install** or **Add to Home screen**.

## Offline & Privacy

- Game state, preferences, streaks, and PB curves are stored exclusively in browser `localStorage` (`make-ten:state:v1`, `make-ten:lang`). Nothing is uploaded.
- Online page views on `https://peterkuo.github.io/make-ten/` send one anonymous hit to GoatCounter (`https://taione.goatcounter.com/count`) without URL parameters, hashes, scores, or user data. Local preview, `file://`, and `offline.html` never send analytics.
- Gentle optional wooden tap sounds use Web Audio only during interaction (no silent keep-alive audio).

## Limitations

- Beta release (`v001 · Beta`): functional and tested in desktop/mobile headless browsers; physical iOS Safari / Android Chrome haptics, silent-switch audio, and standalone PWA manual update cycle remain to be verified on real hardware.
- Local storage is per browser/home-screen installation and is not synced across devices.

## Development

```bash
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```

## License

MIT License © 2026 TaiOne.
