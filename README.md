# piclock

A bedside clock, podcast radio, alarm and house panel for a Raspberry Pi with a touchscreen.

![The time, 10:08, in huge block numbers that fill the screen, half in pink and half in teal](docs/screens/clock.png)

| | |
|---|---|
| ![The side bar beside the time: weather, date, the podcast and its controls, the next alarm, the house](docs/screens/sidebar.png) | ![Episodes of one show](docs/screens/episodes.png) |
| ![The alarm list](docs/screens/alarms.png) | ![Scenes and lights in the house panel](docs/screens/house.png) |
| ![The alarm ringing, with Snooze and Dismiss](docs/screens/ringing.png) | ![The clock at night, black numbers on a dim colour](docs/screens/night.png) |

The data in these pictures is made up.

## What it does

- **A clock** that fills the screen. A new colour rises up it each minute, and then the numbers
  take a new arrangement
- **Podcasts** from [Audiobookshelf](https://www.audiobookshelf.org/). Pick a show, then an
  episode. The list holds only what is left to hear; "All" adds what you have heard. Play
  also starts a sleep timer (15 minutes unless changed), and pause cancels it
- **Alarms**, recurring or one-off, with snooze and a new piece of music each day
- **House panel** for Home Assistant: scenes, lights and plugs
- **Night**: the clock dims from 21:00 to 07:00, and further when nobody is touching it
- **Speech levelling**, so quiet voices stay audible at a low volume
- **Settings**, the same on the clock and on your phone: night hours, sleep timer, the alarm's
  volume, voice and snooze, how thick the cuts in the numbers are, and whether the side bar and the
  panels take the clock's colours

Home Assistant is optional. Any browser on your network can open the clock too, at
`http://<pi-ip>:3000`. There is no login, so keep it on a network you trust.

> **Finishing an episode deletes its file.** Stopping at or past 97.5% marks it finished in
> Audiobookshelf and deletes the audio from the Pi. Your listening history stays.

## Setup

You need a Raspberry Pi with a touchscreen, running the 64-bit Raspberry Pi OS with the desktop (labwc).
The screen this was built for is 720×1280, turned to landscape.

### 1. Install

On the Pi, in a terminal:

```sh
git clone https://github.com/florosta/piclock.git ~/piclock-app
~/piclock-app/install.sh
```

It asks for your password, and for a username and password for Audiobookshelf. Then restart the Pi
once, and the clock comes up on its screen. Add podcasts at `http://<pi-ip>:13378`.

It installs:

- [Audiobookshelf](https://www.audiobookshelf.org/), in Docker, on port 13378, with a podcast library.
  Its data and the episodes are in `~/audiobookshelf`. One you already have on that port is left alone:
  you put its API key in `~/piclock-app/.env` yourself. When a new version of the clock comes with a newer
  Audiobookshelf, `install.sh` updates the one it made, and keeps the old database in
  `~/audiobookshelf/config-backup`
- Node.js 24, through [nvm](https://github.com/nvm-sh/nvm), then the app's own packages, and builds the app
- `mpv`, which plays the alarm, `kanshi`, which rotates the screen, `swayidle`, which notices when
  nobody is touching it, and Chromium, if it is missing
- three systemd services: `piclock` is the server, `piclock-kiosk` is the browser on the Pi's screen,
  and `piclock-desktop` stands in for it while you use the desktop
- a Clock button in the taskbar and on the desktop, which brings the clock back
- `~/.config/kanshi/config` and `~/.config/labwc/autostart`, which rotate and scale the screen and
  start the browser, and `~/.config/wf-panel-pi/wf-panel-pi.ini`, which sets the taskbar's buttons.
  If you already have one of them, it is left alone, and you add the lines from `install.sh`
- permission to shut the Pi down without a password, for Power off in Settings
- the alarm's voice, Piper and Alba, about 260 MB. If that fails, the alarm plays music alone

The screen is taken to be `DSI-2`. `wlr-randr` lists the name of yours; if it differs, change it in
`~/.config/kanshi/config`.

The Pi must log in to the desktop by itself, which Raspberry Pi OS does unless you turned it off.

To update, or if something failed, run it again:

```sh
cd ~/piclock-app && git pull && ./install.sh
```

### 2. Optional: Home Assistant

Put its address and a token in `~/piclock-app/.env`, which describes every setting, then run
`systemctl --user restart piclock`. Also check the entity names in `src/config/ha.ts` (`CLOCK_ENTITIES`,
the two readings in the side bar) and `src/config/alarmSound.ts` (the weather the alarm uses). After
changing those, run `install.sh` again.

### If something is wrong

- **The server or the screen did not start**: on the Pi, run `journalctl --user-unit piclock -e`,
  or the same with `piclock-kiosk`
- **Brightness does nothing**: the server's user must be able to write to
  `/sys/class/backlight/panel_backlight@1/brightness`. If your screen has another name under
  `/sys/class/backlight`, change `BACKLIGHT` in `server/index.ts`
- **Volume changes podcasts but not the alarm**: the server found no system volume control.
  It uses PipeWire (`wpctl`), then ALSA (`amixer`), and logs its choice when it starts

## Using it

### The clock

- Tap the numbers, or swipe right on them, for the side bar. It goes away after 6 seconds, but
  stays while a podcast plays
- In the side bar, tap the podcast's name for the episodes, the time for the alarms, the house for
  the house panel, and the cog for Settings
- To move in an episode, hold the podcast's controls for a moment, then drag. Dragging to the very
  end finishes the episode
- In a panel, swipe right to go back

### Alarms

- Pick days for a recurring alarm, or Once for one that rings once and turns itself off
- An alarm stops a podcast that is playing, and keeps your place in it
- While an alarm is snoozed, the side bar shows when it rings again. Turn it off in the list to end
  the snooze
- If the Pi was off at the time, the alarm still rings, up to an hour late
- The music is composed on the Pi from the date, weather, temperature and sunrise. It rises
  over 12 to 18 seconds and repeats until you answer, or for 5 minutes
- With the voice installed, it says the time and the day's weather over the quiet opening
- If Home Assistant is down, the alarm still rings

### Night

After 30 seconds without a touch, everything fades to a much lower contrast. The time still shows, in
black on one dim colour, and nothing moves until the minute changes. The next touch only wakes the
screen and opens the side bar. By day, the screen dims after 2 minutes. Settings
has the hours of the night, and keeps separate day and night brightness; the delays are in
`src/config/screen.ts`.

### House panel

Scenes and scripts come first, then lights and smart plugs grouped by Home Assistant area. Add
one in Home Assistant and it appears here. To change the order, or to rename or hide something,
edit `SCENE_ORDER`, `AREA_ORDER` and `OVERRIDES` in `src/config/ha.ts`.

### Desktop

Desktop, in Settings on the Pi's own screen, closes the clock so that you can use other apps. The
clock comes back when you tap Clock in the taskbar, when an alarm rings, or after 5 minutes without a
touch. Your apps stay open behind it. To change the delay, edit `systemd/piclock-desktop.service`.

Two of the Pi's own settings make the desktop easier to touch. Log out and in after changing them:

- `mouseEmulation="no"` in `~/.config/labwc/rc.xml`, so that apps scroll and pinch
- `single_click=1` in `~/.config/libfm/libfm.conf`, so that one tap opens an icon

### Episodes

Swipe a row left, then tap the bin, to delete its episode from the Pi.

## Development

```sh
npm run dev      # the app on :5173, the server on :3000
npm test
npm run build    # typecheck and build
```

The app is React and TypeScript (Vite); the server is Express. It needs a `.env` like the
Pi's, and expects Audiobookshelf on `localhost:13378`.

To try your working copy on the Pi without pushing it, once the Pi is installed and you can sign in
to it with SSH:

```sh
npm run deploy -- <user>@<pi-ip>
```

It builds here, makes the Pi's folder the same as yours (files that are only there are deleted, except
`.env`, the alarms and the settings), installs Node.js and packages there if they have changed, and
restarts the server and the browser. After that, `git pull` on the Pi will find changed files.

[AGENTS.md](AGENTS.md) has the architecture, the design rules and the API.
