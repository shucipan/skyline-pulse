"""Check the whole flight after arrival, including the direction of the sprite.

Run with PyCharm's unittest runner or `python3 tests/test_flight.py -v`.
The Node process only samples the real game. Python supplies the trajectories
and checks their geometry independently. Everything travels through pipes.
"""

import itertools
import json
import math
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
SAMPLER = """
import { readFileSync } from 'node:fs';
import { createGame, advance } from './src/engine.js';
for (const [dx, dy, fps, dash] of JSON.parse(readFileSync(0, 'utf8'))) {
  const game = createGame({ seed: 99 });
  const p = game.players[0];
  const target = { x: p.x + dx, y: p.y + dy };
  const samples = [];
  for (let frame = 0; frame < fps; frame++) {
    advance(game, 1 / fps, [{ target, dash: dash && frame === 0 }]);
    samples.push([game.tick, p.x - target.x, p.y - target.y, p.dx, p.dy]);
  }
  console.log(JSON.stringify(samples));
}
"""


def sample(cases):
    result = subprocess.run(
        ["node", "--input-type=module", "-e", SAMPLER],
        cwd=ROOT, input=json.dumps(cases), capture_output=True, text=True,
        timeout=30, check=True,
    )
    return [json.loads(row) for row in result.stdout.splitlines()]


class FlightTest(unittest.TestCase):
    def test_short_dash(self):
        """A right-facing drone must keep its heading after a diagonal dash."""
        frames, = sample([(45, 15, 120, True)])
        self.assertEqual(len(frames), 120)
        for tick, x, y, head_x, _ in frames[4:]:
            self.assertLess(math.hypot(x, y), 1e-9, f"drift at tick {tick}")
            self.assertGreater(head_x, 0, f"reversed at tick {tick}")

    def test_sprite_direction(self):
        """This is the exact sign check the renderer uses to flip the drone."""
        frames, = sample([(45, 15, 120, True)])
        self.assertEqual([t for t, _, _, hx, _ in frames if hx < 0][:1], [])

    def test_stationary_pointer(self):
        """Sweep three distances, eight directions and four render rates."""
        offsets = ((45, 15), (16.75, 52.25), (95.125, 31.375))
        directions = [(sx * x, sy * y) for a, b in offsets
                      for x, y in ((a, b), (b, a))
                      for sx, sy in itertools.product((-1, 1), repeat=2)]
        cases = [(x, y, fps, dash) for x, y in directions
                 for fps in (30, 60, 120, 144) for dash in (False, True)]
        trajectories = sample(cases)
        self.assertEqual(len(trajectories), len(cases))
        self.assertEqual(len(cases), 192)
        errors = []
        for (dx, dy, fps, dash), frames in zip(cases, trajectories):
            self.assertEqual(len(frames), fps)
            self.assertEqual(frames[-1][0], 120)
            for tick, x, y, hx, hy in frames:
                # Even the longest approach finishes before half a second.
                if tick < 60:
                    continue
                alignment = (hx * dx + hy * dy) / math.hypot(dx, dy)
                if math.hypot(x, y) > 1e-9 or alignment < 1 - 1e-9:
                    errors.append((dx, dy, fps, dash, tick))
                    break
        self.assertFalse(errors, f"{len(errors)}/{len(cases)} flights failed. First cases {errors[:3]}")


if __name__ == "__main__":
    unittest.main()
