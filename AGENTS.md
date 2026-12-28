# piclock — agent instructions

Bedside clock, podcast radio, and alarm system running on a Raspberry Pi kiosk.

## Architecture

```
src/
  config/
    ha.ts              — the clock's two readings (CLOCK_ENTITIES), and how a discovered
                         entity is filtered (showInHousePanel), named, ordered and drawn
                         (+ ha.test.ts)
    library.ts         — library constants: PLAYED_THRESHOLD (0.975), LIVE_SESSION_MS,
                         HISTORY_LIMIT, RECENT_MS, SWEEP_MS, CONFIRM_TIMEOUT_MS
                         (closes a swiped-open row), TRACKER_TIMEOUT_MS,
                         SAVE_TIMEOUT_MS, MOVE_SAVE_DELAY_MS (a place moved while paused
                         is saved this long after), EPISODES_RETRY_MS (asking again when the first
                         list fails: ABS starts after the page); shared by client and server
    alarms.ts          — ALARM_GRACE_MS (how late a missed alarm still rings: 1 h),
                         ALARM_RING_MS (when an unanswered one gives up: 5 min),
                         ALARM_TICK_MS; shared by client and server
    settings.ts        — every setting's type, default and limits (DEFAULT_SETTINGS, LIMITS),
                         SAVE_DELAY_MS, SETTINGS_TIMEOUT_MS; shared by client and server
    alarmSound.ts      — what the alarm plays: the rise (RISE_S), when to
                         compose, the HA entities read
    voice.ts           — what the alarm's voice mentions (when the day ends, how windy is
                         windy), and Alba's pace
    clock.ts           — the stage's sizes (STAGE), how long everything that moves takes, and the
                         shades of the podcast's controls
    colours.ts         — the 24 pairs of colours, in their order (COLOURS), and the six light ones
    screen.ts          — the backlight's range and idle levels, idle times, WAKE_SHIELD_MS,
                         NEW_CONTENT_MS
    audio.ts           — the speech chain's numbers (HIGH_PASS_HZ, HIGH_PASS_Q_DB,
                         LEVELLER, MAKEUP_GAIN, LIMITER), RESUME_TIMEOUT_MS,
                         GAIN_SMOOTHING_S. MAKEUP_GAIN is a trim that
                         roughly matches levelling on to off (measured on synthetic
                         speech; confirm by ear); the rest tuned by ear
  lib/
    library.ts         — pure decisions: played?, unplayed list, default episode,
                         history from sessions, sweep candidates, the podcast
                         list's rows (buildPodcastRows) (+ library.test.ts)
    place.ts           — pure: where an episode starts (the clock's own last place or the
                         list's, whichever is newer), and which place to send (+ test)
    slab.ts            — pure: the ten numbers as SVG paths, the least size each reads at, and
                         CORNER, the one radius. All are given the gap (+ test)
    stacks.ts          — pure: which arrangement a minute has, its boxes, and the glide between
                         two (+ test)
    colours.ts         — pure: a minute's pair, contrast, mix (+ test, which also reads the
                         panels' shades out of index.css)
    fill.ts            — pure: the two pairs on the face and where they meet (+ test)
    sideBar.ts         — pure: when the bar is open, which panel is, and the bar's words (+ test)
    press.ts           — pure: which presses come too soon, and which are no swipe (+ test)
    holdDrag.ts        — pure: hold, then drag to move in an episode (+ test)
    slider.ts          — pure: where a drag takes a slider (+ test)
    tiles.ts           — pure: tiles in rows of up to three (+ test)
    random.ts          — random numbers from a seed: the stacks and the alarm's composer
    listen.ts          — adds listeners, and answers with what removes them
    okJson.ts          — reads an answer or throws; accepted: whether a change was taken (+ test)
    sendJson.ts        — a request with a JSON body
    alarms.ts          — pure schedule: next/last occurrence, isDue, the next alarm
                         and its time, with a day past 24 h; days in words (+ test)
    screen.ts          — pure: isNight, screenLevel (+ test)
    settings.ts        — pure: parseSettings (a change, all or nothing), readSaved (a file,
                         dropping what is bad), stepped (+ test)
    serverEvents.ts    — listenToServer: the page's one SSE stream, shared by the hooks (+ test)
    settingsSync.ts    — createSettingsSync: a page's view of the server's settings. A change
                         shows at once, is sent at once (a drag: its first step and its last), and
                         goes back if not saved (+ test)
    swipe.ts           — pure swipe decisions: axis, clamped offset, snap open, and
                         which way a swipe went (+ swipe.test.ts)
    listenTracker.ts   — client for the ABS listening-session routes (+ test)
    speechChain.ts     — createSpeechChain: high-pass → leveller → makeup gain →
                         limiter, with a bypass (setEnabled); contextOutcome (+ test)
  hooks/
    usePlayer.ts       — all audio state: select/play/stop/skip/seek/sleep timer,
                         listening sessions; settle() on every stop finishes the
                         episode at or past 97.5%, and the 30s PATCH only saves position.
                         A place moved while paused is saved too, but never finishes. A stream
                         that dies stops and saves, and the next play loads it again
                         currentEpisodeRef mirrors state to avoid stale closure in play() — do not remove
    useSpeechChain.ts  — the podcast's Web Audio path, called by usePlayer: built on
                         the first play, the element wrapped only once the context
                         runs; any failure plays unprocessed. A context that will not
                         run again after the wrap: saves, reloads, and the chain stays
                         off until the browser restarts. Owns the output gain
    useEpisodes.ts     — ABS episode fetching; unplayed on-device list, plus
                         listening history from /api/history and every show
                         from /api/podcasts
    useAlarms.ts       — alarm CRUD (always read back from the server), SSE listener,
                         firingAlarm state, the next alarm. A change answers whether it was saved
    useNow.ts          — the time, each second. One timer for all, so that the bar and a panel
                         change colour in the same frame
    useGlide.ts        — the numbers moving to their new boxes
    useSideBar.ts      — when the bar is open
    usePanel.ts        — which panel is open; its own key closes it
    useSwipe.ts        — a swipe, on the numbers or in a panel
    useHoldDrag.ts     — hold the podcast's controls, then drag
    useOpenRow.ts      — the one row that is swiped open; closes it after 4 s, or a press elsewhere
    useNewContentShield.ts — no press counts on what has only just come up (see Touch)
    useStable.ts       — one function that always calls the latest
    useBacklight.ts    — the panel's state: night, asleep, and the shield that stops the waking
                         touch pressing anything. Sets the level from the settings. Full while an
                         alarm rings. Only the kiosk (localhost) dims or sleeps, never a browser
                         on the LAN
    useIdle.ts         — calls back after N ms with no touch anywhere on the page
    useVolume.ts       — system volume; throttled writes, falls back to the podcast's
                         output gain (useSpeechChain) when the server finds no control
    useSettings.ts     — every setting but the volume, from the server (over SSE),
                         and change(); power off, openDesktop. localStorage has
                         a copy, for the first draw only
    useHA.ts           — the two entities at the top of the side bar (CLOCK_ENTITIES); polls
                         every 10 min
    useHouse.ts        — the whole house, discovered from HA and grouped by area;
                         fetched when the panel opens, and on refresh. toggle for
                         lights and plugs; activate runs a script or scene (only
                         on a tap) and lights its tile for SCENE_FEEDBACK_MS
  ui/
    Icon.tsx           — the only icon set: inline SVG, 24×24 grid, currentColor
                         solid silhouettes only, holes punched with fill-rule
                         evenodd. No strokes, no emoji
    Mark.tsx           — the bigger symbols, cut like the numbers, in the stage's units: the side
                         bar's and the alarm's
    stage.ts           — u(): the stage's units as CSS; toPx for scripts; how things slide
    SlabTime.tsx       — the time in Slab numbers: the clock and the alarm
    Touchable.tsx      — every pressable thing: press feedback on pointerdown,
                         drag past 12px cancels the tap, optional hold-to-repeat
    PanelField.tsx     — what the panels lie on: slides in from the right, beside the side bar
    PanelColour.tsx    — the panels in the clock's colours, if Settings says so: a panel is drawn
                         once, white on black, and an SVG filter makes it the ink's mask. The
                         filter is in pixels: Chromium's box for it is as long as what scrolls.
                         Dimmed at night as the clock is; black and white is not
    Sheet.tsx          — the one panel: its header and what is under it; optional back arrow
                         left of the title (onBack); closes itself after 1 min
                         untouched (useIdle)
    Scroller.tsx       — a list that scrolls, and its rows; native panning for touch pointers,
                         manual drag + momentum for mouse pointers (see Touch)
    SwipeRow.tsx       — a row that a swipe left opens on its own bin
    ListStatus.tsx     — a list's loading, error or empty line
    Cover.tsx          — a list row's cover art
    Slider.tsx         — a whole row that fills: volume, brightness, minutes. It moves from
                         where it is, so a touch alone changes nothing
    Switch.tsx         — a whole row that is on or off
    TimePicker.tsx     — hours and minutes, each over its − and + keys: large for an alarm,
                         small for the night hours. The one control for a number, with Slider
    styles.ts          — style fragments shared across panels (piece, rows, lines, status)
  views/
    ClockView.tsx      — the numbers over the whole screen, drawn twice, in the two pairs of colours,
                         one copy cut off at the rising line; makes room for the side bar
    SideBar.tsx        — weather, date and cog; the podcast's name, which opens the episodes, over
                         its controls: back 20 s and play, filled as far as it is played, then
                         as far as the sleep timer goes; the next alarm; the house. SideBarFace is
                         the drawing, SideBar the clear keys over it. Play arms the sleep timer,
                         pause cancels it
    EpisodePicker.tsx  — the picker: podcast list, then one show's episodes. Opens
                         on the selected episode's show (back arrow up to the
                         podcasts), or on the podcasts if nothing is selected.
                         Episode level: unplayed episodes, "All" toggle
                         in the title bar (that show's history), swipe a row
                         left to reveal Delete. A tap on an episode plays it and closes the panel
    PodcastList.tsx    — the picker's podcast level: one row per show, unplayed
                         count, the selected episode's show first
    SettingsSheet.tsx  — first level: volume, brightness (day or night, whichever it is), and
                         a key for each page
    SettingsPages.tsx  — the pages: Display (night hours, Cuts, side bar and panels in colour),
                         Podcasts (sleep timer, Speech levelling), Alarm (volume, voice,
                         snooze), System (Desktop, on the Pi's own screen only; power off)
    AlarmManager.tsx   — the alarms, New alarm beneath them, and the form for one
                         (recurring, or Once). Saving turns it on
    AlarmFiring.tsx    — full-screen alarm overlay: Snooze left, Dismiss right; shows the time
                         now, never the time it was set for. Darker colour behind; does not fill
    NightFace.tsx      — over everything but a ringing alarm while asleep, and until the
                         touch that wakes the screen has lifted: takes
                         the contrast of it all down at night, see-through by day
    HADashboard.tsx    — the house panel; renders whatever /api/ha/house
                         reports: every script and scene first
                         (SCENE_ORDER, then alphabetical), then the
                         lights and plugs grouped by HA area. Nothing about the
                         house is written down in this repo bar those orderings
  types.ts             — canonical shared types: Episode, Alarm, history/session types
  index.css            — the font, the tokens, and what the browser must not do on a touchscreen
  App.tsx              — thin orchestration; wires hooks to views, nothing else

server/index.ts        — Express: ABS proxy, alarm routes, volume, SSE, backlight, HA proxy
server/alarms.ts       — createAlarmClock: store, schedule, ring/snooze/dismiss, and
                         what survives a restart (+ alarms.test.ts)
server/ha.ts           — askHA: the one way to ask Home Assistant
server/errorText.ts    — what an error says, for the log
server/alarm/          — the sound (each with a test beside it):
  compose.ts           — pure: the day → a plan (chords, tune, layers) → strikes in time
  synth.ts             — strikes → audio: bowls, room, small-speaker mix, WAV
  render.ts            — the composer as its own process; also makes samples by hand
  day.ts               — reads weather, temperature and sunrise from HA
  sound.ts             — createAlarmSound: prepare ahead, ring, fall back, stop
server/voice/          — the alarm's voice (tests beside them):
  words.ts             — pure: time + forecast → the sentences; every HA condition's words
  forecast.ts          — the hourly forecast from HA
  clip.ts              — makeVoiceClip: Piper → a WAV, or null; never throws
  opening.ts           — pure: her clip mixed into the day's opening, the rise held back
  say.ts               — createSay: reads HA, picks the words, makes the clip
server/settings.ts     — createSettings: settings.json, read once at startup (+ test)
server/jsonFile.ts     — writeJson: a file written whole, then renamed
server/library.ts      — ABS listening-session proxy, hard delete, finish, history,
                         the show list, gated cleanup sweep (+ library.test.ts)
alarms.json            — alarm store (created on Pi at runtime, never committed or deployed)
alarm-state.json       — what is ringing or snoozed (likewise)
settings.json          — what was changed in Settings (likewise)
sounds/morning-*.mp3   — the bundled piece, for when the day's own is missing (from render.ts)
docs/screens/*.png      — the README's pictures, 1280×720, with invented data
server/setupAudiobookshelf.ts — a new Audiobookshelf's account, podcast library and API key,
                         for install.sh (+ test)
install.sh             — run on the Pi, safe to repeat, and how others update: packages, Node,
                         Audiobookshelf (only if there is none), .env, build, services, screen and
                         autostart files (if missing), Piper and Alba into ~/piclock-voice
systemd/               — the Pi's user services: piclock (the server, always started again),
                         piclock-kiosk (Chromium) and piclock-desktop (see Desktop mode)
deploy.sh              — for development, the working copy as it is: build → Node on the Pi if missing → rsync → npm ci on the Pi if package-lock.json changed
                         (to one side, then swapped in) → restart both services
```

## Design principles

- **Function from form**: all logic in hooks, views are purely presentational — no `fetch()` in views
- **Config-driven display**: entity choices live in `src/config/ha.ts`; `HADashboard` has zero hardcoded IDs
- `Alarm` type canonical in `src/types.ts`; the server imports it and adds `armedAt`, `lastFired`
- **All sizing in the stage's units**, through `u()` in `ui/stage.ts`: 1280×720, scaled to show whole in
  any window. No `vw` or `px` in a view
- Inline `React.CSSProperties` styles — no CSS modules or Tailwind, no external UI libraries
- **Every colour and opacity is a token** in `src/index.css`. `--ground` and `--ink` are the two colours in
  use, and the shades are mixes of them: `--row` (a piece), `--row-key` (a key on one), `--quiet` (lesser
  text), `--quiet-on` (the same on a lit piece). What is drawn in a pair sets its own two (`inPair`)
- **Spacing**: `STAGE.edge` (24) at the edges, `STAGE.gap` (12) between pieces, `STAGE.inset` (36) inside one
- **One radius**, `CORNER` (48), for the numbers and every piece. A panel's piece is `piece` in `ui/styles.ts`
- **What can be pressed is a block; what only informs has none.** What is on or chosen is solid ink
- **Contrast**: numbers 7:1 on their colour, text 4.5:1 in every pair; `colours.test.ts` checks both. Text is never
  dimmed twice, by itself and by its row. Night goes lower on purpose. `--o-disabled` is only for what cannot be pressed
- **No strokes anywhere.** Pieces are kept apart by the gap between them. Icons are solid silhouettes for
  the same reason
- **The font comes from npm** (Fontsource), and the build puts it in the app: it is not in git, and
  the kiosk never needs the network to draw itself. `--font` (Space Grotesk) is for
  everything but the big time, which is drawn as paths: only through `ui/SlabTime`
- Anything pressable goes through `ui/Touchable` — never a bare `<button onClick>`,
  or it will behave like a cursor target rather than a touch target
- Anything symbolic goes through `ui/Icon` or `ui/Mark` — never a glyph or an emoji in a string

## The clock

- The face is 60 rows of 12, and one fills each second. So every straight edge across a number, its holes
  too, is on a row (`slabPath`): the colour then never stops part of the way through a hole
- A number is a block with small pieces cut out. The cuts stay one size however big the number is
- **Cuts** (`digitGap` in Settings) is how thick the slits and holes are, and the space between digits: 0, 12, 24 or
  36, always whole rows. `STAGE.gap` is only its default: it rules the side bar and panels, which never change.
  A size can change which stack a minute gets
- **Stacks**: nine arrangements (`STACKS`), a different one each minute, the same each day for a given minute. No line
  across the screen meets more than two digits, read in rows the digits come in order, and no digit is smaller or
  flatter than it reads at. Only the tests, which try all 1,440 minutes at each size of cut, show that every minute still has a
  stack: run them after changing a stack or a digit's limits
- **Colours**: 24 pairs, chosen in OKLCH. Black and white numbers take turns, and each colour is far from
  the last two, as they meet at the line. So the order matters. 24 and 6 divide the day, so the loops run
  through midnight
- The next minute's pair rises over this one's, and the next minute starts from it: nothing flashes back to empty
- Asleep at night the face holds still: near-black numbers on a light colour, as then only the gaps give light

## Side bar and panels

- The bar opens on a tap or a swipe right on the numbers, and with the touch that wakes the screen. It closes 6 s after
  the last touch, or on a tap or a swipe left. While a podcast plays, or beside a panel, it stays. Asleep at night it hides even then
- A panel opens beside it: the numbers leave, and the time takes the weather's place in the bar
- Both are black and white unless Settings has them in the clock's colours: two switches, off by default.
  In colour, the line rises through them too
- To move in an episode, hold the podcast's controls 0.6 s, then drag. A tap there is back or play, never a jump. Dragged to
  the end, the episode is finished, and so deleted: a choice, with no guard

## Touch

The screen is a finger, and Chromium defaults to mouse semantics. What that costs,
and where each fix lives:

| Mouse behaviour | Fix |
|---|---|
| 300ms tap delay | `touch-action: manipulation` (index.css) |
| Cursor arrow parked over a button | `cursor: none` under `@media (pointer: coarse)` |
| Nothing happens until release | press state on `pointerdown` (`ui/Touchable`) |
| Scrolling a list fires the row you started on | 12px drag slop cancels the tap |
| Page rubber-bands behind a panel | `overscroll-behavior: none` / `contain` on `.scroll` |
| Changing a time by an hour or more needs many presses | hold-to-repeat (`repeat` prop on `Touchable`) |
| `<input type="time">` opens a cursor-sized picker | `ui/TimePicker` |
| A second tap presses what the first brought up | `useNewContentShield`: for 400 ms (`NEW_CONTENT_MS`) only a panel's cross counts |
| Swiping a row sideways scrolls or selects it | `ui/SwipeRow`: window listeners, sideways past 12px only, `touch-action: pan-y` |
| Lists will not scroll when the panel is presented as a mouse | `ui/Scroller` drags the container itself for non-touch pointers |

A swipe right goes back a level in a panel, or closes it. Whatever is itself dragged sideways must stop its press
from reaching `useSwipe` (`stopPropagation`, as `ui/Slider` does), or mark it with `notASwipe`.

If scrolling ever breaks again, first check what the panel reports:
`document.addEventListener('pointerdown', e => console.log(e.pointerType))` in the
kiosk. `mouse` means labwc/Chromium is not treating the DSI panel as a touchscreen
— `Scroller` covers that case, but adding `--touch-events=enabled` to the Chromium command
line in `systemd/piclock-kiosk.service` is the underlying fix.

## Pi

- **Host**: the address varies, so it is not written down here; pass it, with the user, to
  `npm run deploy -- <user>@<pi-ip>`
- **OS**: Raspberry Pi OS (Debian Trixie), labwc Wayland compositor
- **Display**: DSI-2 touchscreen, 720×1280 physical, rotated 270° → 1280×720 landscape via kanshi,
  at scale 1.5, so the page is 853×480 CSS px. The scale is for the desktop: the clock fits any size.
  1.6 leaves a row of pixels empty
- **Touch**: `mouseEmulation="no"` in `~/.config/labwc/rc.xml`, so apps get real touches (scroll, pinch)
  and not a mouse's. `single_click=1` in `~/.config/libfm/libfm.conf`: a double tap does not open an icon
- **Cursor**: labwc's `mouseEmulation` draws an arrow from boot until the first touch, which
  the page's CSS cannot hide. So `~/.config/labwc/environment` sets `XCURSOR_THEME=blank`, a
  transparent theme in `~/.local/share/icons/blank`. A mouse plugged into the Pi is invisible too
- **Backlight**: `/sys/class/backlight/panel_backlight@1/brightness` (max 31)
- **Node**: 24 via nvm at `~/.nvm`. The version is written in `install.sh`, `deploy.sh` and
  `systemd/piclock.service`: change them together
- **App**: `~/piclock-app/`
- **Server**: `piclock.service`, a systemd user service linked from `systemd/` in the app
  folder, so a deploy updates it. Logs: `journalctl --user-unit piclock`
- **Kiosk**: `piclock-kiosk.service`, Chromium at `http://localhost:3000`, with its own profile in
  `~/.config/piclock-kiosk`: sharing the desktop browser's, it would open as a tab in any window left there
- **Autostart**: `~/.config/labwc/autostart` runs kanshi, passes the display to systemd and
  starts the kiosk. The server does not depend on it
- **`.env`**: `ABS_TOKEN`, `HA_TOKEN`, `HA_URL`, `HA_SCENE`,
  `ALARM_SOUND`, `SWEEP_DELETE` — never commit. README.md describes each

## Audiobookshelf (ABS)

- Running at `http://localhost:13378` on Pi
- `install.sh` runs it in Docker (its Debian packages are Intel only) as the desktop user, with its data
  in `~/audiobookshelf`. With an `ABS_TOKEN` in `.env`, or anything on that port, it installs none
- To update it for everyone, change `ABS_IMAGE` in `install.sh`: it replaces only a container it made (label
  `piclock`), after copying the database to `config-backup`
- The Pi this was built on is older than that: its container was made by hand, unlabelled, with its data in
  `/opt/audiobookshelf`. Update it by hand, and never give it the label: `install.sh` would start an empty
  one from `~/audiobookshelf`
- Podcast library ID: `ac0b67d5-4c39-432f-a9cd-4cca1e65c071`
- Audio streamed via `/api/stream/:itemId/:ino` — backend proxies with auth + range headers

## Alarm system

- Alarms in `alarms.json` (JSON array); CRUD via `/api/alarms`
- Scheduler: every 10 s. An alarm is due from its time until an hour after, unless it
  was set (`armedAt`) or rang (`lastFired`) since: one missed while the server was
  down rings late rather than never
- **Ringing never waits on anything**: sound first, then the disk, the page and HA. A
  failed write is logged and memory carries on. Files are written whole, then renamed
- Ringing, snooze and the volume to go back to are kept in `alarm-state.json`, so a
  restart rings on, or snoozes on
- On fire: plays the day's piece (see Alarm sound), pushes SSE `alarm` event, calls
  `HA_SCENE` (best-effort)
- `/api/events` sends the current state on connecting, so a page that loads mid-alarm
  can stop it
- `HA_SCENE` entity domain is auto-detected from prefix (scene.x, switch.x, light.x etc.)
- One-off alarms (empty `days[]`) auto-disable after firing
- Unanswered for 5 min (`ALARM_RING_MS`), it stops itself, as if dismissed. Each ring gets its own
  5 min: after a snooze, or a restart
- Snooze: as long as Settings says (9 min unless changed). The server knows; the page sends no minutes
- A snooze shows as the time on the alarm key, and its alarm is On in the list, a one-off too. Turning that
  alarm off or deleting it ends the snooze, and never touches another that is ringing. Editing it does not
- The alarm form closes only once the server has saved: closing says that the alarm is set
- An alarm stops a playing podcast for good, saving the place and never finishing the episode
- For 400 ms (`NEW_CONTENT_MS`) after the alarm screen comes a press on it does nothing, and after it goes, on what was beneath
- Dismiss/snooze clear `firingAlarm` in `useAlarms` — no callback needed, hook owns the state

## Alarm sound

- **A new piece each day, composed on the Pi.** The date seeds every choice (tune, beat,
  form, chords, accompaniment, key); weather sets how full it is, temperature its tone and
  key, sunrise how fast it rises. About one day in five is bowls with no tune
- **What must not change** without listening again, because it is what keeps it pleasant:
  pure tuning on a major scale, no ii chord, main notes on the chord, other notes only as
  steps, whole-number overtones, soft attacks, nothing much above 1 kHz. Unusual scales,
  detuning and weather sound effects were tried and disliked
- `writeTune` picks at random among good drafts, not the best one: the best are all alike
- Composed once the next alarm is within 10 min, in a separate low-priority process, into
  `<tmp>/piclock-alarm/<date>-start.wav` (quiet, layers joining) and `-loop.wav` (repeats)
- Falls through: `ALARM_SOUND` if set and present → the day's piece → `sounds/morning-*`.
  A player that dies moves on to the next
- Repeats until answered or given up on (`ALARM_RING_MS`), at the alarm volume in Settings (85 unless changed): 100 is where the Pi's output saturates.
  No harsh sound takes over if nobody answers: a deliberate choice, not an omission
- Players carry `--title=piclock-alarm`, so a restarted server can stop one its
  predecessor left playing
- To hear a day: `npx tsx server/alarm/render.ts /tmp/out '{"date":"2026-12-30","sky":"sunny","temperature":4}'`

## Alarm voice

- She speaks once, over the quiet opening of the day's piece; the rise waits until she ends.
  `sound.ts` mixes her into `<date>-voiced.wav`, a second version of the start. The plain
  start is always there too, and the loop never has her in it
- Made after the piece is composed (within 10 min), and again during a snooze
- The voiced start plays only if the alarm rings within a minute of the time it was made
  for (`VOICE_FRESH_MS`): one that rings late, or again after a restart, is music alone
- Needs Piper and Alba, which `install.sh` puts on the Pi. Without them, or if Piper fails: music alone.
  No voice either with `ALARM_SOUND` or the bundled piece
- Time and day, the day's weather in one sentence, then the temperature now and the high.
  After a snooze, only the time. Whatever HA cannot say is left out
- One change at most, and wet beats dry. Clouding over is not worth a mention; when rain
  starts or stops is. Full sentences with connecting words: a clipped version was disliked
- Ice is a guess ("might"): damp air at or below 0°, as HA has no word for it
- Wind comes from the forecast's speed, not only from the `windy` condition

## Settings

- One copy, on the server: `settings.json` holds only what was changed, the rest is
  `DEFAULT_SETTINGS`. Every page hears of a change through SSE, whichever one made it.
  Each has a version, so a slow answer cannot undo a newer change
- To add one: its type, default and any limit in `config/settings.ts`, its check in
  `lib/settings.ts`, its row in `SettingsPages`
- The alarm reads them from memory as it rings, never from disk. Its volume cannot go below 60, as lower is too quiet to wake anyone
- A setting is for what someone would change from bed. What was tuned by ear or eye stays in `config/`
- A saved setting that no longer exists is ignored
- The main volume is not one: it belongs to the Pi's sound system

## Night

- From 21:00 to 07:00, unless Settings has other hours, the backlight sits at 1 unless Settings has
  another level (the driver's lowest lit step; 0 is no light at all), and the clock face is drawn at `--o-night`: going
  darker is a matter of blacker pixels
- 30 s without a touch and `NightFace` lays `--night` over everything: the time still shows, at much
  lower contrast. It never goes black. By day, 2 min and the backlight dims
- The touch that wakes the screen presses nothing, but opens the side bar
- The same time twice in Settings is no night

## Desktop mode

- The Raspberry Pi desktop always runs behind the clock. Desktop in Settings starts
  `piclock-desktop.service`, which conflicts with `piclock-kiosk.service`: starting either stops
  the other, and nothing else keeps track of which is showing
- `piclock-desktop` runs `swayidle`: 5 min without a touch anywhere starts the kiosk again. If it
  fails, the kiosk starts at once (`OnFailure`). Clock, in the taskbar or on the desktop, starts it by hand
- `onRing` starts the kiosk after the sound, as Dismiss and Snooze are only on the clock
- The clock's page is gone while the desktop shows, so nothing dims the screen. The server sets the
  daytime level once the page has closed; the page sets its own when it returns
- Leaving uses `unload()`, not `stop()`: it saves the place but never finishes an episode, since the
  browser closing could cut that short

## Library

- A stop at or beyond 97.5% (`PLAYED_THRESHOLD`) finishes the episode: the server marks
  it finished in ABS and hard-deletes its file. The picker lists only unplayed episodes
  that are still on the device
- A delete removes the file, but ABS keeps the listening sessions; they feed "All"
  (`GET /api/history`)
- The picker is two levels: the podcasts (`GET /api/podcasts`, every show in the podcast
  libraries, so a show with nothing on the device still lists), then one show's episodes.
  Default selection (`pickDefaultEpisode`) stays global across shows
- The 30-second progress `PATCH` (`/api/abs-progress`) still owns position
- The cleanup sweep (every 5 min) only logs what it would delete unless `SWEEP_DELETE=1`
  is set in the Pi's `.env`. It never runs while a sync arrived in the last 90 s
  (`LIVE_SESSION_MS`)
- ABS auto-downloads only episodes newer than the newest one on the device, so deleting an
  old episode does not bring it back, but deleting the newest can
- ABS's hard-delete response echoes the podcast's private feed URL: server code must
  never log or return ABS response bodies

## Home Assistant

- HA at `192.168.4.254:8123`
- `GET /api/ha/states?ids=...` — fetches any entity IDs in parallel from HA
- `POST /api/ha/service` — proxies `{domain, service, entity_id}` to HA services API
- **The house panel is discovered, not configured.** `GET /api/ha/house` returns what the panel
  draws, grouped by HA area; `showInHousePanel` keeps
  scenes, scripts, lights and plugs. Add a lamp in Home Assistant and it appears.
  `configFor` in `src/config/ha.ts` gives a discovered entity its label and icon;
  `AREA_ORDER` pins which rooms come first and `OVERRIDES`
  relabels or hides a specific entity
- **Scenes lead the panel.** Every `script.*` and `scene.*` (they have no area) gets a
  tile above the rooms. `SCENE_ORDER` pins
  which come first (`script.goodnight`, which turns the house lights off); the rest
  follow alphabetically. A tap calls `{domain}.turn_on`; nothing else ever runs one.
  `scene.alarm_wake_up` is hidden through `OVERRIDES`: the alarm fires it, not you
- `CLOCK_ENTITIES` in `src/config/ha.ts` stays explicit — the two readings at the
  top of the side bar are a deliberate choice, not whatever HA happens to return
- Areas come from HA's area registry, which the REST API does not expose. Rather than
  take a WebSocket dependency the server asks HA to tell it, via one POST to
  `/api/template` using `area_name(entity_id)`
- Alarm scene (`HA_SCENE=scene.alarm_wake_up`) fires SAD lamp on alarm; scene managed in HA UI

## Server endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/episodes` | ABS episodes, all libraries, newest first; includes finished ones (`isFinished`, `lastUpdate`), the client filters |
| DELETE | `/api/episodes/:itemId/:episodeId` | Hard-delete the episode's file in ABS |
| POST | `/api/episodes/:itemId/:episodeId/finish` | Mark finished `{duration}`, then hard-delete the file |
| POST | `/api/listen/open` | Open an ABS listening session |
| POST | `/api/listen/sync` | Sync the open session |
| POST | `/api/listen/close` | Close the open session |
| GET | `/api/history` | Listened-to episodes no longer on the device, from ABS sessions |
| GET | `/api/podcasts` | Every show in the podcast libraries: `{itemId, title, coverUrl}` only; 502 on an ABS error |
| PATCH | `/api/abs-progress/:itemId/:episodeId` | Save the position in ABS |
| GET | `/api/stream/:itemId/:ino` | ABS audio stream proxy (range-aware) |
| GET | `/api/brightness` | Backlight `{value, max, supported}` |
| POST | `/api/brightness` | Set backlight value `{value: 0–31}` |
| GET | `/api/volume` | System volume `{value: 0–100, supported}` |
| POST | `/api/volume` | Set system volume `{value: 0–100}` |
| GET | `/api/alarms` | List alarms |
| POST | `/api/alarms` | Create alarm (time must be HH:MM) |
| PATCH | `/api/alarms/:id` | Update alarm |
| DELETE | `/api/alarms/:id` | Delete alarm |
| POST | `/api/alarm/dismiss` | Stop audio, clear firing state |
| POST | `/api/alarm/snooze` | Stop audio, re-fire after the snooze in Settings, or in `{minutes}` if given |
| PATCH | `/api/settings` | Change any settings; refused whole (400) if one is not allowed |
| GET | `/api/events` | SSE stream (`settings`, `alarms` (the list changed), `alarm`, `alarm-dismissed`, `snooze`); where things stand is sent on connecting |
| GET | `/api/ha/states?ids=` | Fetch HA entity states; one that cannot be read is left out |
| GET | `/api/ha/house` | What the house panel draws, grouped by HA area; 502 if HA is down |
| POST | `/api/ha/service` | Call HA service; 502 if HA is down |
| POST | `/api/system/desktop` | Leave the clock for the desktop, at `{brightness}`; 409 while an alarm rings |
| POST | `/api/system/shutdown` | Power the Pi off (needs passwordless `sudo shutdown`) |

## Dev workflow

```sh
npm run dev     # Vite :5173 + Express :3000, HMR
npm test         # unit tests (node:test via tsx): src/lib and server
npm run deploy -- <user>@<pi-ip>  # build → Node if missing → rsync → packages if changed → restart the Pi's services
```
