# The drone landed perfectly. Why did it turn around?

[Play Skyline Pulse](https://shucipan.github.io/skyline-pulse/) · [Flight tests](tests/test_flight.py) · [Engine](src/engine.js)

In a booth game, the player often points at the next pickup, clicks once and waits. Our little drone could reach the spot, sit still for a fraction of a second and then turn to face the wrong way. The scoreboard looked fine. So did the position at the end of the test.

The [first playable build](https://github.com/shucipan/skyline-pulse/tree/e6eab4004276652ff6db30b02be4b94a62d36c3a) already had a safeguard against overshooting a short dash. Its test aimed 45 units right and 15 down, inspected 32 simulation steps, and checked the final distance. It passed. The visible flip came 23 steps later.

## Finding a better question for the test

Codex helped build the fixed-step simulation and write a second test in Python. The question changed from “Did the pilot reach the target?” to “While the pointer stays still, does the drone stay there and keep facing the same way?”

The test drives the actual JavaScript engine through Node. Python supplies the inputs, reads the trace from a pipe and calculates positional error and heading alignment independently. The renderer chooses a mirrored sprite from the sign of the horizontal heading. That gave us a specific visual symptom we could measure.

The development pass used **JetBrains PyCharm Community Edition 2025.2.6.5** from the command line. Its bundled unittest runner ran the failing cases and the fixed ones. We also ran PyCharm's formatter and inspected the Python test with its [Flight inspection profile](.idea/inspectionProfiles/Flight.xml). The game itself runs entirely in the browser.

## The two steps that explained the flip

The reference dash starts at (560, 300) and aims at (605, 315). There are 120 simulation steps per second.

| Step | Original distance from target | Original horizontal heading | Fixed distance | Fixed heading |
| ---: | ---: | ---: | ---: | ---: |
| 54 | 0.01698 | +0.94868 | 0 | +0.94868 |
| 55 | 0 | −0.94868 | 0 | +0.94868 |
| 120 | 0 | −0.94868 | 0 | +0.94868 |

A tiny rounding error remained after the dash. Near the target, the steering logic kept the old heading to avoid jitter, yet still moved along that heading by the remaining distance. Each step could double the error. Once it passed the steering threshold, the pilot corrected course by turning around. Comparing only the final coordinates would have hidden the whole event.

The fix places the drone exactly on a reachable target during normal travel and preserves its heading. A tap at the drone's current position also stops there. A keyboard dash with no pointer target still flies forward. Collision bounds and stun still apply.

## Testing the change

Three distances, eight directions, four display rates (30, 60, 120 and 144 Hz) and two approaches (ordinary flight and dash) gave us 192 scripted flights. Halfway through each one-second flight the test starts checking every displayed sample. The reference dash also has a separate check starting at step five.

| Approach | Original failures | Failures after the fix |
| --- | ---: | ---: |
| Fly to a stationary pointer | 0 / 96 | 0 / 96 |
| Dash to a stationary pointer | 96 / 96 | 0 / 96 |

These counts describe deliberately selected trajectories in simulation. They do not estimate how often a visitor would encounter the issue. All three Python tests and the 22 Node tests at the time of the fix passed. The most useful result was learning what to ask the next test to observe. In this game, direction can reveal a mistake that a perfect score and a perfect landing both miss.

## Reproduce the comparison

Use a checkout with Node 18+ and Python 3.9+. In PyCharm, run the Python file as a unittest with the project root as the working directory. The terminal equivalent is below.

```sh
python3 tests/test_flight.py -v
node --test tests/engine.test.mjs
```

To see the original failures without changing your checkout, run the current test against the original engine in a temporary directory.

```sh
baseline=$(mktemp -d)
mkdir -p "$baseline/src" "$baseline/tests"
git show e6eab4004276652ff6db30b02be4b94a62d36c3a:src/engine.js > "$baseline/src/engine.js"
cp package.json "$baseline/"
cp tests/test_flight.py "$baseline/tests/"
python3 "$baseline/tests/test_flight.py" -v
```
