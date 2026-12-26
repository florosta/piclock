# piclock

A bedside clock, podcast radio, alarm and house panel for a Raspberry Pi with a touchscreen.

![The clock face: weather and date, the time, the selected episode and a row of keys](docs/screens/clock.png)

| | |
|---|---|
| ![Episodes of one show](docs/screens/episodes.png) | ![The alarm list](docs/screens/alarms.png) |
| ![Scenes in the house panel](docs/screens/house.png) | ![The alarm ringing, with Snooze and Dismiss](docs/screens/ringing.png) |

The data in these pictures is made up.

## What it does

- **Podcasts** from [Audiobookshelf](https://www.audiobookshelf.org/). Pick a show, then an
  episode. The list holds only what is left to hear; "All" adds what you have heard. Play
  also starts a 15-minute sleep timer, and pause cancels it
- **Alarms**, recurring or one-off, with a 9-minute snooze and a new piece of music each day
- **House panel** for Home Assistant: scenes, lights and plugs
- **Night**: the face dims from 21:00 to 07:00, and the time disappears when nobody is touching it
- **Speech levelling**, so quiet voices stay audible at a low volume

Home Assistant is optional. Any browser on your network can open the clock too, at
`http://<pi-ip>:3000`. There is no login, so keep it on a network you trust.

> **Finishing an episode deletes its file.** Stopping at or past 97.5% marks it finished in
> Audiobookshelf and deletes the audio from the Pi. Your listening history stays.

## Setup

You need a Raspberry Pi with a touchscreen, and a computer to deploy from.
The screen this was built for is 720×1280, turned to landscape.

`deploy.sh` signs in to the Pi as `florence`. If your user has another name, change it there.

### 1. Prepare the Pi

Install Raspberry Pi OS with the desktop (labwc), then:

- [Audiobookshelf](https://www.audiobookshelf.org/), on port 13378, with a podcast library
- Node.js 22, through [nvm](https://github.com/nvm-sh/nvm)
- `mpv`, which plays the alarm, and `kanshi`, which rotates the screen:

```sh
sudo apt install mpv kanshi
```

### 2. Put the app on the Pi

On the Pi:

```sh
git clone https://github.com/florosta/piclock.git ~/piclock-app
cd ~/piclock-app
npm install
```

Create `~/piclock-app/.env`:

```sh
# Audiobookshelf → Settings → Users → API Keys
ABS_TOKEN=your_audiobookshelf_api_token

# Optional: Home Assistant. Token: Profile → Security → Long-lived access tokens
HA_URL=http://your-ha-host:8123
HA_TOKEN=your_ha_long_lived_token
# Optional: turned on when the alarm rings
HA_SCENE=scene.alarm_wake_up

# Optional: how loud the alarm is, 1–100 (default 85; the output distorts near 100)
# ALARM_VOLUME=85
# Optional: one fixed sound instead of a new piece each day
# ALARM_SOUND=/path/to/custom.mp3

# Optional: also delete episodes finished elsewhere, such as on your phone.
# Without it, the server only logs what it would delete
# SWEEP_DELETE=1
```

With Home Assistant, also check the entity names in `src/config/ha.ts` (`CLOCK_ENTITIES`, the
two readings above the clock) and `src/config/alarmSound.ts` (the weather the alarm uses).

### 3. Start it with the Pi

Two systemd services keep the clock running: `piclock` is the server, and `piclock-kiosk` is the
browser on the Pi's screen. On the Pi:

```sh
systemctl --user enable --now ~/piclock-app/systemd/piclock.service
systemctl --user link ~/piclock-app/systemd/piclock-kiosk.service
```

Rotate the screen in `~/.config/kanshi/config`. `wlr-randr` lists the name of your output:

```
profile {
  output DSI-2 transform 270
}
```

Then put this in `~/.config/labwc/autostart`:

```sh
kanshi &
systemctl --user import-environment WAYLAND_DISPLAY
systemctl --user restart piclock-kiosk
```

The Pi must log in to the desktop by itself, which Raspberry Pi OS does unless you turned it off.

### 4. Deploy

On your computer, with SSH access to the Pi:

```sh
git clone https://github.com/florosta/piclock.git
cd piclock
npm install
npm run deploy -- <pi-ip>
```

This builds the app, copies it to the Pi, restarts the server and the browser.
Repeat the last command for every update. It does not install packages, so when the
dependencies change, run `npm install` on the Pi as well.

Then restart the Pi once, and the clock comes up on its screen.

### 5. Optional extras

**A voice on the alarm.** Run this once on the Pi. It installs Piper and a voice, about 260 MB:

```sh
~/piclock-app/install-voice.sh
```

**Power off from Settings.** The server needs to run `shutdown` without a password:

```sh
echo "$USER ALL=(ALL) NOPASSWD: /sbin/shutdown" | sudo tee /etc/sudoers.d/piclock
```

### If something is wrong

- **The server or the screen did not start**: on the Pi, run `journalctl --user-unit piclock -e`,
  or the same with `piclock-kiosk`
- **Brightness does nothing**: the server's user must be able to write to
  `/sys/class/backlight/panel_backlight@1/brightness`. If your screen has another name under
  `/sys/class/backlight`, change `BACKLIGHT` in `server/index.ts`
- **Volume changes podcasts but not the alarm**: the server found no system volume control.
  It uses PipeWire (`wpctl`), then ALSA (`amixer`), and logs its choice when it starts

## Using it

### Alarms

- Pick days for a recurring alarm, or `1×` for one that rings once and turns itself off
- If the Pi was off at the time, the alarm still rings, up to an hour late
- The music is composed on the Pi from the date, weather, temperature and sunrise. It rises
  over 12 to 18 seconds and repeats until you answer
- With the voice installed, it says the time and the day's weather over the quiet opening
- If Home Assistant is down, the alarm still rings

### Night

![The clock face at night, drawn fainter](docs/screens/night.png)

After 30 seconds without a touch, the time gives way to a faint glow. The next touch only wakes
the screen. By day, the screen dims after 2 minutes and stays a clock. Settings keeps separate
day and night brightness; the hours and delays are in `src/config/screen.ts`.

### House panel

Scenes and scripts come first, then lights and smart plugs grouped by Home Assistant area. Add
one in Home Assistant and it appears here. To change the order, or to rename or hide something,
edit `SCENE_ORDER`, `AREA_ORDER` and `OVERRIDES` in `src/config/ha.ts`.

### Episodes

Swipe a row left to delete its episode from the Pi.

## Development

```sh
npm run dev      # the app on :5173, the server on :3000
npm test
npm run build    # typecheck and build
```

The app is React and TypeScript (Vite); the server is Express. It needs a `.env` like the
Pi's, and expects Audiobookshelf on `localhost:13378`.
[AGENTS.md](AGENTS.md) has the architecture, the design rules and the API.
