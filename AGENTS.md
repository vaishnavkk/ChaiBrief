# ChaiBrief — Strict Engineering & Design Rules (Helium Guardrails)

You are building **ChaiBrief**, a warm, cozy, mobile-first PWA for 20+ SSC, RRB, and AFCAT aspirants.
You MUST read and follow every rule in this file on every prompt.

## 1. Zero-Freedom Scope Control
- Implement ONLY the exact files, components, and features listed in the current prompt.
- NEVER invent extra tabs, settings modals, fake login screens, or unrequested npm packages.
- NEVER rewrite or delete working code outside the files named in the current task.
- Keep every component small and single-purpose (under ~200 lines).
- Before editing an existing file, read it first so you do not break existing imports, props, or CSS variables.

## 2. Anti-Overconfidence & Mandatory Verification Gate
- NEVER assume your code works just because it looks right.
- After every code change, run these checks in the terminal and inspect actual output:
  1. `npm run build` (must exit with code 0 and zero errors).
  2. `npm run lint` (if configured; zero errors).
  3. Verify in preview/browser:
     - ZERO console errors and ZERO uncaught runtime exceptions.
     - Mobile viewport (375px width) has ZERO horizontal overflow (`scrollWidth <= clientWidth`).
     - Every interactive control added in this run updates state and persists across reload via `localStorage`.
- If ANY check fails, fix it and re-run before reporting done. Report exact commands run and real pass/fail output.

## 3. Anti-"AI Slop" Visual Identity (Warm Chai & Apple Liquid Glass)
- REQUIRED: **Apple Liquid Glass** surfaces (`backdrop-filter: blur(22px) saturate(180%)`, translucent warm light/dark tints, crisp `1px solid` luminous specular borders, soft layered depth) on floating pills, bottom capsule dock, and card overlays.
- FORBIDDEN: Purple/indigo/neon gradients, pure `#000000` backgrounds, emojis as UI icons (use `lucide-react` SVG icons only), or plain default Inter everywhere.
- REQUIRED PALETTE (`src/styles/tokens.css`):
  - Light (Default "Warm Paper"): `--bg-page: #F6F1E7`, `--bg-card: #FFFDF8`, `--bg-subtle: #EDE4D3`, `--text-primary: #261C15`, `--text-secondary: #6B5B4E`, `--accent-primary: #B4532A`, `--accent-soft: #F3DFD3`, `--status-correct: #2E6F4E`, `--status-wrong: #B43B3B`, `--border-hairline: #E2D7C5`.
  - Dark ("Evening Chai"): `--bg-page: #191512`, `--bg-card: #231D18`, `--bg-subtle: #2F2720`, `--text-primary: #F3ECE1`, `--text-secondary: #B7A99A`, `--accent-primary: #D9774A`, `--border-hairline: #382F27`.
- TYPOGRAPHY: Headings `'Newsreader', Georgia, serif`; UI/body `'Plus Jakarta Sans', system-ui, sans-serif`; counters/timers `font-variant-numeric: tabular-nums`.

## 4. Smooth 60fps Motion & Spring Physics Contract
- ONLY animate GPU-composited properties: `transform` and `opacity`.
- NEVER animate `height`, `width`, `top`, `left`, `margin`, `padding`, or `box-shadow`.
- Curves:
  - Spring curve: `--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)` for pills, active tab indicator, toggles, and card press rebounds (`transform: scale(0.96)` on `:active`).
  - Smooth curve: `--ease-calm: cubic-bezier(0.22, 1, 0.36, 1)` for full-screen scroll reveals and accordions.
- Use CSS Grid row transition (`grid-template-rows: 0fr -> 1fr`) for expanding quiz explanations so sibling elements never jump.
- Respect `@media (prefers-reduced-motion: reduce)` and ensure rapid taps never lock UI state.

## 5. Git Commit Protocol
- NEVER commit broken code. Commit ONLY after Section 2 passes 100%.
- Never commit `node_modules/`, `dist/`, `.env`, or temp debug files.
- After each major verified run: check `git status`, write short, plain, human-sounding commit messages in lowercase describing what changed (e.g., `fix local paths and add daily news sync`, `tweak card spacing on mobile`). Avoid robotic AI-style prefixes, buzzwords, or long comma-separated lists. Push to `origin` without force-pushing.
