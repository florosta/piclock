# Settings: five more, in levels, saved on the server

Status: approved and built, 2026-12-27.

## Why

Some values now fixed in code are ones you would change from bed because life changed, not
because the code was wrong. Settings also has seven rows already, and its choices are saved in
each browser, so a phone and the clock disagree.

**Goals:** change five more things from the clock or a phone; keep the first screen short; one
saved copy of every setting.

**Not goals:** settings for things tuned by ear or eye (voice pace, the alarm's rise, levelling
numbers, idle times), for setup (`HA_SCENE`, room order), or for `SWEEP_DELETE`.

**Would make it a failure:** an alarm that rings late, silently or not at all because of a setting.

## The settings

| Setting | Default | Allowed | Takes effect |
|---|---|---|---|
| `sleepTimerMinutes` | 15 | 5–60, in fives | next play |
| `snoozeMinutes` | 9 | 1–30 | next snooze |
| `alarmVolume` | 85 | 60–100 | next ring |
| `alarmVoice` | on | on, off | next ring |
| `nightFrom`, `nightTo` | 21, 7 | whole hours, 0–23 | at once |
| `accentColor` | amber | a `#rrggbb` colour | at once |
| `clockFace` | as now | an id in `CLOCK_FACES` | at once |
| `colonPulse` (added while building, at Flo's request) | on | on, off | at once |
| `speechLevelling` | on | on, off | at once |
| `dayBrightness`, `nightBrightness` | 15, 1 | 1–31 | at once |

- The alarm cannot be set below 60 (20 in the approved draft, which review found to be too quiet to
  hear), so it can never be silenced from here. Turning an alarm off is
  what the Alarm sheet is for.
- Alarm volume uses the main volume slider's scale. To hear a level, set the main volume to it.
- Night hours may cross midnight or not. The same hour twice means no night.
- The main volume stays as it is: it belongs to the Pi's sound system, not to this file.

## What you see

```
Settings                              ‹ Alarm
  Volume            ━━━━━━━──           Volume   ━━━━━━━━─
  Night brightness  ━────────           Voice    on
  Display                               Snooze   −  9 min  +
  Podcasts
  Alarm                               ‹ Display
  System                                Colour, clock face, pulsing colon
                                        Night    21:00 to 07:00
```

- **Podcasts:** sleep timer, speech levelling. **System:** Desktop (on the Pi's screen only), Power off.
- The brightness slider says "Day brightness" or "Night brightness", whichever it is changing.
- The back arrow is `Sheet`'s `onBack`, as in the episode picker. Closing always returns to the clock.
- Numbers use the alarm sheet's − / + buttons, not a keyboard.

## Approaches

| | Where settings live | Trade-off |
|---|---|---|
| **A (picked)** | All in one file on the server | One copy everywhere; the most work |
| B | Alarm ones on the server, the rest in the browser | Less work; a phone and the clock still disagree |
| C | Helper entities in Home Assistant | Usable in automations; the alarm would depend on HA |

## How it works

- **Definitions:** `src/config/settings.ts` holds the defaults and limits. `src/lib/settings.ts` checks a
  change. Both are shared by client and server.
- **Store:** `server/settings.ts` keeps settings in memory and in `settings.json`, beside `alarms.json`. It
  saves only what was changed. A missing or damaged file, or a bad value in it, means the default.
- **Routes:** `PATCH /api/settings` takes any of the fields, and refuses the whole change with a 400 if one is
  invalid. `/api/events` sends a `settings` event on connecting and after each change.
- **Page:** `useSettings` opens its own event stream, so `useAlarms` is untouched. It keeps the last known
  settings in the browser only to draw the right colour and face before the server answers.
- **Dragging a slider:** the page changes at once and saves half a second after the last move, so the SD card is
  not written on every step. Incoming settings wait until that save is done, so the slider does not jump
  back. Desktop and Power off send any unsaved change first.
- **A save that fails** goes back to what the server has.

### The alarm

- `ring()` reads settings from memory only. It never waits for the file or the page.
- `alarmVoice` is checked when her clip is made and again when the alarm rings, so turning it off in the last
  10 minutes still works.
- The page stops sending the snooze length; the server uses its own.

### The screen

- `isNight` takes the two hours. `useBacklight` takes settings rather than owning two of them, so
  `App` calls `useSettings` first.
- Only the clock sets the backlight. A phone changes the setting and the clock follows. While the
  desktop is showing, a phone's change waits until the clock is back.

### Existing code this moves

- `writeJson` out of `server/alarms.ts`, as the settings file needs the same safe write.
- The − / + stepper out of `AlarmManager`, and the slider out of `SettingsSheet`, into `src/ui`.
- Play-and-arm-the-sleep-timer, now written in both `App` and `ClockView`, into one function in `App`.

## What changes for you once

- Colour, clock face, levelling and brightness go back to their defaults the first time. Set them again on
  either device. Copying them across would be code used once.
- `ALARM_VOLUME` in `.env` stops working, so there is one place to set it. If the Pi has it, set the same
  number in Settings.
- `settings.json` is left out of git and of `deploy.sh`, so a deploy never overwrites it.

## Checks

- Tests: limits and damaged files; night hours that cross midnight, do not, and are equal; volume and voice
  read at ring time; voice turned off after her clip was made.
- By hand: at 1280×720, change each setting on a phone and see the clock follow, and the reverse.
- Update `AGENTS.md` and `README.md`.
