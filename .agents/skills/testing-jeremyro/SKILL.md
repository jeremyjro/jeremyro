---
name: testing-jeremyro
description: How to run and end-to-end test the jeremyro Next.js site (homepage-only public route).
---

## Quick start

The jeremyro repo is a Next.js app in `/home/ubuntu/repos/jeremyro`.

1. Install dependencies: `npm install`
2. Start the dev server: `npm run dev` (uses port 3000)
3. Open `http://localhost:3000` in a browser
4. No login or secrets are required. The only public page is `/`.

## Testing routes

- The homepage lives in `app/page.tsx` (hero ASCII video + reveal text).
- Verify the server-rendered HTML with `curl -s http://localhost:3000/`.
- Other former routes (`/admin`, `/crosby`, `/work`, etc.) have been removed.

## Browser navigation gotchas on this machine

- The Chrome omnibox inline-autocompletes typed prefixes to the most-visited
  URL. Type full unique paths, or append `?v=N` to force the typed URL to win.
- Do NOT use `127.0.0.1:3000` to dodge this — Next.js blocks dev resources
  (`/_next/hmr`) cross-origin, so client chunks never hydrate and pages render
  without interactive elements (0 canvases/videos). Always use
  `localhost:3000`.
- Click directly on the URL text in the omnibox to focus+select it; clicks in
  empty omnibox regions are unreliable.

## Testing the hero ASCII-reveal hover text

- The hero text is rendered by `AsciiRevealText` inside `.heroCenter` (which has `pointer-events: none`), so the text span itself has `pointer-events: auto`.
- The span is small and centered; the tool coordinate space (1024x768) is scaled to the actual display, so eyeballing the cursor position is unreliable.
- Calibrate by running `document.querySelector('span').getBoundingClientRect()` in the console, then convert client coordinates to tool coordinates with the live display scale. As a quick reference on a 1600x1200 display, the text center is near tool coordinate `(512, 400)` (the span is small, so calibrate per session).
- If a single `mouse_move` to the span does not trigger `mouseenter`, approach from just above the span (e.g., `(512, 200)` → `(512, 400)`) so the cursor visibly crosses the element boundary.

## Dev-server artifacts to clean up after testing

- Next 16 `next dev` rewrites `next-env.d.ts` (build paths `.next/types` →
  dev paths `.next/dev/types`) and generates `AGENTS.md`/`CLAUDE.md` in the repo
  root. `git checkout next-env.d.ts && rm -f AGENTS.md CLAUDE.md` restores a
  clean tree.
- Browser console errors appear in the dev-server log as `[browser] ...` lines —
  `grep '\[browser\]'` on the dev log is a quick console-error sweep.

## Devin Secrets Needed

None.
