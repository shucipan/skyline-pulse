# Skyline Pulse

[Play in your browser](https://shucipan.github.io/skyline-pulse/) · [Watch the 101-second demo](https://youtu.be/iZjT5os6RIo) · [Spectator display](https://shucipan.github.io/skyline-pulse/display.html) · [How we tested a flight](AI_WORKFLOW_STORY.md)

A one-screen, 60-second reflex game for a busy event booth. Fly a Sky-Drone through blue relays, race a sweeping beam to a gold beacon, and decide when to spend a dash. A second player can join the same arena on one keyboard or touchscreen.

<a href="https://shucipan.github.io/skyline-pulse/"><img src="Skyline-Pulse-cover.png" alt="Play Skyline Pulse. A blue drone flies over a moonlit skyline." width="540"></a>

The video shows an uninterrupted solo run at 0:06, the two-player field at 1:11 and the PyCharm flight test at 1:26. The recording uses scripted controls. To see the guided flight in the browser, select **Watch demo** in the game. Choose **Play now** for a fresh minute of your own.

## Play locally

Serve this directory from any static HTTP server. With Python 3 installed, run the following from the project root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [Skyline Pulse](http://127.0.0.1:8080/), select **PLAY 60s BOOTH RUN**, and move toward a blue diamond. Press **F** for full screen when the browser supports it. The game needs no package installation, build, account, remote service, or external assets. ES modules require HTTP or HTTPS.

In WebStorm or Rider, open `index.html` with **View → Open in Browser**. Make sure the address begins with `http://` or `https://` so the game can load its modules.

## Controls

| Action | Solo or Player 1 | Player 2 |
| --- | --- | --- |
| Steer | Mouse position or WASD. Solo also accepts arrows. | Arrow keys |
| Dash | Click or Space | Enter |
| Touch | Drag to steer, tap to dash. In versus, start on the left. | Start on the right, then drag anywhere. Tap on the right to dash. |

**Esc** pauses or resumes. **M** toggles sound. **F** toggles full screen. A dash recharges in 0.9 seconds. Keyboard dashes follow the last heading. A short pointer dash stops at its destination.

- **Booth run** lasts 60 seconds of active play. Enter three letters after a qualifying score, then choose **Save score** or **Play again**.
- **2P Versus** gives both pilots 60 seconds on the same field. Each pickup can be claimed once. Scores and combos are individual. A surge slows the shared hazards while only its pilot earns double points.
- **Practice** keeps Warmup speed with unlimited time. Use Pause to restart or return to the menu. Practice and versus stay off the solo board.
- **Watch demo** shows a scripted pilot using normal game controls. Watch the tips below the field, then choose **Play now**, tap the arena or press Space to start your own 60-second round. The demo never qualifies for a score entry. Esc ends it.

## Score a run

| On screen | Effect |
| --- | --- |
| Blue diamond · Relay Node | 100 base points. The first pickup scores at ×1. Keep collecting before the chain bar expires to reach ×8. |
| Gold star · Storm Beacon | 300 base points. Dash through it to double that pickup and all points for 3.5 seconds. Cloud Surge clears nearby beams and slows the field while the match clock keeps running. |
| Green double ring · Overclock Gate | Add two combo steps up to ×8, then score 150 base points. Gates preserve the same 60-second limit for everyone. |
| Red line · Static Beam | A dashed line warns before a sweep. Contact with a solid beam breaks the chain and briefly stuns the drone. Dash through it to stay safe. |

Points equal base value × current combo × surge multiplier. Warmup lasts from 0 to 20 seconds, Tempo from 20 to 45, and Final Frenzy from 45 to 60. The chain window shrinks from 3.6 to 3.0 to 2.5 seconds as beams accelerate.

| Rank | C | B | A | S |
| --- | ---: | ---: | ---: | ---: |
| Minimum score | 0 | 15,000 | 35,000 | 65,000 |

## Run a booth

To give spectators a separate screen, choose **Leaderboard → Open spectator display** before a round. Move the new tab into its own window on the projector. Return focus to the game window to play. One computer can run the whole setup, including both screens, without venue Wi-Fi.

Both windows must use the same browser profile and origin. Use either the two public pages or the two pages on the same local server. Keep just one game window active. The display shows the clock, both scores in versus, and the solo top ten. Practice and demo runs are marked unranked. If the game window closes, the board returns to the score to beat. Live updates require BroadcastChannel. Saved results can still sync through browser storage.

Use one browser profile and URL for the event. The top ten initials and scores live in `localStorage` under `skyline-pulse.booth.v1`. Ties keep the earlier entry first. If storage is unavailable, the board survives in memory until the page closes. No data leaves the device through the game. A new browser profile starts with a fresh board.

The menu runs a silent animated flyby. Audio starts after user interaction. Switching away pauses play. An unattended result returns to the menu after 45 seconds, other dialogs and inactive practice after 90 seconds. The menu and effects respect reduced-motion preferences. For a network-independent booth, run the local server on the display computer.

## Verify

Use Node.js 18 or later. The suite runs directly with the built-in test runner.

```sh
node --test tests/engine.test.mjs
for file in src/*.js tests/*.mjs; do node --check "$file" || exit 1; done
```

The tests cover repeatable input replay, collision geometry, dash timing, combo and surge scoring, phase transitions, full matches, versus contention, rotation, score sanitation, and finite state across 10,800 frames. Use **npm test** as a shortcut if npm is installed.

For an independent check of steering and sprite direction, run `tests/test_flight.py` as a Python unittest in PyCharm. Select a Python 3.9+ interpreter with Node on PATH. The same suite runs in a terminal with `python3 tests/test_flight.py -v`. The [Flight inspection profile](.idea/inspectionProfiles/Flight.xml) is scoped to Python checks. Python and PyCharm are development tools only.

## Source map

| File | Responsibility |
| --- | --- |
| `index.html`, `style.css` | Responsive cabinet, inline icons, HUD, menu and dialog presentation |
| `src/engine.js` | Fixed 120 Hz simulation, seeded spawns, contacts, scoring, ranks and leaderboard functions |
| `src/art.js` | Pixel city, clouds, moon, drone sprites and hand-lettered display graphics |
| `src/renderer.js` | Animated flyby, high-DPI arena, trails, flashes, floating points and shake |
| `src/audio.js` | Synthesized tones, chord, noise sweep, countdown and mute |
| `src/main.js` | Input, capped animation frames, UI state and local persistence |
| `src/demo.js` | Spectator flight using the same physics and scoring as the player |
| `display.html`, `src/booth.js` | Spectator view, same-browser score updates and local rankings |
| `tests/engine.test.mjs` | Headless Node regression tests |
| `tests/test_flight.py` | Independent trajectory and heading checks using the Node engine |

For a reproducible run, pass the same seed, mode and dimensions to `createGame`, then replay the same per-tick inputs through `advance(game, seconds, inputs)`. The renderer and audio use separate randomness for cosmetic effects. They never advance the simulation seed.

All game artwork, icons, sounds and mechanics are implemented in this repository. The game uses system fonts for supporting text. Released under the [MIT License](LICENSE).
