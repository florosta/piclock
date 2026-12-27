# Slab Clock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Built, and changed on the way:** the spec and `AGENTS.md` say what was built. A ticked step was done, though not always as it is written here.

**Goal:** Replace piclock's clock with full-screen Slab numbers that restack each minute and fill with colour, controls in a side bar.

**Architecture:** Every decision (stacks, colours, fill, side bar) is a pure function in `src/lib`, tested over the whole day. The stage is drawn twice, once in each of the two colours, each copy clipped at the rising line; one layer of real `Touchable`s lies over both. Colours reach the styles through CSS variables.

**Tech Stack:** React 19, TypeScript, SVG paths, CSS `clip-path`, `node:test` via tsx. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-27-slab-clock-design.md`

**Mockup** (untracked, in the main checkout, still being edited by another session: read only): `/Users/florencestanley/Developer/piclock/prototypes/flux/`. `chunk.js` is the numbers, `template.html` the layout and side bar, `colours.json` the colours. Take them as they are when Task 1 starts.

## Global Constraints

- Branch `slab-clock` from `origin/main`, in its own worktree. Commit the spec and this plan first.
- Stage space 1280×720, 60 rows of 12. Edge 24, gap 12, side bar 396 (numbers get 884 with it open; 24 between them and the keys).
- The stage is sized in `--u: calc(min(100vw, 177.78vh) / 1280)`, centred. Panels keep `vw`.
- Near-black `#0a0a0a`, warm white `#f6eedd`. Clock colours: contrast 7 or more. Panel text: 4.5 or more.
- Never more than two digits on one horizontal line.
- `Touchable` for anything pressed, `Icon` for anything symbolic, no strokes, no `fetch` in views.
- Imports in files the tests load end in `.ts`, as `src/lib/settings.ts` does.
- Alarms: nothing here touches `server/alarms.ts` or `server/alarm/`.
- Every task ends with `npm test && npm run build && npm run lint` passing, then a commit.
- Never read or print `.env`.

## Names to agree

| New | What it is |
|---|---|
| `src/lib/slab.ts` | the ten numbers, as path data |
| `src/lib/stacks.ts` | which arrangement a minute has, and its boxes |
| `src/config/colours.ts`, `src/lib/colours.ts` | the 32 colours; which a minute has |
| `src/lib/fill.ts` | how full the face is, and in which colours |
| `src/lib/sideBar.ts`, `src/hooks/useSideBar.ts` | when the bar is open |
| `src/config/clock.ts` | the stage's sizes and timings |
| `src/hooks/useNow.ts`, `src/hooks/useGlide.ts` | the time each second; boxes moving to new places |
| `src/ui/SlabTime.tsx`, `src/views/SideBar.tsx` | the numbers drawn; the bar |
| `--ink`, `--ground` | the two colours in use, in place of `--amber` |

## Review Focus

- **A finger held on back 20 s for over 6 s while paused:** the bar must not close under it (Task 5).
- **The minute turning, or the line rising past, while a key is held down:** the press still counts (Task 5; the touch layer is never rebuilt).
- **Midnight, 23:59 to 00:00:** no repeated stack, and the colour carries on (Tasks 1, 2).
- **A window that is not 16:9, such as a phone on the LAN:** the whole stage shows, nothing cut off (Task 3).
- **Old saved settings with a clock face and colour in them:** they load, and the rest of the settings survive (Task 8).

---

### Task 1: The numbers and the stacks

**Files:** Create `src/config/clock.ts`, `src/lib/slab.ts`, `src/lib/stacks.ts`, `src/lib/slab.test.ts`, `src/lib/stacks.test.ts`

**Produces:**
```ts
// config/clock.ts
export const STAGE = { width: 1280, height: 720, row: 12, edge: 24, gap: 12, bar: 396 }
export const GLIDE_MS = 380, SLIDE_MS = 300, BAR_CLOSE_MS = 6000
// lib/slab.ts
export interface Box { x: number; y: number; w: number; h: number }
export const CORNER: number                       // the mockup's value, 48 today
export function slabPath(digit: number, box: Box): string
export function leastSize(digit: number): { w: number; h: number }
export function flatness(digit: number, box: Box): number   // over 1 is too flat to read
// lib/stacks.ts
export const STACK_COUNT = 9
export function digitsAt(minute: number): number[]          // minute of the day, 0–1439
export function stackAt(minute: number): number             // 0–8
export function boxesAt(minute: number, width: number): Box[]   // width: 1280 or 884
export function twoByTwo(area: Box): Box[]                  // four equal boxes, for the alarm
```

- [x] **Step 1: Write the failing tests.** `slab.test.ts`: for every digit, at `leastSize`, 304×330 and 600×400 rounded to rows: every `y` in the path's straight horizontal segments is a multiple of 12, no coordinate is outside the box, and all four sides are touched. `stacks.test.ts`:

```ts
const WIDTHS = [1280, 884]
const everyMinute = Array.from({ length: 1440 }, (_, n) => n)

test('no line across the screen meets more than two digits', () => {
  for (const n of everyMinute) for (const w of WIDTHS) for (let y = 6; y < 720; y += 12)
    assert.ok(boxesAt(n, w).filter(b => b.y < y && b.y + b.h > y).length <= 2, `${n} at ${w}`)
})
test('boxes are on the rows, on the screen, apart, and big enough to read', () => { /* for each n, w:
  y % 12 === 0 and h % 12 === 0; x >= 24, x + w <= width - 24 + 0.01, y >= 24, y + h <= 696;
  no two boxes overlap; b.w >= leastSize(d).w, b.h >= leastSize(d).h; flatness(d, b) <= 1 */ })
test('never the same stack two minutes running, midnight included', () => {
  for (const n of everyMinute) assert.notEqual(stackAt(n), stackAt((n + 1) % 1440), String(n))
})
test('read across in rows, the digits are in order', () => { /* sort boxes by row then x: every stack
  but the two-column one gives 0,1,2,3 */ })
test('a minute always looks the same', () => assert.deepEqual(boxesAt(754, 1280), boxesAt(754, 1280)))
```
Write the commented bodies out as those assertions.

- [x] **Step 2: Run `npm test`.** Expected: FAIL, modules not found.
- [x] **Step 3: Port the mockup.** `slabPath` from `chunk()` (path data only), `flatness` from `strain`/`WIDEST`, `stackAt` and `boxesAt` from `STACKS`, `choose`, `place`, `rand`. The mockup leaves ten boxes a little off the rows: snap each vertical stop, not only the inner ones. Midnight: 23:59 must also differ from 00:00.
- [x] **Step 4: Run `npm test`.** Expected: PASS.
- [x] **Step 5: Commit** "Slab: the numbers, and where they go each minute".

### Task 2: The colours and the fill

**Files:** Create `src/config/colours.ts`, `src/lib/colours.ts`, `src/lib/fill.ts`, `src/lib/colours.test.ts`, `src/lib/fill.test.ts`

**Produces:**
```ts
// config/colours.ts
export const NEAR_BLACK = '#0a0a0a', WARM_WHITE = '#f6eedd'
export interface Pair { ground: string; ink: string }
export const COLOURS: readonly Pair[]        // the 32 in colours.json, in its order
export const LIGHT_COLOURS: readonly Pair[]  // the 12 whose tone is "light", in that order
export const ROW_STEP = 0.1, QUIET = 0.85    // a panel row's step towards the ink; quiet text's opacity
// lib/colours.ts
export function pairAt(minute: number): Pair       // COLOURS[minute % 32], so 1440 is midnight again
export function stillPairAt(minute: number): Pair  // LIGHT_COLOURS[minute % 12]
export function darkBehind(pair: Pair): Pair       // swapped if need be, so ground is the darker
export function contrast(a: string, b: string): number
export function mix(a: string, b: string, by: number): string   // in sRGB, as color-mix(in srgb) does
// lib/fill.ts
export interface Fill { below: Pair; above: Pair; rows: number }   // rows filled from the bottom, 0–59
export function fillAt(at: Date, still: boolean): Fill
```

- [x] **Step 1: Write the failing tests.**

```ts
test('every colour reads: 7 on the clock, 4.5 for quiet text on a panel and its rows', () => {
  for (const { ground, ink } of COLOURS) {
    assert.ok(contrast(ground, ink) >= 7, ground)
    for (const under of [ground, mix(ground, ink, ROW_STEP)])
      assert.ok(contrast(mix(under, ink, QUIET), under) >= 4.5, ground)
  }
})
test('the loop runs through midnight', () => {
  assert.equal(COLOURS.length, 32); assert.equal(LIGHT_COLOURS.length, 12)
  assert.deepEqual(pairAt(1439), COLOURS[31]); assert.deepEqual(pairAt(1440), pairAt(0))
})
test('fills a row a second, and the next minute starts from the colour it ended in', () => {
  const at = (s: number, m = 0) => fillAt(new Date(2026, 0, 1, 12, m, s), false)
  assert.deepEqual([at(0).rows, at(30).rows, at(59).rows], [0, 30, 59])
  assert.deepEqual(at(59).below, at(0, 1).above)
})
test('still: one light colour, no rows', () => {
  const f = fillAt(new Date(2026, 0, 1, 3, 5, 40), true)
  assert.equal(f.rows, 0); assert.deepEqual(f.above, stillPairAt(185)); assert.equal(f.above.ink, NEAR_BLACK)
})
test('darkBehind: the darker colour is the ground', () => { /* for all 32: contrast(ground,'#000000') <= contrast(ink,'#000000') */ })
```

- [x] **Step 2: Run `npm test`.** Expected: FAIL.
- [x] **Step 3: Implement.** `above` is this minute's pair, `below` the next one's, rising from the foot.
- [x] **Step 4: Run `npm test`.** Expected: PASS.
- [x] **Step 5: Commit** "Clock colours: 32 from OKLCH, and the fill".

### Task 3: The clock, full screen

**Files:** Create `src/hooks/useNow.ts`, `src/hooks/useGlide.ts`, `src/ui/SlabTime.tsx`. Modify `src/views/ClockView.tsx`, `src/App.tsx`, `src/index.css`

**Consumes:** Tasks 1 and 2. **Produces:**
```ts
export function useNow(): Date                      // a new Date just after each second turns
export function useGlide(boxes: Box[], ms: number): Box[]   // eases from where they are now
export default function SlabTime(props: { digits: number[]; boxes: Box[] })  // paths in currentColor
```
`ClockView` loses `face` and `colonPulse`, and gains `still: boolean` (`backlight.night && backlight.asleep`).

- [x] **Step 1: Build the stage.** `--u` in `index.css`. Two copies of the same layer, each setting `--ink` and `--ground`, clipped with `clip-path: inset()` at `720 - rows * 12`. The digits change to the new minute's at 0.35 of the glide. `--o-night` on the stage at night, as now. The page behind it is `--bg`.
- [x] **Step 2: Keep the controls, for now.** Move the present top line, keys, now-playing line and progress bar into a plain dark strip over the foot of the stage, shown by a tap on the numbers and hidden by another. Task 5 removes it.
- [x] **Step 3: Check in the browser** (`npm run dev`, 1280×720): digits right at five times of day, line rises each second, minute change glides, no console errors. At 375×812 and 1600×700 the whole stage shows. Force `still` and check one light colour with near-black numbers.
- [x] **Step 4: Run the full checks and commit** "The clock: Slab, full screen, filling with colour".

### Task 4: Try it on the Pi, and stop

- [x] **Step 1: Deploy**, once Task 3 is reviewed, following the notes in the memory `feedback-deploy-after-each-slice` (address, host key, no alarm due within 10 minutes).
- [x] **Step 2: Measure.** In the kiosk, over two minute changes: frames during the glide (aim for 50 a second or more) and Chromium's CPU between seconds, beside today's. (60 a second in the glide, 1.6% of one core between seconds. The old clock was not measured.)
- [ ] **Step 3: Ask Flo to look, by day and in the dark:** is it smooth, does it read from the pillow, and is the still face any brighter in the room than the old clock? Tune `--o-night`, `--night` or the light colours from the answer. (By day, yes: "it looks GREAT". In the dark, not yet.)
- [x] **Step 4: Wait for Flo's go-ahead.** If it stutters, fix that before Task 5.

### Task 5: The side bar

> Split on 27 December: steps 1 to 3 (when it opens and closes) are built first, on Task 3's strip. The drawing, steps 4 to 8, waits for the side bar Flo is settling in the mockup, which may replace the layout below.

**Files:** Create `src/lib/sideBar.ts`, `src/lib/sideBar.test.ts`, `src/hooks/useSideBar.ts`, `src/views/SideBar.tsx`. Modify `src/views/ClockView.tsx`, `src/App.tsx`, `src/ui/Touchable.tsx`, `src/index.css`

**Produces:**
```ts
export interface Bar { opened: boolean; playing: boolean; held: boolean }
export type BarEvent = 'tap' | 'wake' | 'down' | 'up' | 'play' | 'stop' | 'idle'
export function barAfter(bar: Bar, event: BarEvent): Bar
export function barOpen(bar: Bar, still: boolean): boolean   // !still && (playing || opened)
export function barCloses(bar: Bar): boolean                 // whether the 6 s should be running
export function useSideBar(o: { playing: boolean; still: boolean; asleep: boolean }): { open: boolean; tapNumbers: () => void }
```

- [x] **Step 1: Write the failing tests:** a tap opens, a second closes; while playing a tap changes nothing and `barCloses` is false; `stop` leaves it open with the 6 s running; `held` stops the 6 s and `up` restarts it; `wake` opens; `still` hides it even while playing, and `wake` then shows it; `idle` closes only when not playing.
- [x] **Step 2: Run `npm test`.** Expected: FAIL. Implement `sideBar.ts`. Expected: PASS.
- [x] **Step 3: `useSideBar`.** `wake` when `asleep` goes from true to false. `NightFace` already swallows that touch's tap, so it opens the bar and presses nothing. Pointer down and up are listened for on the document.
- [x] **Step 4: Draw the bar** in both colour layers, in stage units, from the mockup's `KEYS`, `COG`, `COG_AT`, `BX`, `BW` and `CORNER`. Top line: weather icon, temperature, "Sun 27", cog. Then show and title, one line each with an ellipsis; progress bar, with the sleep stretch at half strength; the five keys. The alarm key shows the next time, with its day above it if there is one. It slides in over `SLIDE_MS` as the boxes glide to `boxesAt(minute, 884)`.
- [x] **Step 5: Lay the touch layer over it:** one transparent `Touchable` per key and for the cog, and the scrub area (bar height plus 24 each side). Add `--press: rgba(128, 128, 128, 0.35)`, shown on `pointerdown`: it reads on both inks. Keep `repeat` on back 20 s, `disabled` with nothing selected (drawn at `--o-disabled`), and today's labels. Move the scrub handlers across unchanged.
- [x] **Step 6: Remove Task 3's strip.**
- [x] **Step 7: Check in the browser:** all five keys, the cog, seek by dragging, hold to rewind for 8 s while paused, a press held across a minute change, bar open through play and closed 6 s after pause.
- [x] **Step 8: Run the full checks, commit** "The side bar", review, deploy.

### Task 6: The alarm screen

**Files:** Modify `src/views/AlarmFiring.tsx`, `src/App.tsx`

**Consumes:** `twoByTwo`, `darkBehind`, `pairAt`, `useNow`, `SlabTime`. `AlarmFiring` loses `face`.

- [x] **Step 1: Lay it out in stage units:** Snooze from x 24, 280 wide; the time two by two in x 316 to 964; Dismiss from x 976, 280 wide; all from y 24 to 696. Colours are `darkBehind(pairAt(minute + 1))`. Dismiss is solid ink with ground text; Snooze is the ground stepped 18% towards the ink, with ink text. Each has its icon above its words.
- [x] **Step 2: Check in the browser** with a test alarm on the dev server: both keys work, each press shows at once, the minute turning moves neither key, and "Snooze 30m" fits.
- [x] **Step 3: Run the full checks, commit** "The alarm screen, in Slab", review, deploy. Ring one real alarm on the Pi with Flo's agreement before the next night.

### Task 7: The panels, and amber goes

**Files:** Modify `src/index.css`, `src/ui/Sheet.tsx`, `src/ui/Touchable.tsx`, `src/ui/Slider.tsx`, `src/ui/styles.ts`, `src/views/EpisodePicker.tsx`, `AlarmManager.tsx`, `HADashboard.tsx`, `SettingsPages.tsx`, `src/hooks/useSettings.ts`, `public/clock.svg`

- [x] **Step 1: Tokens.** `--ink`, `--ground`; `--surface: var(--ground)`; `--surface-raised` and `--surface-track`: the ground 10% and 18% towards the ink, by `color-mix(in srgb)`; `--ink-dim` and `--ink-faint`: the ink at 40% and 12%. `--o-secondary: 0.85`. They must be declared on a class the sheet, stage and alarm all use, not on `:root`, or they would not follow a local `--ink`. Remove the four `--amber` tokens and `applyAccent`.
- [x] **Step 2: Radii.** `--r: 3.75vw` for sheets; `--r-small: calc(var(--tap) / 4)` for rows, tiles, buttons and covers; `--r-track: 0.6vw` for slider tracks. They replace `--r-sm`, `--r-md`, `--r-lg`, `999px` and `50%`. If `CORNER` is no longer 48, `--r` is `CORNER / 12.8` in vw.
- [x] **Step 3: `Sheet`** takes the rising pair, `pairAt(minute + 1)`, once, on opening, and holds it. The episode picker uses two `Sheet`s, one for each level: going between them must keep the first one's colours.
- [x] **Step 4: Lit things** (`Touchable`'s `active`) become solid ink with ground text, so they still stand out with two colours.
- [ ] **Step 5: `public/clock.svg`:** amber to `#f373a4`. Show Flo. (Changed, to `#ff5eb1`. No record that Flo has seen it.)
- [x] **Step 6: Check in the browser:** all four panels in one light, one bright and one deep colour; the colours hold across a minute change; swipe to delete, sliders and toggles still read. `git grep -niE 'amber|e8c97a' src public` finds only the hex in `config/colours.ts`, if that.
- [x] **Step 7: Run the full checks, commit** "Panels in the clock's colours", review, deploy.

### Task 8: Settings and the clear-out

**Files:** Modify `src/config/settings.ts`, `src/lib/settings.ts`, `src/lib/settings.test.ts`, `src/hooks/useSettings.ts`, `src/views/SettingsPages.tsx`, `src/App.tsx`, `src/index.css`, `package.json`, `CLAUDE.md`, `README.md`, `docs/screens/`. Delete `src/config/clockFaces.ts` and its test, `src/ui/ClockTime.tsx`, `src/hooks/useFittedText.ts`, `src/lib/fitInk.ts` and its test

- [x] **Step 1: Write the failing test.**

```ts
test('settings saved by the old clock load, without its face, colour and colon', () => {
  const old = { clockFace: 'alien', accentColor: '#e87272', colonPulse: false, snoozeMinutes: 5 }
  assert.deepEqual(readSaved(old), { snoozeMinutes: 5 })
  assert.deepEqual(parseSettings(old), { snoozeMinutes: 5 })
})
```
- [x] **Step 2: Run `npm test`.** Expected: FAIL.
- [x] **Step 3: Remove** `accentColor`, `clockFace` and `colonPulse` from the type, defaults, checks and older tests, and the three controls from the Display page, which keeps the night hours. Expected: PASS.
- [x] **Step 4: Delete** the files above, the eight display fonts' `@font-face` rules and packages (`npm uninstall`), the colon styles, `--t-display`, `--t-jumbo`, `--o-colon`. Space Grotesk stays.
- [x] **Step 5: Docs.** `CLAUDE.md`: file list, design principles, night, settings. `README.md`: the same, briefly. New `docs/screens/` pictures at 1280×720 with invented data.
- [x] **Step 6: Run the full checks, commit** "Clear out the old clock", review. The lock file changed, so tell Flo to leave the Pi on, then deploy.
- [ ] **Step 7: Open a pull request.** Flo merges.
