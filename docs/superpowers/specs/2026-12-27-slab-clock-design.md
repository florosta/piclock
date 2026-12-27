# The Slab clock: full screen, restacked every minute, filling with colour

Status: approved by Flo, 27 December 2026.

## Why

The clock should be a thing worth looking at, not a dashboard with a time on it. The idea is
Apple's Flux watch face: big numbers that rearrange themselves and fill with colour as the
minute passes. Everything that is not the time moves out of the way until it is wanted.

**Goals:** the time fills the screen; a new arrangement and new colours each minute; the controls one
tap away, and always there while a podcast plays; one look across the numbers, keys and panels.

**Not goals:** changing how podcasts, alarms, the house panel or brightness work; new settings;
seconds shown as numbers; keeping the old clock as an option.

**Would make it a failure:** the time misread half asleep; a bedroom lit up at night; an alarm harder
to stop than today; a clock that stutters on the Pi.

The working mockup is `prototypes/flux/index.html` (source: `template.html` and `chunk.js`). It is
throwaway: a reference for look and behaviour, not code to move over as it is.

## What Flo decided

- Full screen. A tap opens a side bar, which stays open while a podcast plays.
- One set of numbers, Slab, all the time. Stacks and colours change every minute.
- Never three numbers side by side. One above another is fine.
- The whole face fills, not only the numbers, in changing colours.
- At night it fills only while in use, and the bar hides once the screen sleeps, even while a podcast plays.
- One corner radius, shared by the numbers and the boxes.
- A small cog at the side bar's top right; weather and date share the left.
- The new clock replaces the old: its faces, their fonts and the colour picker go.
- Amber goes as the app's theme ("this is a new world"), but may be one of the clock's changing colours.
- Many colours, chosen in OKLCH, each checked against white and black.
- Black and white numbers take turns.

Everything else below is a proposal.

## The clock

```
┌──────────────────────────────┐   ┌───────────────────┬──────────┐
│  ▟██  ██████████████         │   │ ▟██ █████ │ 8° Sun 27      ⚙ │
│   ██  ██        ████         │   │  ██ ██ ██ │ Show, title      │
│   ██  ██████████████         │   │ ▄██ █████ │ ━━━━────────     │
│ ▄▄██▄ ██        ████         │   │           │ [     ▶     ]    │
│━━━━━━━━ colour rises ━━━━━━━━│   │ ██  ██ ██ │ [ ◀◀ ] [  ≡ ]    │
│  ██████   ██  ██             │   │ ██  █████ │ [07:30] [ ⌂ ]    │
└──────────────────────────────┘   └───────────────────┴──────────┘
        untouched                        tapped, or playing
```

**Grid.** The face is drawn in a 1280×720 space of 60 rows, 12 high: one row a second. Every straight
horizontal edge of a number's outline sits on a row, so the colour lands on an edge. Only the small holes
may be half a row off, as being in the middle matters more there.

**Stacks.** Nine arrangements, as `STACKS` in the mockup. The rules they and the layout keep:

- no line across the screen meets more than two digits
- read across in rows, the digits come in order. The one exception is the plain two by two whose
  columns break at different heights
- a digit's box is never smaller than it reads at, nor flatter than its limit
- never the same stack two minutes running
- a given minute looks the same every day

**Fill.** Whole seconds, one row at a time. Each minute fills with the next pair of colours, and the
next minute starts from that pair, so nothing flashes back to empty. On the minute the digits move to
their new boxes in about 0.4 s.

**Colours.** 24, chosen in OKLCH by `prototypes/flux/colours.py`, which also draws them (`colours.html`) and
lists them in order (`colours.json`). Black and white numbers take turns, minute by minute, so there are 12
colours for each:

| Tone | Colours | Lightness | Numbers on it | Contrast with its numbers |
|---|---|---|---|---|
| Light | 6 | 0.79 to 0.925 | near-black `#0a0a0a` | 9.3 or more |
| Bright | 6 | 0.70 to 0.765 | near-black | 7.1 or more |
| Deep | 12 | 0.415 to 0.455 | warm white `#f6eedd` | 7.1 or more |

- Each is the strongest its hue gives while its numbers still read: 7 to 1 under near-black, and 7.1 under
  warm white, so that quiet text on a panel row still reads at 4.5.
- The hues are the ones that look furthest apart, leaving out deep browns and olives, which are muddy.
- The light ones are the lighter half of those under near-black.
- The order is a fixed loop in which the numbers' colour changes every minute and each colour is far from
  the last two, as they meet at the rising line. 24 and 6 both divide into the minutes of a day, so the
  loop and the still colours run through midnight and a minute keeps its colour.

**At night** (the hours chosen in Settings):

| | Fill | Drawn as |
|---|---|---|
| In use, until 30 s after the last touch | yes | the same colours, dimmed |
| Asleep | no | still: near-black numbers on one light colour, restacked and recoloured each minute |

- "In use" is the app's own `asleep` turned round, so there is no new timer. A podcast playing does not
  count as use: it is what you fall asleep to.
- Near-black numbers, because Slab is nearly solid: only the slits and gaps then give light. The colours
  are the six light ones, in turn: near-black on a deep colour would be too faint to read.
- On waking, the fill goes straight to the current second.
- Asleep, the side bar is hidden even while a podcast plays, so the still face is all there is. The touch
  that wakes it brings the bar back.
- `NightFace` and `--o-night` stay, and are tuned on the Pi. If the still face is too bright, its colours
  get darker; the numbers stay near-black.
- By day it always fills, asleep or not.

## The side bar

- **Opens** on a tap anywhere on the numbers. They squash over to make room. It opens and closes in about 0.3 s.
- **Closes** after 6 s without a touch, or on a tap on the numbers. While a podcast plays it does neither,
  except asleep at night (above). When playing stops, for any reason, the 6 s start.
- **Waking:** the touch that wakes the screen also opens the bar, day or night, but still presses no key.
  Pausing at night is then two taps, not three.
- **Top line:** the weather as its icon, the temperature, the date, then the cog, which has no box behind it
  but a full `--tap` area. If they do not all fit, the month goes first. The bar stays the mockup's width.
- **What is playing:** the show, then the episode's title, each on one line and cut short if too long.
  Nothing selected, nothing drawn, and the keys do not move.
- **Progress bar:** drag to seek, with the sleep timer's stretch drawn dimmer, as now. Its touch area is
  much taller than the bar.
- **Keys:** play or pause across the full width; back 20 s and episodes; alarm and house. They do what
  they do now, including hold to repeat on back 20 s, the sleep timer on play (its length from Settings), the next alarm's time
  on its key, and the dim look of a key that cannot be pressed.
- **Colour:** solid blocks in the numbers' colour with the icons cut out. The rising line passes through
  them. A press must still show the moment a finger lands.

## The other screens

**Alarm ringing.** The time in Slab, two by two, between two tall keys. Far apart, as now, with Snooze
on the left and Dismiss lit on the right. It is drawn in the minute's rising pair, always with the darker
colour behind, so the room is not flooded. Dismiss is solid in the lighter colour; Snooze is a step up from
the background. It does not fill: nothing moves behind the keys. On the minute, the time and the colours change; the keys stay where they are.

```
┌─────────┬────────────────────┬─────────┐
│         │   ▟██   ████       │         │
│ Snooze  │    ██   ████       │ Dismiss │
│  (9m)   │   ████  ▟██        │         │
│         │   ████   ██        │         │
└─────────┴────────────────────┴─────────┘
```

**Panels** (episodes, alarms, house, settings): still bottom sheets, over the clock. Each opens in the
clock's colours at that minute, the rising pair, and keeps them until it is closed, so nothing changes
while you read. The background is the pair's colour; rows, tiles and keys are a step away from it, made
from the same two colours. Text keeps a contrast of at least 4.5:1 in every pair, so secondary text is
marked by size more than by fading, and rows step a tenth of the way towards the text's colour (stepping
away, as first written, left them invisible on the light colours). At night
only the backlight dims them, as now.

**The one radius** is for everything: numbers, keys, panels, rows, covers. On anything small it is capped at
a quarter of the shorter side, or rows would turn into pills. The mockup has 48 of 1280 for now.

**Settings** loses Colour, Clock face and Pulsing colon, all on its Display page. Everything else stays: night
hours, sleep timer, snooze, alarm volume and voice, speech levelling, brightness, volume, Desktop, Power off.

## What goes

- `config/clockFaces.ts`, `ui/ClockTime.tsx`, `hooks/useFittedText.ts`, `lib/fitInk.ts`, and their tests
- the eight display fonts: their `@font-face` rules and npm packages. Space Grotesk stays
- `accentColor`, `clockFace` and `colonPulse`, from `config/settings.ts` through to the Display page. A
  `settings.json` on the Pi that still has them loads as normal, and they are ignored
- amber as the theme: `--amber`, `--amber-dim`, `--amber-faint` and the amber glows. In their place, tokens for the
  two colours in use, set by the clock. Proposed names: `--ink` and `--ground`
- the colon's styles, `--t-display`, `--t-jumbo`, `--o-colon`, and the three `--r-*` radii, for one

`CLAUDE.md`, `README.md` and `docs/screens/` change to match.

**Start from** `origin/main`, which has the settings work (`2026-12-27-settings-design.md`, merged as pull
request 15). The branch `clock-reaches-sides` is older.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A (picked)** | Replace the old clock | One layout to look after; no way back but git |
| B | A choice in Settings | Safe to try; two layouts and nine sets of numbers to keep working |

## Order of work

1. **The clock alone**, full screen, with the keys reachable in some plain way. Then stop and try it on
   the Pi by day and in the dark.
2. **The side bar**, including the waking touch.
3. **The alarm screen.**
4. **The panels** and the one radius. The amber tokens go once nothing uses them.
5. **Settings and the clear-out.**

The Slab numbers are being redrawn with one radius in a separate session. Step 1 can start with the
present drawing; the radius's value is needed by step 2. (Flo chose the redraw on 27 December: one radius
of 48, and cuts and holes that stay one size however big the number.)

## How we know it works

- **Tests**, over all 1,440 minutes with the bar open and closed: every rule under Stacks; boxes on
  the grid, on the screen, not overlapping. Every colour's contrast,
  on the background (7 or more) and on a row (4.5 or more). Also the fill at 0, 30 and 59 s, and still when
  asleep at night.
- **On the Pi:** the fill, the restack and the bar's slide look smooth; at night, asleep, it is no
  brighter in the room than today's clock; the time reads at a glance from the pillow.
- The build, type check and lint pass before each step is called done.

## Left to the builder

- How the face is drawn, and how the keys show two colours at once while staying real `Touchable`s, as
  long as it is smooth on the Pi.
- File and component names, following the repo's layout: decisions pure in `src/lib`, numbers in
  `src/config`, views without logic. New names are shown to Flo before they are settled.
- Exact timings, within what is said above.
