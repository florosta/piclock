# Cuts: how thick the gaps in the numbers are

Status: approved by Flo, 28 December 2026.

## Why

How open the numbers should look varies, so it is a choice in Settings and not one number in the code.

**Goal:** one setting for the slits, the holes and the space between digits, which are one gap.

**Not goals:** how long a slit or hole is, the corners, the side bar's and panels' own gaps.

**Would make it a failure:** a minute with no arrangement; the rising colour stopping part of the way through a
cut; today's clock looking any different until the setting is changed.

## What Flo decided

- One slider, "Cuts", on the Display page, saved on the server as `digitGap`.
- Thin, Medium and Thick, and then 0 as well. "None" as the name for 0 is a proposal.

| Name | `digitGap` | |
|---|---|---|
| None | 0 | the digits touch, and lose their slits and holes |
| Thin | 12 | the default: the clock exactly as it was |
| Medium | 24 | |
| Thick | 36 | |

## How it works

- Every size is a whole number of the face's 12-high rows, so every edge stays on a row.
- It applies to the clock and the ringing alarm, day and night. A size may arrange a minute differently.
- `slabPath`, `leastSize`, `boxesAt`, `stackAt` and `twoByTwo` are each given the gap: no default, so none can be
  forgotten.
- The least height a digit reads at follows from the gap. Digits with three bars need more as it grows. The 1
  needs less, as its foot gets shorter. The 4 needs more width.
- On the alarm, the time keeps twice the gap from the two keys, and never less than now, so that Dismiss is not
  read as a digit.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A (picked)** | One setting, fixed sizes | Always on the rows; no sizes in between |
| B | Cuts and spacing apart | More control; far more to check, and the digits stop looking like one material |
| C | A smooth slider | Any size; the colour stops part of the way through cuts |

48 was tried and left out: nearly every minute falls into the same two arrangements.

## Known costs

- None is hard to read as a time, on the alarm too. It is a look, chosen on purpose.
- Asleep at night only the gaps give light, so thicker cuts are brighter in the room. To be judged on the Pi: if
  too bright, night could stay on Thin.
